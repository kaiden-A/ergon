from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ENV_FILE = Path(__file__).resolve().parent.parent / ".env"
_SSL_MODES = {"require", "verify-ca", "verify-full"}
_DROPPED_QUERY_PARAMS = ("channel_binding=", "sslmode=", "sslrootcert=", "sslcert=", "sslkey=")


def normalize_database_url(url: str) -> str:
    """Normalize a Postgres URL for SQLAlchemy + pg8000.

    pg8000 is pure Python: no native libpq DLL is needed, and libpq-only query
    parameters (sslmode, channel_binding) are dropped. SSL is configured with
    an explicit ssl_context in database.py / alembic/env.py instead.
    """
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql://", 1)
    if url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+pg8000://", 1)
    head, sep, query = url.partition("?")
    if not sep:
        return url
    kept = [part for part in query.split("&") if part and not part.startswith(_DROPPED_QUERY_PARAMS)]
    return f"{head}?{'&'.join(kept)}" if kept else head


def url_requires_ssl(url: str) -> bool:
    query = url.partition("?")[2]
    for part in query.split("&"):
        if part.startswith("sslmode=") and part.split("=", 1)[1] in _SSL_MODES:
            return True
    return "neon.tech" in url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    database_url: str = ""
    database_url_direct: str = ""
    db_schema: str = "ergon"

    environment: str = "development"
    log_level: str = "INFO"

    app_secret: str = "dev-only-insecure-secret"
    api_base_url: str = "http://localhost:8000"
    public_base_url: str = "http://localhost:3000"
    app_timezone: str = "Asia/Kuala_Lumpur"

    # Elysiaa SSO is Zitadel; the app is a PKCE public client with no secret.
    zitadel_issuer: str = "https://<instance>.zitadel.cloud"
    zitadel_client_id: str = ""
    zitadel_redirect_uri: str = "http://localhost:3000/api/auth/callback"
    zitadel_post_logout_uri: str = "http://localhost:3000/login"

    session_cookie_name: str = "ergon_session"
    session_ttl_days: int = 30
    cookie_secure: bool = False

    cors_origins: str = ""

    # Resend. An empty key renders and logs emails instead of sending.
    resend_api_key: str = ""
    email_from: str = "ERGON <onboarding@resend.dev>"
    email_reply_to: str = ""
    email_override_to: str = ""

    @property
    def sqlalchemy_url(self) -> str:
        return normalize_database_url(self.database_url)

    @property
    def alembic_database_url(self) -> str:
        return normalize_database_url(self.database_url_direct or self.database_url)

    @property
    def ssl_required(self) -> bool:
        return url_requires_ssl(self.database_url)

    @property
    def alembic_ssl_required(self) -> bool:
        return url_requires_ssl(self.database_url_direct or self.database_url)

    @property
    def email_configured(self) -> bool:
        return bool(self.resend_api_key and self.email_from)

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_production(self) -> bool:
        return self.environment.lower() in {"production", "prod"}


@lru_cache
def get_settings() -> Settings:
    return Settings()  # pyright: ignore[reportCallIssue]  # values come from .env / environment
