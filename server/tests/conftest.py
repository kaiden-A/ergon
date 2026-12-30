import uuid
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session as DbSession
from sqlalchemy.orm import sessionmaker

from app import models  # noqa: F401  (register models on Base.metadata)
from app.config import get_settings
from app.database import Base, connect_args_for, get_db
from app.dependencies import get_zitadel
from app.main import app
from app.models import User
from app.models.enums import AvatarTone, Role
from app.services import email_services
from app.services.auth_services import create_session

settings = get_settings()
SCHEMA = f"ergon_test_{uuid.uuid4().hex[:8]}"
assert settings.db_schema != SCHEMA, "refusing to run tests against the live schema"


# schema_translate_map instead of SET search_path on purpose: session state is
# unreliable through Neon's pooler (transaction mode) and a leaked search_path
# would leave other clients pointing at this schema after it is dropped.
test_engine = create_engine(
    settings.sqlalchemy_url,
    connect_args=connect_args_for(ssl_required=settings.ssl_required),
    execution_options={"schema_translate_map": {settings.db_schema: SCHEMA}},
)

TestingSession = sessionmaker(bind=test_engine, autoflush=False, expire_on_commit=False)


@pytest.fixture(scope="session", autouse=True)
def _schema() -> Iterator[None]:
    with test_engine.connect() as connection:
        connection.execute(text(f'CREATE SCHEMA IF NOT EXISTS "{SCHEMA}"'))
        connection.commit()
    Base.metadata.create_all(test_engine)
    yield
    with test_engine.connect() as connection:
        connection.execute(text(f'DROP SCHEMA IF EXISTS "{SCHEMA}" CASCADE'))
        connection.commit()
    test_engine.dispose()


@pytest.fixture(autouse=True)
def _clean_tables(_schema: None) -> Iterator[None]:
    yield
    tables = ", ".join(f'"{SCHEMA}"."{table.name}"' for table in Base.metadata.tables.values())
    with test_engine.begin() as connection:
        connection.execute(text(f"TRUNCATE {tables} CASCADE"))


@pytest.fixture(autouse=True)
def _emails_off(monkeypatch: pytest.MonkeyPatch) -> None:
    """Tests never touch the network: mail is rendered and logged only."""
    monkeypatch.setattr(settings, "resend_api_key", "")
    monkeypatch.setattr(settings, "email_override_to", "")
    monkeypatch.setattr(settings, "email_reply_to", "")


@pytest.fixture
def db() -> Iterator[DbSession]:
    session = TestingSession()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client(db: DbSession) -> Iterator[TestClient]:
    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app, follow_redirects=False) as test_client:
        yield test_client
    app.dependency_overrides.clear()


AVATAR_CYCLE = ["mint", "sky", "violet", "amber", "coral", "rose"]
TITLES = {Role.lead: "Lead Developer", Role.supervisor: "Supervisor", Role.developer: "Developer"}


@pytest.fixture
def make_user(db: DbSession):
    counter = {"n": 0}

    def _make_user(
        *,
        name: str = "Ada Lovelace",
        email: str | None = None,
        role: Role = Role.developer,
        title: str | None = None,
        zitadel_sub: str | None = "auto",
        avatar_tone: AvatarTone | None = None,
        notification_prefs: dict[str, Any] | None = None,
    ) -> User:
        counter["n"] += 1
        index = counter["n"]
        if email is None:
            email = f"user{index}@example.com"
        if zitadel_sub == "auto":
            zitadel_sub = f"sub-{uuid.uuid4().hex[:8]}"
        user = User(
            display_name=name,
            email=email,
            role=role,
            title=title or TITLES[role],
            avatar_tone=avatar_tone or AvatarTone(AVATAR_CYCLE[index % len(AVATAR_CYCLE)]),
            zitadel_sub=zitadel_sub,
            idp_issuer=settings.zitadel_issuer.rstrip("/") if zitadel_sub else None,
            notification_prefs=notification_prefs or {"inApp": True, "emailDigest": False},
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        return user

    return _make_user


@pytest.fixture
def sign_in(db: DbSession, client: TestClient):
    def _sign_in(user: User) -> str:
        token = create_session(db, user, settings=settings)
        client.cookies.set(settings.session_cookie_name, token)
        return token

    return _sign_in


class FakeZitadel:
    """Records what would have been sent to Elysiaa SSO without touching the network."""

    def __init__(self) -> None:
        self.claims: dict[str, Any] = {}
        self.userinfo: dict[str, Any] = {}
        self.userinfo_error: Exception | None = None
        self.token_requests: list[dict[str, Any]] = []
        self.authorize_requests: list[dict[str, Any]] = []
        self.verify_calls: list[dict[str, Any]] = []
        self.userinfo_requests: list[dict[str, Any]] = []
        self.end_session_calls: list[dict[str, Any]] = []

    def authorize_url(self, *, state, nonce, code_challenge, redirect_uri, login_hint=None, prompt=None):
        self.authorize_requests.append(
            {
                "state": state,
                "nonce": nonce,
                "code_challenge": code_challenge,
                "redirect_uri": redirect_uri,
                "login_hint": login_hint,
                "prompt": prompt,
            }
        )
        return f"https://idp.test/authorize?state={state}"

    def exchange_code(self, *, code, code_verifier, redirect_uri):
        self.token_requests.append(
            {"code": code, "code_verifier": code_verifier, "redirect_uri": redirect_uri}
        )
        return {"id_token": "fake.id.token", "access_token": "fake-access"}

    def verify_id_token(self, id_token: str, *, nonce: str):
        self.verify_calls.append({"id_token": id_token, "nonce": nonce})
        return {**self.claims, "nonce": nonce}

    def fetch_userinfo(self, access_token: str) -> dict:
        self.userinfo_requests.append({"access_token": access_token})
        if self.userinfo_error is not None:
            raise self.userinfo_error
        return dict(self.userinfo)

    def end_session_url(self, *, id_token_hint=None, post_logout_redirect_uri=None):
        self.end_session_calls.append(
            {"id_token_hint": id_token_hint, "post_logout_redirect_uri": post_logout_redirect_uri}
        )
        return "https://idp.test/end_session"


@pytest.fixture
def fake_idp() -> FakeZitadel:
    return FakeZitadel()


@pytest.fixture
def idp_client(client: TestClient, fake_idp: FakeZitadel) -> TestClient:
    app.dependency_overrides[get_zitadel] = lambda: fake_idp
    return client


@pytest.fixture
def sent_emails(monkeypatch: pytest.MonkeyPatch) -> list[dict[str, Any]]:
    """Stands in for the Resend call; the email_log row is still written."""
    calls: list[dict[str, Any]] = []

    def fake_deliver(*, to: str, subject: str, html: str, text: str) -> str:
        calls.append({"to": to, "subject": subject, "html": html, "text": text})
        return f"fake-{len(calls)}"

    monkeypatch.setattr(email_services, "_deliver", fake_deliver)
    monkeypatch.setattr(settings, "resend_api_key", "test-key")
    monkeypatch.setattr(settings, "email_from", "ERGON <test@example.com>")
    return calls


def bootstrap(client: TestClient) -> dict[str, Any]:
    response = client.get("/api/bootstrap")
    assert response.status_code == 200, response.text
    return response.json()
