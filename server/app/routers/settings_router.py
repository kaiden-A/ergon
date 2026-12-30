from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session as DbSession

from ..database import get_db
from ..dependencies import require_user
from ..models import User
from ..schemas.settings import NotificationRulePatch, WorkspaceSettingsPatch, XpRulePatch
from ..services import settings_services

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.patch("/workspace")
def update_workspace(
    payload: WorkspaceSettingsPatch,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return settings_services.update_workspace_settings(db, user, patch=payload.model_dump())


@router.patch("/notification-rules/{rule_id}")
def update_notification_rule(
    rule_id: str,
    payload: NotificationRulePatch,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return settings_services.update_notification_rule(db, user, rule_id, patch=payload.model_dump())


@router.patch("/xp-rules/{rule_id}")
def update_xp_rule(
    rule_id: str,
    payload: XpRulePatch,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return settings_services.update_xp_rule(db, user, rule_id, xp=payload.xp, enabled=payload.enabled)
