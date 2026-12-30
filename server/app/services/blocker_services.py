import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from ..models import Blocker, Sprint, Task, TaskUpdate, User, utcnow
from ..models.enums import (
    ActivityKind,
    BlockerStatus,
    NotificationKind,
    SprintStatus,
    TaskUpdateKind,
)
from ..schemas.tasks import BlockerCreate, BlockerResolve
from ..serializers import action_ok
from .access import as_uuid, can_access_team, require_permission, team_members_by_role
from .activity_services import add_activity, add_notification
from .errors import ConflictError, InvalidError, NotFoundError
from .gamification_services import award_xp, evaluate_achievements
from .settings_services import get_or_create_settings
from .task_services import EDIT_DENIED, get_task_for_actor

BLOCKER_NOT_FOUND = "That blocker no longer exists."


def _team_users_with_role(db: DbSession, team_id: uuid.UUID, role: str) -> list[User]:
    return [user for user, _member in team_members_by_role(db, team_id) if user.role == role]


def report_blocker(db: DbSession, actor: User, payload: BlockerCreate) -> dict:
    task, sprint = get_task_for_actor(db, actor, payload.taskId)
    if sprint.status != SprintStatus.active:
        raise ConflictError("Completed sprints are read-only.")
    require_permission(actor, "edit_tasks", EDIT_DENIED)
    existing = db.scalar(
        select(Blocker.id).where(Blocker.task_id == task.id, Blocker.status == BlockerStatus.open)
    )
    if existing is not None:
        raise ConflictError("This task already has an open blocker.")
    description = payload.description.strip()
    reason = payload.reason.strip()
    required = payload.requiredAssistance.strip()
    if not description or not reason or not required:
        raise InvalidError("Describe what is stuck and what would unblock it.")

    relevant_person_id: uuid.UUID | None = None
    if payload.relevantPersonId:
        try:
            relevant_person_id = uuid.UUID(payload.relevantPersonId)
        except (ValueError, AttributeError, TypeError) as exc:
            raise InvalidError("That teammate no longer exists.") from exc
        person = db.get(User, relevant_person_id)
        if person is None or person.deleted_at is not None:
            raise InvalidError("That teammate no longer exists.")

    now = utcnow()
    blocker = Blocker(
        task_id=task.id,
        sprint_id=sprint.id,
        reported_by=actor.id,
        description=description,
        reason=reason,
        required_assistance=required,
        relevant_person_id=relevant_person_id,
        relevant_team=payload.relevantTeam.strip() or "Team",
        reported_at=now,
        status=BlockerStatus.open,
    )
    db.add(blocker)
    db.flush()
    task.updated_at = now
    db.add(
        TaskUpdate(
            task_id=task.id,
            user_id=actor.id,
            at=now,
            kind=TaskUpdateKind.blocker,
            message=f"Reported a blocker: {reason}",
        )
    )
    add_activity(
        db,
        team_id=sprint.team_id,
        actor_id=actor.id,
        kind=ActivityKind.blocker,
        text=f"reported a blocker on {task.key}",
        href=f"/board?task={task.id}",
        at=now,
    )

    lead_ids = [user.id for user in _team_users_with_role(db, sprint.team_id, "lead") if user.id != actor.id]
    supervisor_ids = [
        user.id for user in _team_users_with_role(db, sprint.team_id, "supervisor") if user.id != actor.id
    ]
    uses_supervisor_fallback = not relevant_person_id and not lead_ids and bool(supervisor_ids)
    if relevant_person_id:
        notify_ids = [relevant_person_id]
    elif lead_ids:
        notify_ids = lead_ids
    else:
        notify_ids = supervisor_ids
    for user_id in dict.fromkeys(notify_ids):
        add_notification(
            db,
            user_id=user_id,
            kind=NotificationKind.blocker,
            title=f"{actor.display_name} reported a blocker on {task.key}",
            body=required,
            href=f"/board?task={task.id}",
            at=now,
        )
    db.commit()

    if relevant_person_id:
        message = "Blocker shared. They have been notified."
    elif not notify_ids:
        message = "Blocker shared. No other teammate is available to notify yet."
    elif uses_supervisor_fallback:
        message = "Blocker shared. Your supervisor has been notified."
    else:
        message = "Blocker shared. Your lead developer has been notified."
    return action_ok(entity_id=str(blocker.id), message=message)


def resolve_blocker(db: DbSession, actor: User, blocker_id: str, payload: BlockerResolve) -> dict:
    blocker = db.get(Blocker, as_uuid(blocker_id, not_found=BLOCKER_NOT_FOUND))
    if blocker is None:
        raise NotFoundError(BLOCKER_NOT_FOUND)
    sprint = db.get(Sprint, blocker.sprint_id)
    if sprint is None:
        raise NotFoundError(BLOCKER_NOT_FOUND)
    if not can_access_team(db, actor, sprint.team_id):
        raise NotFoundError(BLOCKER_NOT_FOUND)
    if blocker.status == BlockerStatus.resolved:
        raise ConflictError("That blocker is already resolved.")
    require_permission(actor, "edit_tasks", EDIT_DENIED)

    task = db.get(Task, blocker.task_id)
    now = utcnow()
    settings_row = get_or_create_settings(db)
    blocker.status = BlockerStatus.resolved
    blocker.resolved_by = actor.id
    blocker.resolved_at = now
    blocker.resolution_note = payload.note.strip() or "Resolved."
    db.flush()

    if task is not None:
        task.updated_at = now
        db.add(
            TaskUpdate(
                task_id=task.id,
                user_id=actor.id,
                at=now,
                kind=TaskUpdateKind.blocker,
                message=f"Resolved blocker: {blocker.resolution_note}",
            )
        )
        add_activity(
            db,
            team_id=sprint.team_id,
            actor_id=actor.id,
            kind=ActivityKind.blocker,
            text=f"resolved a blocker on {task.key}",
            href=f"/board?task={task.id}",
            at=now,
        )
    if blocker.reported_by != actor.id:
        add_notification(
            db,
            user_id=blocker.reported_by,
            kind=NotificationKind.blocker,
            title=f"Your blocker on {task.key if task is not None else 'a task'} was resolved",
            body=f"{actor.display_name}: \u201c{blocker.resolution_note}\u201d",
            href=f"/board?task={blocker.task_id}",
            at=now,
        )
    xp = award_xp(
        db,
        team_id=sprint.team_id,
        user_id=actor.id,
        rule_id="blocker_resolved",
        reason=f"Resolved blocker: {blocker.description}",
        idempotency_key=f"blocker-resolved:{blocker.id}",
        source_id=str(blocker.id),
        at=now,
        settings_row=settings_row,
    )
    unlocked = evaluate_achievements(db, team_id=sprint.team_id, user_id=actor.id, at=now)
    db.commit()

    if xp:
        suffix = f" \u00b7 {', '.join(unlocked)} unlocked" if unlocked else ""
        message = f"Blocker resolved. +{xp} XP{suffix}"
    else:
        message = "Blocker resolved."
    return action_ok(message=message, xp=xp or None, unlocked=unlocked or None)
