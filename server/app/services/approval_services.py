import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session as DbSession

from ..domain.catalog import APPROVAL_KIND_LABELS
from ..models import Approval, ApprovalEvent, Sprint, Task, TaskUpdate, User, utcnow
from ..models.enums import (
    ActivityKind,
    ApprovalAction,
    ApprovalStatus,
    NotificationKind,
    TaskUpdateKind,
)
from ..schemas.approvals import ApprovalCreate, ApprovalDecision
from ..serializers import action_ok
from .access import as_uuid, can_access_team, require_permission
from .activity_services import add_activity, add_notification
from .errors import ConflictError, ForbiddenError, InvalidError, NotFoundError
from .planning_services import reviewer_ids

APPROVAL_NOT_FOUND = "That approval request no longer exists."


def _approval_for_actor(db: DbSession, actor: User, approval_id: str) -> tuple[Approval, Sprint]:
    approval = db.get(Approval, as_uuid(approval_id, not_found=APPROVAL_NOT_FOUND))
    if approval is None:
        raise NotFoundError(APPROVAL_NOT_FOUND)
    sprint = db.get(Sprint, approval.sprint_id)
    if sprint is None or not can_access_team(db, actor, sprint.team_id):
        raise NotFoundError(APPROVAL_NOT_FOUND)
    return approval, sprint


def create_approval(db: DbSession, actor: User, payload: ApprovalCreate) -> dict:
    require_permission(
        actor, "create_approval_requests", "Approval requests are raised by developers who own the work."
    )
    sprint = db.get(Sprint, as_uuid(payload.sprintId, not_found="Choose the sprint this request relates to."))
    if sprint is None:
        raise InvalidError("Choose the sprint this request relates to.")
    if not can_access_team(db, actor, sprint.team_id):
        raise NotFoundError("That sprint is not available.")

    title = payload.title.strip()
    description = payload.description.strip()
    reason = payload.reason.strip()
    impact = payload.impact.strip()
    effort = payload.effort.strip()
    if not title or not description or not reason or not impact or not effort:
        raise InvalidError("Fill in every field so the trade-off is clear.")

    task: Task | None = None
    if payload.relatedTaskId:
        task = db.get(Task, as_uuid(payload.relatedTaskId, not_found="That task no longer exists."))
        if task is None:
            raise NotFoundError("That task no longer exists.")
        if task.sprint_id != sprint.id:
            raise InvalidError("That task is not part of this sprint.")

    now = utcnow()
    approval = Approval(
        kind=payload.kind,
        title=title,
        description=description,
        reason=reason,
        impact=impact,
        effort=effort,
        sprint_id=sprint.id,
        requester_id=actor.id,
        related_task_id=task.id if task is not None else None,
        submitted_at=now,
        status=ApprovalStatus.pending,
    )
    db.add(approval)
    db.flush()
    db.add(
        ApprovalEvent(
            approval_id=approval.id,
            at=now,
            actor_id=actor.id,
            action=ApprovalAction.submitted,
            position=0,
        )
    )
    if task is not None:
        task.updated_at = now
        db.add(
            TaskUpdate(
                task_id=task.id,
                user_id=actor.id,
                at=now,
                kind=TaskUpdateKind.scope,
                message=f"Raised an approval request: {title}",
            )
        )
    add_activity(
        db,
        team_id=sprint.team_id,
        actor_id=actor.id,
        kind=ActivityKind.approval,
        text=f"requested approval: {title}",
        href=f"/approvals?tab=requests&id={approval.id}",
        at=now,
    )
    for reviewer_id in reviewer_ids(db, sprint.team_id, actor.id):
        add_notification(
            db,
            user_id=reviewer_id,
            kind=NotificationKind.approval,
            title=f"{actor.display_name} requested approval: {title}",
            body=(
                f"{APPROVAL_KIND_LABELS[payload.kind.value]} \u00b7 {effort}. "
                "Review the reason and expected impact."
            ),
            href=f"/approvals?tab=requests&id={approval.id}",
            at=now,
        )
    db.commit()
    return action_ok(entity_id=str(approval.id), message="Approval request sent to your supervisor.")


def decide_approval(db: DbSession, actor: User, approval_id: str, payload: ApprovalDecision) -> dict:
    require_permission(
        actor, "decide_approvals", "Only a supervisor or lead developer can decide approval requests."
    )
    approval, sprint = _approval_for_actor(db, actor, approval_id)
    if approval.requester_id == actor.id:
        raise ForbiddenError("You cannot decide your own approval request.")
    if approval.status != ApprovalStatus.pending:
        raise ConflictError("This request has already been decided.")
    comment = payload.comment.strip()
    if payload.decision != "approved" and not comment:
        raise InvalidError("Add a specific note so the developer knows what to do next.")

    now = utcnow()
    requester = db.get(User, approval.requester_id)
    approval.status = ApprovalStatus(payload.decision)
    approval.decided_by = actor.id
    approval.decided_at = now
    position = (
        db.scalar(
            select(func.count()).select_from(ApprovalEvent).where(ApprovalEvent.approval_id == approval.id)
        )
        or 0
    )
    db.add(
        ApprovalEvent(
            approval_id=approval.id,
            at=now,
            actor_id=actor.id,
            action=ApprovalAction(payload.decision),
            note=comment or None,
            position=position,
        )
    )
    action_label = (
        "approved"
        if payload.decision == "approved"
        else "rejected"
        if payload.decision == "rejected"
        else "requested changes on"
    )
    requester_name = requester.display_name if requester is not None else "the developer"
    add_activity(
        db,
        team_id=sprint.team_id,
        actor_id=actor.id,
        kind=ActivityKind.approval,
        text=f"{action_label} {requester_name}'s request \u201c{approval.title}\u201d",
        href=f"/approvals?tab=requests&id={approval.id}",
        at=now,
    )
    if approval.related_task_id is not None:
        task = db.get(Task, approval.related_task_id)
        if task is not None:
            db.add(
                TaskUpdate(
                    task_id=task.id,
                    user_id=actor.id,
                    at=now,
                    kind=TaskUpdateKind.scope,
                    message=f"Approval {payload.decision.replace('_', ' ')}: {approval.title}",
                )
            )
    if requester is not None:
        status_word = payload.decision.replace("_", " ")
        add_notification(
            db,
            user_id=requester.id,
            kind=NotificationKind.approval,
            title=f"Approval request {status_word}: {approval.title}",
            body=(
                f"{actor.display_name}: \u201c{comment}\u201d"
                if comment
                else f"{actor.display_name} approved the request."
            ),
            href=f"/approvals?tab=requests&id={approval.id}",
            at=now,
        )
    db.commit()
    message = (
        "Request approved. The requester has been notified."
        if payload.decision == "approved"
        else "Request rejected. The requester has the reasoning."
        if payload.decision == "rejected"
        else "Changes requested. The requester has been notified."
    )
    return action_ok(message=message)


__all__ = ["create_approval", "decide_approval", "uuid"]
