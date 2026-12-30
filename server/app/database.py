import ssl
from collections.abc import Iterator

from sqlalchemy import Engine, MetaData, create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import get_settings

settings = get_settings()


def connect_args_for(*, ssl_required: bool) -> dict[str, object]:
    args: dict[str, object] = {"timeout": 10}
    if ssl_required:
        args["ssl_context"] = ssl.create_default_context()
    return args


# Sync SQLAlchemy on purpose: Neon's pooler is a known trap for asyncpg's
# prepared statements, and pg8000 (pure Python, no native DLL) is plenty here.
# The engine is built lazily so the app imports (and tooling runs) even before
# server/.env exists; the first database use raises a clear message instead.
_engine: Engine | None = None


def get_engine() -> Engine:
    global _engine
    if _engine is None:
        if not settings.database_url:
            raise RuntimeError(
                "DATABASE_URL is not set. Copy server/.env.example to server/.env and fill it in "
                "(see config.md at the repo root)."
            )
        _engine = create_engine(
            settings.sqlalchemy_url,
            pool_pre_ping=True,
            pool_recycle=300,
            connect_args=connect_args_for(ssl_required=settings.ssl_required),
        )
    return _engine


def dispose_engine() -> None:
    global _engine
    if _engine is not None:
        _engine.dispose()
        _engine = None


SessionLocal = sessionmaker(autoflush=False, autocommit=False, expire_on_commit=False)


class Base(DeclarativeBase):
    # Explicit schema on every table. A pooler in transaction mode can route
    # consecutive statements to different server connections, so anything set
    # per session (search_path) is unreliable.
    metadata = MetaData(schema=settings.db_schema)


def get_db() -> Iterator[Session]:
    db = SessionLocal(bind=get_engine())
    try:
        yield db
    finally:
        db.close()
