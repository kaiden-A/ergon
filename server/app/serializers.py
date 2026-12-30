"""Wire serializers: snake_case columns -> camelCase JSON matching client/lib/types.ts.

Optional fields are omitted when empty, exactly like the TypeScript optionals
the prototype store produced. Timestamps are ISO-8601 UTC strings; date-only
values are YYYY-MM-DD.
"""

from typing import Any

from .models import (
    ActivityEvent,
    Approval,
    ApprovalEvent,
    Blocker,
    Commitment,
    EmailLog,
    Notification,
    Objective,
    Project,
    Responsibility,
    Retrospective,
    Sprint,
    SprintIntent,
    Streak,
    Subtask,
    Task,
    TaskLink,
    TaskUpdate,
    Team,
    TeamMember,
    TimelineEmail,
    TimelinePhase,
    User,
    UserAchievement,
    WeeklyPlan,
    WeeklyReview,
    WorkspaceSettings,
    XpTransaction,
)
from .utils import iso, iso_date


def user_out(user: User) -> dict[str, Any]:
    prefs = user.notification_prefs or {}
    return {
        "id": str(user.id),
        "name": user.display_name,
        "email": user.email or "",
        "role": user.role.value,
        "title": user.title,
        "avatarTone": user.avatar_tone.value,
        "timezone": user.timezone,
        "notificationPrefs": {
            "inApp": bool(prefs.get("inApp", True)),
            "emailDigest": bool(prefs.get("emailDigest", False)),
        },
    }


def team_out(team: Team) -> dict[str, Any]:
    return {"id": str(team.id), "name": team.name, "description": team.description}


def team_member_out(member: TeamMember) -> dict[str, Any]:
    return {
        "id": str(member.id),
        "teamId": str(member.team_id),
        "userId": str(member.user_id),
        "teamRole": member.team_role.value,
        "joinedAt": iso_date(member.joined_at),
    }


def timeline_phase_out(phase: TimelinePhase) -> dict[str, Any]:
    return {
        "id": str(phase.id),
        "teamId": str(phase.team_id),
        "title": phase.title,
        "description": phase.description,
        "startDate": iso_date(phase.start_date),
        "endDate": iso_date(phase.end_date),
        "highlighted": phase.highlighted,
        "notifyOnStart": phase.notify_on_start,
        "createdAt": iso(phase.created_at),
        "updatedAt": iso(phase.updated_at),
    }


def timeline_email_out(email: TimelineEmail) -> dict[str, Any]:
    return {
        "id": str(email.id),
        "teamId": str(email.team_id),
        "phaseId": str(email.phase_id),
        "phaseTitle": email.phase_title,
        "subject": email.subject,
        "body": email.body,
        "sentAt": iso(email.sent_at),
        "sentBy": str(email.sent_by),
        "recipientIds": list(email.recipient_ids or []),
    }


def objective_out(objective: Objective) -> dict[str, Any]:
    data: dict[str, Any] = {
        "id": str(objective.id),
        "title": objective.title,
        "description": objective.description,
    }
    if objective.baseline_progress is not None:
        data["baselineProgress"] = objective.baseline_progress
    return data


def project_out(project: Project) -> dict[str, Any]:
    return {
        "id": str(project.id),
        "teamId": str(project.team_id),
        "name": project.name,
        "description": project.description,
        "createdAt": iso(project.created_at),
        "updatedAt": iso(project.updated_at),
    }


def sprint_out(sprint: Sprint, objectives: list[Objective]) -> dict[str, Any]:
    return {
        "id": str(sprint.id),
        "teamId": str(sprint.team_id),
        "projectId": str(sprint.project_id),
        "code": sprint.code,
        "name": sprint.name,
        "description": sprint.description,
        "startDate": iso_date(sprint.start_date),
        "endDate": iso_date(sprint.end_date),
        "status": sprint.status.value,
        "objectives": [objective_out(item) for item in objectives],
    }


def responsibility_out(item: Responsibility) -> dict[str, Any]:
    return {
        "id": str(item.id),
        "sprintId": str(item.sprint_id),
        "userId": str(item.user_id),
        "title": item.title,
        "summary": item.summary,
        "expectations": item.expectations,
        "color": item.color.value,
        "origin": item.origin.value,
        "createdAt": iso(item.created_at),
    }


def sprint_intent_out(intent: SprintIntent) -> dict[str, Any]:
    return {
        "id": str(intent.id),
        "sprintId": str(intent.sprint_id),
        "userId": str(intent.user_id),
        "summary": intent.summary,
        "milestones": list(intent.milestones or []),
        "updatedAt": iso(intent.updated_at),
    }


