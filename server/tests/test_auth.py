from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from app.config import get_settings
from app.models import Session as SessionRow
from app.models import User
from app.models.enums import AvatarTone, Role
from app.services import auth_services, security

settings = get_settings()


def test_health_and_unauthenticated(client):
    assert client.get("/api/health").json() == {"status": "ok"}
    assert client.get("/health").json() == {"status": "ok"}
    response = client.get("/api/bootstrap")
    assert response.status_code == 401
    assert response.json() == {"error": "Not signed in."}
    assert client.get("/api/auth/me").status_code == 401


def test_login_redirect_sets_pkce_cookie(idp_client, fake_idp):
    response = idp_client.get("/api/auth/login?next=/board&login_hint=ada@example.com&prompt=create")
    assert response.status_code == 302
    assert response.headers["location"].startswith("https://idp.test/authorize?state=")
    assert settings.zitadel_redirect_uri.startswith("http://localhost:3000/api/auth/callback")
    request = fake_idp.authorize_requests[-1]
    assert request["redirect_uri"] == settings.zitadel_redirect_uri
    assert request["login_hint"] == "ada@example.com"
    assert request["prompt"] == "create"
    assert request["code_challenge"]
    cookie = response.cookies.get("ergon_oauth")
    assert cookie
    payload = security.unsign_payload(cookie, settings.app_secret, max_age=oauth_max_age())
    assert payload is not None
    assert payload["next"] == "/board"
    assert payload["code_verifier"]
    # The handshake cookie is HttpOnly; the browser cannot read the verifier.
    assert "httponly" in response.headers.get("set-cookie", "").lower()


def oauth_max_age() -> int:
    return security.OAUTH_COOKIE_MAX_AGE


def test_login_drops_unknown_prompt_and_open_redirect_next(idp_client, fake_idp):
    idp_client.get("/api/auth/login?next=//evil.example&prompt=delete")
    request = fake_idp.authorize_requests[-1]
    assert request["prompt"] is None
    cookie = idp_client.cookies.get("ergon_oauth")
    payload = security.unsign_payload(cookie, settings.app_secret, max_age=oauth_max_age())
    assert payload is not None
    assert payload["next"] == "/"


def test_signup_and_post_login_work(idp_client, fake_idp):
    assert idp_client.post("/api/auth/signup").status_code == 302
    assert idp_client.post("/api/auth/login").status_code == 302
    assert fake_idp.authorize_requests[-1]["prompt"] is None


def test_callback_without_handshake_cookie_is_rejected(client):
    response = client.get("/api/auth/callback?code=abc&state=xyz")
    assert response.status_code == 400
    assert response.json()["error"].startswith("Could not finish signing in")


def test_callback_error_query_redirects_to_login(idp_client):
    response = idp_client.get("/api/auth/callback?error=access_denied")
    assert response.status_code == 302
    assert response.headers["location"].startswith(f"{settings.public_base_url}/login?error=")


def test_callback_rejects_state_mismatch(idp_client, fake_idp):
    idp_client.get("/api/auth/login")
    response = idp_client.get("/api/auth/callback?code=abc&state=wrong-state")
    assert response.status_code == 400
    assert fake_idp.token_requests == []


def test_callback_signs_in_first_user_as_lead(idp_client, fake_idp, db: DbSession):
    fake_idp.claims = {"sub": "sub-first", "email": "Founder@Example.com", "name": "First Lead"}
    idp_client.get("/api/auth/login?next=/workspace")
    state = fake_idp.authorize_requests[-1]["state"]
    response = idp_client.get(f"/api/auth/callback?code=code-1&state={state}")
    assert response.status_code == 302
    assert response.headers["location"] == "/workspace"
    assert fake_idp.token_requests[-1]["code"] == "code-1"
    assert fake_idp.token_requests[-1]["redirect_uri"] == settings.zitadel_redirect_uri
    assert idp_client.cookies.get(settings.session_cookie_name)

    me = idp_client.get("/api/auth/me")
    assert me.status_code == 200
    body = me.json()
    assert body["email"] == "founder@example.com"
    assert body["name"] == "First Lead"
    assert body["role"] == "lead"
    assert body["title"] == "Lead Developer"

    user = db.scalar(select(User).where(User.zitadel_sub == "sub-first"))
    assert user is not None and user.idp_issuer == settings.zitadel_issuer.rstrip("/")
    session_row = db.scalar(select(SessionRow))
    token = idp_client.cookies.get(settings.session_cookie_name)
    assert token and session_row is not None
    assert session_row.token_hash == security.hash_token(token)
    assert session_row.token_hash != token  # the raw token is never stored


