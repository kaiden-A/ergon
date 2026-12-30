import re
import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session as DbSession

from ..domain.catalog import TASK_STATUS_LABELS
from ..domain.permissions import can_move_task
from ..models import (
    Commitment,
    Objective,
    Responsibility,
    Sprint,
    Subtask,
    Task,
    TaskLink,
    TaskUpdate,
    Team,
    TeamMember,
    User,
    utcnow,
)
from ..models.enums import (
    ActivityKind,
    NotificationKind,
    SprintStatus,
    TaskStatus,
    TaskUpdateKind,
)
from ..schemas.tasks import (
    CommentCreate,
    LinkCreate,
    SubtaskCreate,
    SubtaskPatch,
    TaskCreate,
    TaskPatch,
)
from ..serializers import action_ok
from ..utils import safe_url
from .access import (
    as_uuid,
    can_access_team,
    require_permission,
    require_sprint_access,
    require_team_access,
    team_member_ids,
)
from .activity_services import add_activity, add_notification
from .errors import ConflictError, ForbiddenError, InvalidError, NotFoundError
from .gamification_services import (
    award_xp,
    evaluate_achievements,
    objective_progress,
    outstanding_contributors,
)
from .settings_services import get_or_create_settings

EDIT_DENIED = "Your role has read-only access to the board."
TASK_NOT_FOUND = "That task no longer exists."
KEY_PATTERN = re.compile(r"^ERG-(\d+)$")


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def get_task_for_actor(db: DbSession, actor: User, task_id: str) -> tuple[Task, Sprint]:
    task = db.get(Task, as_uuid(task_id, not_found=TASK_NOT_FOUND))
    if task is None:
        raise NotFoundError(TASK_NOT_FOUND)
    sprint = db.get(Sprint, task.sprint_id)
    if sprint is None or not can_access_team(db, actor, sprint.team_id):
        raise NotFoundError(TASK_NOT_FOUND)
    return task, sprint


def _require_active_sprint(sprint: Sprint) -> None:
    if sprint.status != SprintStatus.active:
        raise ConflictError("Completed sprints are read-only.")


def _next_task_key(db: DbSession) -> str:
    highest = 100
    for key in db.scalars(select(Task.key)):
        match = KEY_PATTERN.match(key or "")
        if match:
            highest = max(highest, int(match.group(1)))
    return f"ERG-{highest + 1}"


def _member_or_none(db: DbSession, team_id: uuid.UUID, value: str | None) -> uuid.UUID | None:
    if not value:
        return None
    try:
        user_id = uuid.UUID(str(value))
    except (ValueError, AttributeError, TypeError) as exc:
        raise InvalidError("Choose a member of this team.") from exc
    if user_id not in team_member_ids(db, team_id):
        raise InvalidError("Choose a member of this team.")
    return user_id


def _uuid_or_invalid(value: str, message: str) -> uuid.UUID:
    try:
        return uuid.UUID(str(value))
    except (ValueError, AttributeError, TypeError) as exc:
        raise InvalidError(message) from exc


def _responsibility_for_sprint(db: DbSession, sprint_id: uuid.UUID, value: str | None) -> uuid.UUID | None:
    if not value:
        return None
    message = "That responsibility is not part of this sprint."
    item = db.get(Responsibility, _uuid_or_invalid(value, message))
    if item is None or item.sprint_id != sprint_id:
        raise InvalidError(message)
    return item.id


def _objective_for_sprint(db: DbSession, sprint_id: uuid.UUID, value: str | None) -> uuid.UUID | None:
    if not value:
        return None
    message = "That objective is not part of this sprint."
    item = db.get(Objective, _uuid_or_invalid(value, message))
    if item is None or item.sprint_id != sprint_id:
        raise InvalidError(message)
    return item.id


def _commitment_for_sprint(db: DbSession, sprint_id: uuid.UUID, value: str | None) -> uuid.UUID | None:
    if not value:
        return None
    message = "That commitment is not part of this sprint."
    item = db.get(Commitment, _uuid_or_invalid(value, message))
    if item is None or item.sprint_id != sprint_id:
        raise InvalidError(message)
    return item.id


def _add_task_update(
    db: DbSession, *, task_id: uuid.UUID, user_id: uuid.UUID, at, kind: TaskUpdateKind, message: str
) -> None:
    db.add(TaskUpdate(task_id=task_id, user_id=user_id, at=at, kind=kind, message=message))