def weekly_plan_out(plan: WeeklyPlan) -> dict[str, Any]:
    data: dict[str, Any] = {
        "id": str(plan.id),
        "sprintId": str(plan.sprint_id),
        "userId": str(plan.user_id),
        "weekStart": iso_date(plan.week_start),
        "weekEnd": iso_date(plan.week_end),
        "status": plan.status.value,
        "weeklyFocus": plan.weekly_focus,
    }
    if plan.submitted_at is not None:
        data["submittedAt"] = iso(plan.submitted_at)
    if plan.reviewed_at is not None:
        data["reviewedAt"] = iso(plan.reviewed_at)
    if plan.reviewer_id is not None:
        data["reviewerId"] = str(plan.reviewer_id)
    if plan.review_comment is not None:
        data["reviewComment"] = plan.review_comment
    return data


def commitment_out(item: Commitment) -> dict[str, Any]:
    data: dict[str, Any] = {
        "id": str(item.id),
        "planId": str(item.plan_id),
        "sprintId": str(item.sprint_id),
        "userId": str(item.user_id),
        "title": item.title,
        "description": item.description,
        "expectedOutcome": item.expected_outcome,
        "priority": item.priority.value,
        "scheduledDate": iso_date(item.scheduled_date),
        "completed": item.completed,
        "createdAt": iso(item.created_at),
    }
    if item.responsibility_id is not None:
        data["responsibilityId"] = str(item.responsibility_id)
    if item.effort_hours is not None:
        data["effortHours"] = item.effort_hours
    if item.review_outcome is not None:
        data["reviewOutcome"] = item.review_outcome.value
    if item.outcome_note is not None:
        data["outcomeNote"] = item.outcome_note
    if item.carried_from_id is not None:
        data["carriedFromId"] = str(item.carried_from_id)
    return data


def link_out(link: TaskLink) -> dict[str, Any]:
    return {"id": str(link.id), "label": link.label, "url": link.url}


def subtask_out(subtask: Subtask) -> dict[str, Any]:
    return {"id": str(subtask.id), "title": subtask.title, "done": subtask.done}


def task_out(task: Task, links: list[TaskLink], subtasks: list[Subtask]) -> dict[str, Any]:
    data: dict[str, Any] = {
        "id": str(task.id),
        "key": task.key,
        "title": task.title,
        "description": task.description,
        "status": task.status.value,
        "priority": task.priority.value,
        "reporterId": str(task.reporter_id),
        "sprintId": str(task.sprint_id),
        "labels": list(task.labels or []),
        "links": [link_out(link) for link in links],
        "subtasks": [subtask_out(subtask) for subtask in subtasks],
        "selfInitiated": task.self_initiated,
        "createdAt": iso(task.created_at),
        "updatedAt": iso(task.updated_at),
    }
    if task.assignee_id is not None:
        data["assigneeId"] = str(task.assignee_id)
    if task.responsibility_id is not None:
        data["responsibilityId"] = str(task.responsibility_id)
    if task.commitment_id is not None:
        data["commitmentId"] = str(task.commitment_id)
    if task.objective_id is not None:
        data["objectiveId"] = str(task.objective_id)
    if task.due_date is not None:
        data["dueDate"] = iso_date(task.due_date)
    return data


def task_update_out(update: TaskUpdate) -> dict[str, Any]:
    return {
        "id": str(update.id),
        "taskId": str(update.task_id),
        "userId": str(update.user_id),
        "at": iso(update.at),
        "kind": update.kind.value,
        "message": update.message,
    }


def blocker_out(blocker: Blocker) -> dict[str, Any]:
    data: dict[str, Any] = {
        "id": str(blocker.id),
        "taskId": str(blocker.task_id),
        "sprintId": str(blocker.sprint_id),
        "reportedBy": str(blocker.reported_by),
        "description": blocker.description,
        "reason": blocker.reason,
        "requiredAssistance": blocker.required_assistance,
        "relevantTeam": blocker.relevant_team,
        "reportedAt": iso(blocker.reported_at),
        "status": blocker.status.value,
    }
    if blocker.relevant_person_id is not None:
        data["relevantPersonId"] = str(blocker.relevant_person_id)
    if blocker.resolved_by is not None:
        data["resolvedBy"] = str(blocker.resolved_by)
    if blocker.resolved_at is not None:
        data["resolvedAt"] = iso(blocker.resolved_at)
    if blocker.resolution_note is not None:
        data["resolutionNote"] = blocker.resolution_note
    return data


def approval_event_out(event: ApprovalEvent) -> dict[str, Any]:
    data: dict[str, Any] = {
        "id": str(event.id),
        "at": iso(event.at),
        "actorId": str(event.actor_id),
        "action": event.action.value,
    }
    if event.note:
        data["note"] = event.note
    return data


def approval_out(approval: Approval, events: list[ApprovalEvent]) -> dict[str, Any]:
    data: dict[str, Any] = {
        "id": str(approval.id),
        "kind": approval.kind.value,
        "title": approval.title,
        "description": approval.description,
        "reason": approval.reason,
        "impact": approval.impact,
        "effort": approval.effort,
        "sprintId": str(approval.sprint_id),
        "requesterId": str(approval.requester_id),
        "submittedAt": iso(approval.submitted_at),
        "status": approval.status.value,
        "history": [approval_event_out(event) for event in events],
    }
    if approval.related_task_id is not None:
        data["relatedTaskId"] = str(approval.related_task_id)
    if approval.decided_by is not None:
        data["decidedBy"] = str(approval.decided_by)
    if approval.decided_at is not None:
        data["decidedAt"] = iso(approval.decided_at)
    return data