def test_userinfo_not_called_when_id_token_has_profile(idp_client, fake_idp):
    fake_idp.claims = {"sub": "sub-rich", "email": "rich@example.com", "name": "Rich Claims"}
    idp_client.get("/api/auth/login")
    state = fake_idp.authorize_requests[-1]["state"]
    idp_client.get(f"/api/auth/callback?code=c&state={state}")
    assert fake_idp.userinfo_requests == []
    body = idp_client.get("/api/auth/me").json()
    assert body["name"] == "Rich Claims" and body["email"] == "rich@example.com"


def test_callback_enriches_minimal_id_token_from_userinfo(idp_client, fake_idp):
    """Zitadel may issue an ID token with only the subject; userinfo fills the profile."""
    fake_idp.claims = {"sub": "sub-minimal"}
    fake_idp.userinfo = {
        "sub": "sub-minimal",
        "name": "Kaiden Aiman",
        "email": "Kaiden.Aiman@Example.com",
        "preferred_username": "kaiden",
    }
    idp_client.get("/api/auth/login?next=/board")
    state = fake_idp.authorize_requests[-1]["state"]
    response = idp_client.get(f"/api/auth/callback?code=c&state={state}")
    assert response.status_code == 302
    assert fake_idp.userinfo_requests == [{"access_token": "fake-access"}]
    body = idp_client.get("/api/auth/me").json()
    assert body["name"] == "Kaiden Aiman"
    assert body["email"] == "kaiden.aiman@example.com"
    assert body["role"] == "lead"
    assert body["title"] == "Lead Developer"


def test_userinfo_name_derivation_fallbacks(idp_client, fake_idp):
    fake_idp.claims = {"sub": "sub-parts"}
    fake_idp.userinfo = {"sub": "sub-parts", "given_name": "Aiman", "family_name": "Hakim"}
    idp_client.get("/api/auth/login")
    state = fake_idp.authorize_requests[-1]["state"]
    idp_client.get(f"/api/auth/callback?code=c&state={state}")
    body = idp_client.get("/api/auth/me").json()
    assert body["name"] == "Aiman Hakim"
    assert body["email"] == ""


def test_userinfo_with_other_subject_is_ignored(idp_client, fake_idp):
    fake_idp.claims = {"sub": "sub-real", "email": "real@example.com"}
    fake_idp.userinfo = {"sub": "sub-someone-else", "name": "Impostor", "email": "other@example.com"}
    idp_client.get("/api/auth/login")
    state = fake_idp.authorize_requests[-1]["state"]
    idp_client.get(f"/api/auth/callback?code=c&state={state}")
    body = idp_client.get("/api/auth/me").json()
    assert body["name"] == "real"  # derived from the verified ID token email, not the impostor name
    assert body["email"] == "real@example.com"


def test_userinfo_failure_never_blocks_sign_in(idp_client, fake_idp):
    import httpx

    fake_idp.claims = {"sub": "sub-down", "email": "dev.one@example.com"}
    fake_idp.userinfo_error = httpx.ConnectError("userinfo down")
    idp_client.get("/api/auth/login")
    state = fake_idp.authorize_requests[-1]["state"]
    response = idp_client.get(f"/api/auth/callback?code=c&state={state}")
    assert response.status_code == 302
    body = idp_client.get("/api/auth/me").json()
    assert body["name"] == "dev.one"
    assert body["email"] == "dev.one@example.com"