def _find_sprint_for_new_task(db: DbSession, actor: User, payload: TaskCreate) -> Sprint:
    if payload.sprintId:
        return require_sprint_access(db, actor, payload.sprintId)
    if payload.teamId:
        team: Team = require_team_access(db, actor, payload.teamId)
        sprint = db.scalar(
            select(Sprint)
            .where(Sprint.team_id == team.id, Sprint.status == SprintStatus.active)
            .order_by(Sprint.created_at.desc())
        )
        if sprint is None:
            raise InvalidError("No sprint is available for this task.")
        return sprint
    # No context given: work only when the actor has exactly one active sprint.
    if actor.role == "lead":
        candidates = list(db.scalars(select(Sprint).where(Sprint.status == SprintStatus.active)))
    else:
        candidates = list(
            db.scalars(
                select(Sprint)
                .join(TeamMember, TeamMember.team_id == Sprint.team_id)
                .where(TeamMember.user_id == actor.id, Sprint.status == SprintStatus.active)
            )
        )
    if len(candidates) == 1:
        return candidates[0]
    if not candidates:
        raise InvalidError("No sprint is available for this task.")
    raise InvalidError("Choose the sprint for this task.")


# ---------------------------------------------------------------------------
# Tasks
# ---------------------------------------------------------------------------


def add_task(db: DbSession, actor: User, payload: TaskCreate) -> dict:
    sprint = _find_sprint_for_new_task(db, actor, payload)
    if sprint.status != SprintStatus.active:
        raise InvalidError("Tasks can only be added to the active sprint.")
    require_permission(actor, "edit_tasks", EDIT_DENIED)
    title = payload.title.strip()
    if not title:
        raise InvalidError("Give the task a clear title.")

    assignee_id = _member_or_none(db, sprint.team_id, payload.assigneeId)
    responsibility_id = _responsibility_for_sprint(db, sprint.id, payload.responsibilityId)
    objective_id = _objective_for_sprint(db, sprint.id, payload.objectiveId)
    commitment_id = _commitment_for_sprint(db, sprint.id, payload.commitmentId)

    now = utcnow()
    key = _next_task_key(db)
    status = TaskStatus.in_review if payload.status == TaskStatus.done else payload.status
    task = Task(
        key=key,
        title=title,
        description=payload.description.strip(),
        status=status,
        priority=payload.priority,
        assignee_id=assignee_id,
        reporter_id=actor.id,
        sprint_id=sprint.id,
        responsibility_id=responsibility_id,
        commitment_id=commitment_id,
        objective_id=objective_id,
        due_date=payload.dueDate,
        labels=[str(label).strip() for label in payload.labels if str(label).strip()],
        self_initiated=payload.selfInitiated,
        created_at=now,
        updated_at=now,
    )
    db.add(task)
    db.flush()
    _add_task_update(
        db,
        task_id=task.id,
        user_id=actor.id,
        at=now,
        kind=TaskUpdateKind.created,
        message=f"Created {key} in {sprint.code}.",
    )
    add_activity(
        db,
        team_id=sprint.team_id,
        actor_id=actor.id,
        kind=ActivityKind.task,
        text=f"created {key} {title}",
        href=f"/board?task={task.id}",
        at=now,
    )
    if assignee_id and assignee_id != actor.id:
        add_notification(
            db,
            user_id=assignee_id,
            kind=NotificationKind.system,
            title=f"{actor.display_name} added a task to your queue",
            body=f"{key} \u00b7 {title}",
            href=f"/board?task={task.id}",
            at=now,
        )
    db.commit()
    return action_ok(entity_id=str(task.id), key=key, message=f"{key} added to {sprint.code}.")


