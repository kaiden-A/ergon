from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session as DbSession

from ..database import get_db
from ..dependencies import require_user
from ..models import User
from ..schemas.tasks import BlockerCreate, BlockerResolve
from ..services import blocker_services

router = APIRouter(prefix="/api/blockers", tags=["blockers"])


@router.post("")
def report_blocker(
    payload: BlockerCreate,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return blocker_services.report_blocker(db, user, payload)


@router.post("/{blocker_id}/resolve")
def resolve_blocker(
    blocker_id: str,
    payload: BlockerResolve,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return blocker_services.resolve_blocker(db, user, blocker_id, payload)
