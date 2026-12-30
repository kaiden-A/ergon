import copy
import math

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DbSession

from ..domain.catalog import (
    DEFAULT_NOTIFICATION_RULES,
    DEFAULT_WORKSPACE_SETTINGS,
    DEFAULT_XP_RULES,
    WEEKDAY_INDEX,
)
from ..domain.permissions import can
from ..models import User, WorkspaceSettings
from ..utils import valid_timezone
from .errors import ForbiddenError, InvalidError, NotFoundError

SETTINGS_ID = 1


def _defaults() -> tuple[dict, list, list]:
    return (
        copy.deepcopy(DEFAULT_WORKSPACE_SETTINGS),
        copy.deepcopy(DEFAULT_NOTIFICATION_RULES),
        copy.deepcopy(DEFAULT_XP_RULES),
    )


def get_or_create_settings(db: DbSession) -> WorkspaceSettings:
    row = db.get(WorkspaceSettings, SETTINGS_ID)
    if row is None:
        workspace, rules, xp_rules = _defaults()
        row = WorkspaceSettings(
            id=SETTINGS_ID, workspace=workspace, notification_rules=rules, xp_rules=xp_rules
        )
        db.add(row)
        try:
            db.commit()
        except IntegrityError:
            # Another request created the row first; use theirs.
            db.rollback()
            row = db.get(WorkspaceSettings, SETTINGS_ID)
            if row is None:
                raise
        return row

    # Fill keys added after the row was first written (no data loss).
    changed = False
    workspace, rules, xp_rules = _defaults()
    merged_workspace = {**workspace, **(row.workspace or {})}
    if merged_workspace != row.workspace:
        row.workspace = merged_workspace
        changed = True
    if not isinstance(row.notification_rules, list) or not row.notification_rules:
        row.notification_rules = rules
        changed = True
    if not isinstance(row.xp_rules, list) or not row.xp_rules:
        row.xp_rules = xp_rules
        changed = True
    if changed:
        db.commit()
    return row


def update_workspace_settings(db: DbSession, actor: User, *, patch: dict) -> dict:
    if not can(actor.role, "manage_settings"):
        raise ForbiddenError("Only a lead developer can change workspace defaults.")
    row = get_or_create_settings(db)
    next_settings = {**row.workspace, **{key: value for key, value in patch.items() if value is not None}}
    days = next_settings.get("defaultSprintDays")
    if (
        isinstance(days, bool)
        or not isinstance(days, (int, float))
        or not math.isfinite(days)
        or not 3 <= days <= 30
    ):
        raise InvalidError("Sprint length must be between 3 and 30 days.")
    next_settings["defaultSprintDays"] = int(days)
    if next_settings.get("planDueDay") not in WEEKDAY_INDEX:
        raise InvalidError("Choose a valid day for plans to be due.")
    if next_settings.get("planningOpensDay") not in WEEKDAY_INDEX:
        raise InvalidError("Choose a valid day for planning to open.")
    timezone = next_settings.get("timezone")
    if not isinstance(timezone, str) or not valid_timezone(timezone):
        raise InvalidError("Choose a valid timezone.")
    row.workspace = next_settings
    db.commit()
    return {"ok": True, "message": "Workspace defaults saved."}


def update_notification_rule(db: DbSession, actor: User, rule_id: str, *, patch: dict) -> dict:
    if not can(actor.role, "manage_settings"):
        raise ForbiddenError("Only a lead developer can edit notification schedules.")
    row = get_or_create_settings(db)
    rules = [dict(item) for item in row.notification_rules]
    rule = next((item for item in rules if item.get("id") == rule_id), None)
    if rule is None:
        raise NotFoundError("That reminder no longer exists.")
    if patch.get("day") is not None:
        rule["day"] = str(patch["day"]).strip()
    if patch.get("time") is not None:
        rule["time"] = str(patch["time"]).strip()
    if patch.get("enabled") is not None:
        rule["enabled"] = bool(patch["enabled"])
    row.notification_rules = rules
    db.commit()
    return {"ok": True, "message": "Reminder saved."}


def update_xp_rule(db: DbSession, actor: User, rule_id: str, *, xp: object, enabled: object) -> dict:
    if not can(actor.role, "manage_gamification"):
        raise ForbiddenError("Only a lead developer can change XP rules.")
    row = get_or_create_settings(db)
    rules = [dict(item) for item in row.xp_rules]
    rule = next((item for item in rules if item.get("id") == rule_id), None)
    if rule is None:
        raise NotFoundError("That XP rule no longer exists.")
    if xp is not None:
        if (
            isinstance(xp, bool)
            or not isinstance(xp, (int, float))
            or not math.isfinite(xp)
            or not 0 <= xp <= 1000
        ):
            raise InvalidError("XP values must be between 0 and 1000.")
        rule["xp"] = int(round(xp))
    if enabled is not None:
        rule["enabled"] = bool(enabled)
    row.xp_rules = rules
    db.commit()
    return {"ok": True, "message": "XP rule saved. It applies to future awards only."}
