from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session as DbSession

from ..database import get_db

router = APIRouter(prefix="/api", tags=["health"])
# Bare /health alias for external health probes (Cloud Run, uptime checks).
root_router = APIRouter(tags=["health"])


def _ok(db: DbSession) -> dict[str, str]:
    db.execute(text("select 1"))
    return {"status": "ok"}


@router.get("/health")
def health(db: DbSession = Depends(get_db)) -> dict[str, str]:
    return _ok(db)


@root_router.get("/health", include_in_schema=False)
def health_root(db: DbSession = Depends(get_db)) -> dict[str, str]:
    return _ok(db)
