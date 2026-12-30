"""Notification and activity helpers shared by every service."""

import uuid
from datetime import datetime

from sqlalchemy.orm import Session as DbSession

from ..models import ActivityEvent, Notification, User, utcnow
from ..models.enums import ActivityKind, NotificationKind


def add_activity(
    db: DbSession,
    *,
    team_id: uuid.UUID | None,
    actor_id: uuid.UUID,
    kind: ActivityKind,
    text: str,
    href: str | None = None,
    at: datetime | None = None,
) -> ActivityEvent:
    event = ActivityEvent(
        team_id=team_id,
        actor_id=actor_id,
        kind=kind,
        text=text,
        href=href,
        at=at or utcnow(),
    )
    db.add(event)
    return event


def add_notification(
    db: DbSession,
    *,
    user_id: uuid.UUID,
    kind: NotificationKind,
    title: str,
    body: str,
    href: str,
    at: datetime | None = None,
) -> Notification | None:
    """Adds an in-app notification unless the recipient turned them off."""
    recipient = db.get(User, user_id)
    if recipient is None:
        return None
    prefs = recipient.notification_prefs or {}
    if prefs.get("inApp", True) is False:
        return None
    notification = Notification(
        user_id=user_id,
        kind=kind,
        title=title[:240],
        body=body,
        href=href[:300],
        created_at=at or utcnow(),
    )
    db.add(notification)
    return notification