def update_task(db: DbSession, actor: User, task_id: str, payload: TaskPatch) -> dict:
    task, sprint = get_task_for_actor(db, actor, task_id)
    _require_active_sprint(sprint)
    require_permission(actor, "edit_tasks", EDIT_DENIED)
    fields = payload.model_fields_set

    title = task.title
    if "title" in fields and payload.title is not None:
        title = payload.title.strip()
        if not title:
            raise InvalidError("A task needs a title.")
    if "description" in fields and payload.description is not None:
        task.description = payload.description.strip()
    if "priority" in fields and payload.priority is not None:
        task.priority = payload.priority
    if "assigneeId" in fields:
        task.assignee_id = _member_or_none(db, sprint.team_id, payload.assigneeId)
    if "responsibilityId" in fields:
        task.responsibility_id = _responsibility_for_sprint(db, sprint.id, payload.responsibilityId)
    if "objectiveId" in fields:
        task.objective_id = _objective_for_sprint(db, sprint.id, payload.objectiveId)
    if "dueDate" in fields:
        task.due_date = payload.dueDate
    if "labels" in fields and payload.labels is not None:
        task.labels = [str(label).strip() for label in payload.labels if str(label).strip()]
    task.title = title
    now = utcnow()
    task.updated_at = now
    _add_task_update(
        db,
        task_id=task.id,
        user_id=actor.id,
        at=now,
        kind=TaskUpdateKind.update,
        message="Updated the task details.",
    )
    db.commit()
    return action_ok(message="Task updated.")


def move_task(db: DbSession, actor: User, task_id: str, status: TaskStatus) -> dict:
    task, sprint = get_task_for_actor(db, actor, task_id)
    if task.status == status:
        return action_ok()
    _require_active_sprint(sprint)
    require_permission(actor, "edit_tasks", EDIT_DENIED)
    if not can_move_task(task.assignee_id, actor.id, actor.role):
        message = (
            "Only the assignee can move this task to another column."
            if task.assignee_id
            else "Only a lead developer can move an unassigned task."
        )
        raise ForbiddenError(message)

    now = utcnow()
    settings_row = get_or_create_settings(db)
    previous = task.status
    objectives = list(
        db.scalars(
            select(Objective).where(Objective.sprint_id == sprint.id).order_by(Objective.position.asc())
        )
    )
    before = {
        objective.id: objective_progress(db, sprint.id, objective.id, objective.baseline_progress)
        for objective in objectives
    }
    task.status = status
    task.updated_at = now
    db.flush()

    _add_task_update(
        db,
        task_id=task.id,
        user_id=actor.id,
        at=now,
        kind=TaskUpdateKind.moved,
        message=f"Moved from {TASK_STATUS_LABELS[previous]} to {TASK_STATUS_LABELS[status]}.",
    )
    add_activity(
        db,
        team_id=sprint.team_id,
        actor_id=actor.id,
        kind=ActivityKind.task,
        text=f"{'completed' if status == TaskStatus.done else 'moved'} {task.key} {task.title}",
        href=f"/board?task={task.id}",
        at=now,
    )

    xp = 0
    unlocked: list[str] = []
    if status == TaskStatus.done:
        earner = task.assignee_id or actor.id
        xp += award_xp(
            db,
            team_id=sprint.team_id,
            user_id=earner,
            rule_id="task_completed",
            reason=f"Completed {task.key} {task.title}",
            idempotency_key=f"task-done:{task.id}",
            source_id=str(task.id),
            at=now,
            settings_row=settings_row,
        )
        if task.self_initiated:
            xp += award_xp(
                db,
                team_id=sprint.team_id,
                user_id=earner,
                rule_id="self_initiated",
                reason=f"Self-started improvement: {task.key} {task.title}",
                idempotency_key=f"task-self:{task.id}",
                source_id=str(task.id),
                at=now,
                settings_row=settings_row,
            )
        db.flush()
        for objective in objectives:
            was = before.get(objective.id, 0)
            now_progress = objective_progress(db, sprint.id, objective.id, objective.baseline_progress)
            if was >= 100 or now_progress < 100:
                continue
            for user_id in outstanding_contributors(db, sprint.id, objective.id):
                amount = award_xp(
                    db,
                    team_id=sprint.team_id,
                    user_id=user_id,
                    rule_id="objective_shipped",
                    reason=f"Contributed to {sprint.code} objective: {objective.title}",
                    idempotency_key=f"objective-shipped:{objective.id}:{user_id}",
                    source_id=str(objective.id),
                    at=now,
                    settings_row=settings_row,
                )
                if amount > 0:
                    # The returned xp is what the acting developer earned.
                    if user_id == earner:
                        xp += amount
                    unlocked.extend(
                        evaluate_achievements(db, team_id=sprint.team_id, user_id=user_id, at=now)
                    )
        unlocked.extend(evaluate_achievements(db, team_id=sprint.team_id, user_id=earner, at=now))
    unlocked.extend(evaluate_achievements(db, team_id=sprint.team_id, user_id=actor.id, at=now))

    unique_unlocked = list(dict.fromkeys(unlocked))
    db.commit()
    message = f"{task.key} moved to {TASK_STATUS_LABELS[status]}. +{xp} XP" if xp else None
    return action_ok(message=message, xp=xp or None, unlocked=unique_unlocked or None)


