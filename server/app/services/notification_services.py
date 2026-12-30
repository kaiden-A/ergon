import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from ..models import Notification, User, utcnow
from ..schemas.auth import NotificationPrefsPatch, ProfilePatch
from ..serializers import action_ok
from .errors import InvalidError, NotFoundError


def mark_read(db: DbSession, actor: User, notification_id: str) -> dict:
    try:
        parsed = uuid.UUID(notification_id)
    except (ValueError, AttributeError, TypeError) as exc:
        raise NotFoundError("That notification no longer exists.") from exc
    notification = db.get(Notification, parsed)
    if notification is None or notification.user_id != actor.id:
        raise NotFoundError("That notification no longer exists.")
    if notification.read_at is None:
        notification.read_at = utcnow()
        db.commit()
    return action_ok()


def mark_all_read(db: DbSession, actor: User) -> dict:
    now = utcnow()
    rows = db.scalars(
        select(Notification).where(Notification.user_id == actor.id, Notification.read_at.is_(None))
    )
    for notification in rows:
        notification.read_at = now
    db.commit()
    return action_ok()


def update_profile(db: DbSession, actor: User, payload: ProfilePatch) -> dict:
    if payload.name is not None:
        name = payload.name.strip()
        if len(name) < 2:
            raise InvalidError("A profile needs a name.")
        actor.display_name = name
    if payload.title is not None and payload.title.strip():
        actor.title = payload.title.strip()
    db.commit()
    return action_ok(message="Profile updated.")


def update_notification_prefs(db: DbSession, actor: User, payload: NotificationPrefsPatch) -> dict:
    prefs = dict(actor.notification_prefs or {})
    prefs.setdefault("inApp", True)
    prefs.setdefault("emailDigest", False)
    if payload.inApp is not None:
        prefs["inApp"] = payload.inApp
    if payload.emailDigest is not None:
        prefs["emailDigest"] = payload.emailDigest
    actor.notification_prefs = prefs
    db.commit()
    return action_ok(message="Notification preferences saved.")
