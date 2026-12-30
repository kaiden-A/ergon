from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session as DbSession

from ..database import get_db
from ..dependencies import require_user
from ..models import User
from ..services import bootstrap_services

router = APIRouter(prefix="/api", tags=["bootstrap"])


@router.get("/bootstrap")
def bootstrap(
    teamId: str | None = Query(default=None),
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    """Everything the signed-in user can access, in the client's AppData shape."""
    return bootstrap_services.build_bootstrap(db, user, teamId)