def add_task_comment(db: DbSession, actor: User, task_id: str, payload: CommentCreate) -> dict:
    task, _sprint = get_task_for_actor(db, actor, task_id)
    text = payload.message.strip()
    if not text:
        raise InvalidError("Write a short update first.")
    now = utcnow()
    _add_task_update(db, task_id=task.id, user_id=actor.id, at=now, kind=TaskUpdateKind.comment, message=text)
    task.updated_at = now
    db.commit()
    return action_ok()


def add_subtask(db: DbSession, actor: User, task_id: str, payload: SubtaskCreate) -> dict:
    task, _sprint = get_task_for_actor(db, actor, task_id)
    text = payload.title.strip()
    if not text:
        raise InvalidError("Add a short subtask title.")
    require_permission(actor, "edit_tasks", EDIT_DENIED)
    now = utcnow()
    position = db.scalar(select(func.count()).select_from(Subtask).where(Subtask.task_id == task.id)) or 0
    db.add(Subtask(task_id=task.id, title=text, done=False, position=position))
    task.updated_at = now
    _add_task_update(
        db,
        task_id=task.id,
        user_id=actor.id,
        at=now,
        kind=TaskUpdateKind.subtask,
        message=f"Added subtask: {text}",
    )
    db.commit()
    return action_ok()


def set_subtask_done(
    db: DbSession, actor: User, task_id: str, subtask_id: str, payload: SubtaskPatch
) -> dict:
    task, _sprint = get_task_for_actor(db, actor, task_id)
    subtask = db.get(Subtask, as_uuid(subtask_id, not_found="That subtask no longer exists."))
    if subtask is None or subtask.task_id != task.id:
        raise NotFoundError("That subtask no longer exists.")
    require_permission(actor, "edit_tasks", EDIT_DENIED)
    done = (not subtask.done) if payload.done is None else payload.done
    if done == subtask.done:
        return action_ok()
    now = utcnow()
    subtask.done = done
    task.updated_at = now
    _add_task_update(
        db,
        task_id=task.id,
        user_id=actor.id,
        at=now,
        kind=TaskUpdateKind.subtask,
        message=f"{'Completed' if done else 'Reopened'} subtask: {subtask.title}",
    )
    db.commit()
    return action_ok()


def add_link(db: DbSession, actor: User, task_id: str, payload: LinkCreate) -> dict:
    task, _sprint = get_task_for_actor(db, actor, task_id)
    clean_url = payload.url.strip()
    if not clean_url:
        raise InvalidError("Paste a link to attach it.")
    require_permission(actor, "edit_tasks", EDIT_DENIED)
    now = utcnow()
    label = payload.label.strip() or "Reference link"
    position = db.scalar(select(func.count()).select_from(TaskLink).where(TaskLink.task_id == task.id)) or 0
    db.add(TaskLink(task_id=task.id, label=label, url=safe_url(clean_url), position=position))
    task.updated_at = now
    _add_task_update(
        db,
        task_id=task.id,
        user_id=actor.id,
        at=now,
        kind=TaskUpdateKind.link,
        message=f"Attached link: {label}",
    )
    db.commit()
    return action_ok(message="Link attached.")


def remove_link(db: DbSession, actor: User, task_id: str, link_id: str) -> dict:
    task, _sprint = get_task_for_actor(db, actor, task_id)
    require_permission(actor, "edit_tasks", EDIT_DENIED)
    link = db.get(TaskLink, as_uuid(link_id, not_found="That link no longer exists."))
    if link is None or link.task_id != task.id:
        raise NotFoundError("That link no longer exists.")
    label = link.label
    db.delete(link)
    now = utcnow()
    task.updated_at = now
    _add_task_update(
        db,
        task_id=task.id,
        user_id=actor.id,
        at=now,
        kind=TaskUpdateKind.link,
        message=f"Removed link: {label}",
    )
    db.commit()
    return action_ok()
