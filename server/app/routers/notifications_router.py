from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session as DbSession

from ..database import get_db
from ..dependencies import require_user
from ..models import User
from ..services import notification_services

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


@router.post("/read-all")
def mark_all_read(
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return notification_services.mark_all_read(db, user)


@router.post("/{notification_id}/read")
def mark_read(
    notification_id: str,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return notification_services.mark_read(db, user, notification_id)