def test_existing_user_profile_is_refreshed_on_next_login(idp_client, fake_idp, db: DbSession):
    user = User(
        display_name="User",
        email=None,
        role=Role.lead,
        title="Lead Developer",
        avatar_tone=AvatarTone.sky,
        idp_issuer=settings.zitadel_issuer.rstrip("/"),
        zitadel_sub="sub-391022486969396204",
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    fake_idp.claims = {"sub": "sub-391022486969396204"}
    fake_idp.userinfo = {
        "sub": "sub-391022486969396204",
        "name": "Real Name",
        "email": "real@example.com",
    }
    idp_client.get("/api/auth/login")
    state = fake_idp.authorize_requests[-1]["state"]
    idp_client.get(f"/api/auth/callback?code=c&state={state}")
    db.refresh(user)
    assert user.display_name == "Real Name"
    assert user.email == "real@example.com"
    assert user.role == Role.lead  # the existing role is untouched
    body = idp_client.get("/api/auth/me").json()
    assert body["name"] == "Real Name" and body["email"] == "real@example.com"


def test_second_user_joins_as_developer(idp_client, fake_idp, make_user):
    make_user(name="Existing Lead", email="lead@example.com", role=Role.lead)
    fake_idp.claims = {"sub": "sub-second", "email": "dev@example.com", "name": "Second Dev"}
    idp_client.get("/api/auth/login")
    state = fake_idp.authorize_requests[-1]["state"]
    idp_client.get(f"/api/auth/callback?code=code-2&state={state}")
    body = idp_client.get("/api/auth/me").json()
    assert body["role"] == "developer"
    assert body["title"] == "Developer"


def test_callback_adopts_invited_placeholder(idp_client, fake_idp, db: DbSession, make_user):
    lead = make_user(name="Lead One", email="lead@example.com", role=Role.lead)
    placeholder = make_user(
        name="Invited Supervisor",
        email="sup@example.com",
        role=Role.supervisor,
        zitadel_sub=None,
    )
    assert placeholder.zitadel_sub is None
    fake_idp.claims = {"sub": "sub-sup", "email": "SUP@example.com", "name": "Supervisor Real"}
    idp_client.get("/api/auth/login")
    state = fake_idp.authorize_requests[-1]["state"]
    idp_client.get(f"/api/auth/callback?code=code-3&state={state}")
    db.refresh(placeholder)
    assert placeholder.zitadel_sub == "sub-sup"
    assert placeholder.role == Role.supervisor
    assert placeholder.display_name == "Supervisor Real"
    assert idp_client.get("/api/auth/me").json()["id"] == str(placeholder.id)
    assert str(lead.id) in {str(row.id) for row in db.scalars(select(User))}


def test_callback_with_next_keeps_local_path(idp_client, fake_idp):
    fake_idp.claims = {"sub": "sub-x", "email": "x@example.com", "name": "X"}
    idp_client.get("/api/auth/login?next=//evil.example")
    state = fake_idp.authorize_requests[-1]["state"]
    response = idp_client.get(f"/api/auth/callback?code=code-4&state={state}")
    assert response.headers["location"] == "/"


def test_logout_revokes_session_and_returns_idp_url(idp_client, fake_idp, make_user, sign_in):
    user = make_user(name="Ada", role=Role.lead)
    sign_in(user)
    response = idp_client.post("/api/auth/logout")
    assert response.status_code == 200
    assert response.json() == {"logoutUrl": "https://idp.test/end_session"}
    assert fake_idp.end_session_calls[-1]["post_logout_redirect_uri"] == settings.zitadel_post_logout_uri
    assert idp_client.get("/api/auth/me").status_code == 401


def test_revoked_expired_and_unknown_sessions_are_rejected(client, db: DbSession, make_user):
    user = make_user(name="Expired")
    token = auth_services.create_session(db, user, settings=settings)
    hash_token = security.hash_token(token)
    assert auth_services.session_user(db, token, settings=settings) is not None
    auth_services.revoke_session(db, token)
    assert auth_services.session_user(db, token, settings=settings) is None

    token2 = auth_services.create_session(db, user, settings=settings)
    row = db.get(SessionRow, security.hash_token(token2))
    assert row is not None
    row.expires_at = datetime.now(UTC) - timedelta(minutes=1)
    db.commit()
    assert auth_services.session_user(db, token2, settings=settings) is None
    assert auth_services.session_user(db, "not-a-token", settings=settings) is None
    assert db.get(SessionRow, hash_token) is not None


def test_session_user_rolls_expiry_when_less_than_half_ttl_remains(client, db: DbSession, make_user):
    user = make_user(name="Rolling")
    token = auth_services.create_session(db, user, settings=settings)
    row = db.get(SessionRow, security.hash_token(token))
    assert row is not None
    soon = datetime.now(UTC) + timedelta(days=2)
    row.expires_at = soon
    db.commit()
    auth_services.session_user(db, token, settings=settings)
    db.refresh(row)
    assert row.expires_at > soon + timedelta(days=20)


def test_profile_and_notification_preferences(client, make_user, sign_in):
    user = make_user(name="Old Name", title="Developer")
    sign_in(user)
    response = client.patch("/api/auth/me", json={"name": "New Name", "title": "Platform Dev"})
    assert response.json() == {"ok": True, "message": "Profile updated."}
    body = client.get("/api/auth/me").json()
    assert body["name"] == "New Name"
    assert body["title"] == "Platform Dev"
    assert client.patch("/api/auth/me", json={"name": "A"}).status_code == 422

    response = client.patch("/api/auth/me/notifications", json={"inApp": False, "emailDigest": True})
    assert response.json()["ok"] is True
    prefs = client.get("/api/auth/me").json()["notificationPrefs"]
    assert prefs == {"inApp": False, "emailDigest": True}


def test_auth_errors_use_error_shape(client):
    response = client.get("/api/auth/callback")
    assert response.status_code == 400
    assert set(response.json().keys()) == {"error"}