def weekly_review_out(review: WeeklyReview) -> dict[str, Any]:
    data: dict[str, Any] = {
        "id": str(review.id),
        "planId": str(review.plan_id),
        "sprintId": str(review.sprint_id),
        "userId": str(review.user_id),
        "weekStart": iso_date(review.week_start),
        "weekEnd": iso_date(review.week_end),
        "status": review.status.value,
        "accomplished": review.accomplished,
        "prevented": review.prevented,
        "improve": review.improve,
        "commitmentReviews": list(review.commitment_reviews or []),
        "updatedAt": iso(review.updated_at),
    }
    if review.submitted_at is not None:
        data["submittedAt"] = iso(review.submitted_at)
    return data


def notification_out(item: Notification) -> dict[str, Any]:
    data: dict[str, Any] = {
        "id": str(item.id),
        "userId": str(item.user_id),
        "kind": item.kind.value,
        "title": item.title,
        "body": item.body,
        "href": item.href,
        "createdAt": iso(item.created_at),
    }
    if item.read_at is not None:
        data["readAt"] = iso(item.read_at)
    return data


def user_achievement_out(item: UserAchievement) -> dict[str, Any]:
    return {
        "id": str(item.id),
        "teamId": str(item.team_id),
        "userId": str(item.user_id),
        "achievementId": item.achievement_id,
        "earnedAt": iso(item.earned_at),
    }


def xp_transaction_out(item: XpTransaction) -> dict[str, Any]:
    data: dict[str, Any] = {
        "id": str(item.id),
        "teamId": str(item.team_id),
        "userId": str(item.user_id),
        "ruleId": item.rule_id,
        "amount": item.amount,
        "reason": item.reason,
        "idempotencyKey": item.idempotency_key,
        "createdAt": iso(item.created_at),
    }
    if item.source_id is not None:
        data["sourceId"] = item.source_id
    return data


def streak_out(item: Streak) -> dict[str, Any]:
    data: dict[str, Any] = {
        "teamId": str(item.team_id),
        "userId": str(item.user_id),
        "planningCount": item.planning_count,
        "reviewCount": item.review_count,
        "bestPlanning": item.best_planning,
        "bestReview": item.best_review,
    }
    if item.last_plan_week_start is not None:
        data["lastPlanWeekStart"] = iso_date(item.last_plan_week_start)
    if item.last_review_week_start is not None:
        data["lastReviewWeekStart"] = iso_date(item.last_review_week_start)
    return data


def retrospective_out(item: Retrospective) -> dict[str, Any]:
    data: dict[str, Any] = {
        "id": str(item.id),
        "sprintId": str(item.sprint_id),
        "status": item.status.value,
        "summary": item.summary,
        "whatWorked": list(item.what_worked or []),
        "whatDidnt": list(item.what_didnt or []),
        "experiments": list(item.experiments or []),
        "participation": item.participation,
        "createdAt": iso(item.created_at),
    }
    if item.published_at is not None:
        data["publishedAt"] = iso(item.published_at)
    return data


def activity_out(item: ActivityEvent) -> dict[str, Any]:
    data: dict[str, Any] = {
        "id": str(item.id),
        "at": iso(item.at),
        "actorId": str(item.actor_id),
        "kind": item.kind.value,
        "text": item.text,
    }
    if item.team_id is not None:
        data["teamId"] = str(item.team_id)
    if item.href is not None:
        data["href"] = item.href
    return data


def settings_out(row: WorkspaceSettings) -> dict[str, Any]:
    return {
        "workspace": dict(row.workspace or {}),
        "notificationRules": list(row.notification_rules or []),
        "xpRules": list(row.xp_rules or []),
    }


def email_log_out(item: EmailLog) -> dict[str, Any]:
    return {
        "id": str(item.id),
        "userId": str(item.user_id) if item.user_id else None,
        "kind": item.kind,
        "to": item.to_email,
        "subject": item.subject,
        "status": item.status,
        "providerId": item.provider_id,
        "error": item.error,
        "createdAt": iso(item.created_at),
    }


def action_ok(
    *,
    message: str | None = None,
    entity_id: str | None = None,
    key: str | None = None,
    xp: int | None = None,
    unlocked: list[str] | None = None,
) -> dict[str, Any]:
    """The ActionResult envelope the client store actions return."""
    data: dict[str, Any] = {"ok": True}
    if entity_id is not None:
        data["id"] = entity_id
    if key is not None:
        data["key"] = key
    if message is not None:
        data["message"] = message
    if xp:
        data["xp"] = xp
    if unlocked:
        data["unlocked"] = unlocked
    return data
