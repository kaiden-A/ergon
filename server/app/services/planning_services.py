import math
import uuid
from datetime import date, timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session as DbSession

from ..config import get_settings
from ..domain.permissions import can
from ..domain.schedule import due_date_for_plan, sprint_weeks, week_for
from ..models import (
    Commitment,
    Responsibility,
    Sprint,
    Task,
    User,
    WeeklyPlan,
    WeeklyReview,
    utcnow,
)
from ..models.enums import (
    ActivityKind,
    NotificationKind,
    PlanStatus,
    ReviewOutcome,
    Role,
    WeeklyReviewStatus,
)
from ..schemas.planning import (
    CommitmentCreate,
    CommitmentPatch,
    PlanReviewIn,
    WeeklyFocusIn,
    WeeklyReviewIn,
)
from ..serializers import action_ok
from ..utils import local_today
from .access import (
    as_uuid,
    can_access_team,
    require_permission,
    require_sprint_access,
    team_members_by_role,
)
from .activity_services import add_activity, add_notification
from .errors import ConflictError, ForbiddenError, InvalidError, NotFoundError
from .gamification_services import (
    award_xp,
    evaluate_achievements,
    get_or_create_streak,
    next_week_streak,
)
from .settings_services import get_or_create_settings

PLAN_NOT_FOUND = "That plan no longer exists."
PLANNING_DENIED = "Only developers have a weekly plan."


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _plan_for_actor(db: DbSession, actor: User, plan_id: str) -> tuple[WeeklyPlan, Sprint]:
    plan = db.get(WeeklyPlan, as_uuid(plan_id, not_found=PLAN_NOT_FOUND))
    if plan is None:
        raise NotFoundError(PLAN_NOT_FOUND)
    sprint = db.get(Sprint, plan.sprint_id)
    if sprint is None or not can_access_team(db, actor, sprint.team_id):
        raise NotFoundError(PLAN_NOT_FOUND)
    return plan, sprint


def _plan_editable(plan: WeeklyPlan) -> bool:
    return plan.status in {PlanStatus.draft, PlanStatus.changes_requested}


def get_or_create_plan(
    db: DbSession, user_id: uuid.UUID, sprint: Sprint, week_start: date, week_end: date
) -> WeeklyPlan:
    plan = db.scalar(
        select(WeeklyPlan).where(
            WeeklyPlan.user_id == user_id,
            WeeklyPlan.sprint_id == sprint.id,
            WeeklyPlan.week_start == week_start,
        )
    )
    if plan is None:
        now = utcnow()
        plan = WeeklyPlan(
            sprint_id=sprint.id,
            user_id=user_id,
            week_start=week_start,
            week_end=week_end,
            status=PlanStatus.draft,
            weekly_focus="",
            created_at=now,
            updated_at=now,
        )
        db.add(plan)
        db.flush()
    return plan


def reviewer_ids(db: DbSession, team_id: uuid.UUID, exclude: uuid.UUID) -> list[uuid.UUID]:
    members = team_members_by_role(db, team_id)
    supervisors = [user.id for user, _ in members if user.role == Role.supervisor]
    leads = [user.id for user, _ in members if user.role == Role.lead]
    return [user_id for user_id in dict.fromkeys(supervisors + leads) if user_id != exclude]


def _week_label(sprint: Sprint, week_start: date) -> str:
    week = week_for(sprint.start_date, sprint.end_date, week_start)
    return week.label if week is not None else "weekly"


def _team_timezone(db: DbSession) -> str:
    row = get_or_create_settings(db)
    return row.workspace.get("timezone", get_settings().app_timezone)


def _responsibility_for_sprint(db: DbSession, sprint_id: uuid.UUID, value: str | None) -> uuid.UUID | None:
    if not value:
        return None
    message = "That responsibility is not part of this sprint."
    try:
        item_id = uuid.UUID(str(value))
    except (ValueError, AttributeError, TypeError) as exc:
        raise InvalidError(message) from exc
    item = db.get(Responsibility, item_id)
    if item is None or item.sprint_id != sprint_id:
        raise InvalidError(message)
    return item.id


def _valid_effort(value: float | None) -> float | None:
    if value is None:
        return None
    if not math.isfinite(value) or value < 0:
        raise InvalidError("Effort hours must be a positive number.")
    return value


def _normalize_reviews(payload: WeeklyReviewIn) -> list[dict]:
    return [
        {
            "commitmentId": item.commitmentId,
            "outcome": item.outcome.value,
            "note": item.note.strip(),
            "carryForward": item.outcome != ReviewOutcome.completed and item.carryForward,
        }
        for item in payload.commitmentReviews
    ]


# ---------------------------------------------------------------------------
# Weekly focus and commitments
# ---------------------------------------------------------------------------


def update_weekly_focus(db: DbSession, actor: User, payload: WeeklyFocusIn) -> dict:
    require_permission(actor, "view_planning", PLANNING_DENIED)
    sprint = require_sprint_access(db, actor, payload.sprintId)
    plan = get_or_create_plan(db, actor.id, sprint, payload.weekStart, payload.weekEnd)
    if not _plan_editable(plan):
        raise ConflictError("This plan is locked for review. Raise a scope change for significant additions.")
    plan.weekly_focus = payload.focus.strip()
    plan.updated_at = utcnow()
    db.commit()
    return action_ok(message="Weekly focus saved.")


def add_commitment(db: DbSession, actor: User, payload: CommitmentCreate) -> dict:
    require_permission(actor, "view_planning", PLANNING_DENIED)
    title = payload.title.strip()
    expected = payload.expectedOutcome.strip()
    if not title or not expected:
        raise InvalidError("A commitment needs a title and an expected outcome.")
    sprint = require_sprint_access(db, actor, payload.sprintId)
    plan = get_or_create_plan(db, actor.id, sprint, payload.weekStart, payload.weekEnd)
    if not _plan_editable(plan):
        raise ConflictError("This plan is locked for review. Raise a scope change to add significant work.")
    responsibility_id = _responsibility_for_sprint(db, sprint.id, payload.responsibilityId)
    effort = _valid_effort(payload.effortHours)
    now = utcnow()
    # A plan that was sent back for changes stays "changes_requested" while the
    # developer adds work, so the next submission is recognised as a resubmission.
    plan.updated_at = now
    commitment = Commitment(
        plan_id=plan.id,
        sprint_id=sprint.id,
        user_id=actor.id,
        responsibility_id=responsibility_id,
        title=title,
        description=payload.description.strip(),
        expected_outcome=expected,
        priority=payload.priority,
        effort_hours=effort,
        scheduled_date=payload.scheduledDate,
        completed=False,
        created_at=now,
    )
    db.add(commitment)
    db.commit()
    return action_ok(entity_id=str(commitment.id), message="Commitment added.")


def _commitment_for_actor(db: DbSession, actor: User, commitment_id: str) -> tuple[Commitment, WeeklyPlan]:
    commitment = db.get(Commitment, as_uuid(commitment_id, not_found="That commitment no longer exists."))
    if commitment is None:
        raise NotFoundError("That commitment no longer exists.")
    sprint = db.get(Sprint, commitment.sprint_id)
    if sprint is None or not can_access_team(db, actor, sprint.team_id):
        raise NotFoundError("That commitment no longer exists.")
    plan = db.get(WeeklyPlan, commitment.plan_id)
    if plan is None:
        raise NotFoundError("That commitment no longer exists.")
    return commitment, plan


def update_commitment(db: DbSession, actor: User, commitment_id: str, payload: CommitmentPatch) -> dict:
    commitment, plan = _commitment_for_actor(db, actor, commitment_id)
    if commitment.user_id != actor.id:
        raise ForbiddenError("You can only edit your own commitments.")
    if not _plan_editable(plan):
        raise ConflictError("This plan is locked for review. Raise a scope change to change approved work.")
    fields = payload.model_fields_set
    title = commitment.title if payload.title is None else payload.title.strip()
    expected = (
        commitment.expected_outcome if payload.expectedOutcome is None else payload.expectedOutcome.strip()
    )
    if not title or not expected:
        raise InvalidError("A commitment needs a title and an expected outcome.")
    commitment.title = title
    commitment.expected_outcome = expected
    if "description" in fields and payload.description is not None:
        commitment.description = payload.description.strip()
    if "priority" in fields and payload.priority is not None:
        commitment.priority = payload.priority
    if "effortHours" in fields:
        commitment.effort_hours = _valid_effort(payload.effortHours)
    if "responsibilityId" in fields:
        commitment.responsibility_id = _responsibility_for_sprint(
            db, commitment.sprint_id, payload.responsibilityId
        )
    if "scheduledDate" in fields and payload.scheduledDate is not None:
        commitment.scheduled_date = payload.scheduledDate
    db.commit()
    return action_ok(message="Commitment updated.")


def delete_commitment(db: DbSession, actor: User, commitment_id: str) -> dict:
    commitment, plan = _commitment_for_actor(db, actor, commitment_id)
    if commitment.user_id != actor.id:
        raise ForbiddenError("You can only remove your own commitments.")
    if not _plan_editable(plan):
        raise ConflictError("This plan is locked for review. Raise a scope change instead.")
    db.execute(update(Task).where(Task.commitment_id == commitment.id).values(commitment_id=None))
    db.delete(commitment)
    db.commit()
    return action_ok(message="Commitment removed.")


# ---------------------------------------------------------------------------
# Plan review
# ---------------------------------------------------------------------------


def submit_weekly_plan(db: DbSession, actor: User, plan_id: str) -> dict:
    plan, sprint = _plan_for_actor(db, actor, plan_id)
    if plan.user_id != actor.id:
        raise ForbiddenError("You can only submit your own plan.")
    if not can(actor.role, "view_planning"):
        raise ForbiddenError("Only developers submit weekly plans.")
    if plan.status in {PlanStatus.submitted, PlanStatus.approved}:
        raise ConflictError("This plan is already awaiting review or approved.")
    commitments = list(
        db.scalars(
            select(Commitment)
            .where(Commitment.plan_id == plan.id)
            .order_by(Commitment.scheduled_date.asc(), Commitment.created_at.asc())
        )
    )
    if not commitments:
        raise InvalidError("Add at least one commitment before submitting.")
    if any(not item.title.strip() or not item.expected_outcome.strip() for item in commitments):
        raise InvalidError("Every commitment needs a clear expected outcome before submitting.")

    previous = plan.status
    is_resubmission = previous == PlanStatus.changes_requested
    now = utcnow()
    settings_row = get_or_create_settings(db)
    week_label = _week_label(sprint, plan.week_start)
    plan.status = PlanStatus.submitted
    plan.submitted_at = now
    plan.reviewed_at = None
    plan.reviewer_id = None
    plan.review_comment = None
    plan.updated_at = now

    xp = 0
    if not is_resubmission:
        streak = get_or_create_streak(db, sprint.team_id, actor.id)
        count, last_start = next_week_streak(
            streak.planning_count, streak.last_plan_week_start, plan.week_start
        )
        streak.planning_count = count
        streak.last_plan_week_start = last_start
        streak.best_planning = max(streak.best_planning, count)
        due = due_date_for_plan(plan.week_start, settings_row.workspace.get("planDueDay", "Monday"))
        on_time = local_today(_team_timezone(db)) <= due
        db.flush()
        if on_time:
            xp += award_xp(
                db,
                team_id=sprint.team_id,
                user_id=actor.id,
                rule_id="weekly_plan_on_time",
                reason=f"{week_label} plan submitted on time",
                idempotency_key=f"plan-on-time:{plan.id}",
                source_id=str(plan.id),
                at=now,
                settings_row=settings_row,
            )
    unlocked = evaluate_achievements(db, team_id=sprint.team_id, user_id=actor.id, at=now)
    verb = "resubmitted" if is_resubmission else "submitted"
    count_word = "commitment" if len(commitments) == 1 else "commitments"
    for reviewer_id in reviewer_ids(db, sprint.team_id, actor.id):
        add_notification(
            db,
            user_id=reviewer_id,
            kind=NotificationKind.plan_review,
            title=f"{actor.display_name} {verb} a {week_label} plan",
            body=(
                f"{len(commitments)} {count_word} \u00b7 "
                f"{'updated after feedback' if is_resubmission else 'ready for review'}."
            ),
            href=f"/approvals?tab=plans&id={plan.id}",
            at=now,
        )
    add_activity(
        db,
        team_id=sprint.team_id,
        actor_id=actor.id,
        kind=ActivityKind.plan,
        text=f"{verb} {week_label} plan",
        href=f"/approvals?tab=plans&id={plan.id}",
        at=now,
    )
    db.commit()

    if xp:
        suffix = f" \u00b7 {', '.join(unlocked)} unlocked" if unlocked else ""
        message = f"{week_label} plan submitted. +{xp} XP{suffix}"
    else:
        message = f"{week_label} plan submitted for review."
    return action_ok(message=message, xp=xp or None, unlocked=unlocked or None)


def review_weekly_plan(db: DbSession, actor: User, plan_id: str, payload: PlanReviewIn) -> dict:
    require_permission(actor, "review_plans", "Only a supervisor or lead developer can review weekly plans.")
    plan, sprint = _plan_for_actor(db, actor, plan_id)
    if plan.user_id == actor.id:
        raise ForbiddenError("You cannot review your own weekly plan.")
    if plan.status != PlanStatus.submitted:
        raise ConflictError("This plan is not waiting for review right now.")
    comment = payload.comment.strip()
    if payload.decision == "changes_requested" and not comment:
        raise InvalidError("Add a specific note so the developer knows what to adjust.")
    developer = db.get(User, plan.user_id)
    now = utcnow()
    week_label = _week_label(sprint, plan.week_start)
    plan.status = PlanStatus(payload.decision)
    plan.reviewed_at = now
    plan.reviewer_id = actor.id
    plan.review_comment = comment or None
    plan.updated_at = now
    developer_name = developer.display_name if developer is not None else "the developer"
    add_activity(
        db,
        team_id=sprint.team_id,
        actor_id=actor.id,
        kind=ActivityKind.plan,
        text=(
            f"approved {developer_name}'s {week_label} plan"
            if payload.decision == "approved"
            else f"requested changes on {developer_name}'s {week_label} plan"
        ),
        href=f"/approvals?tab=plans&id={plan.id}",
        at=now,
    )
    if developer is not None:
        add_notification(
            db,
            user_id=developer.id,
            kind=NotificationKind.plan_review,
            title=(
                f"Your {week_label} plan was approved"
                if payload.decision == "approved"
                else f"Changes requested on your {week_label} plan"
            ),
            body=(
                f"{actor.display_name}: \u201c{comment}\u201d"
                if comment
                else f"{actor.display_name} approved your plan."
            ),
            href=f"/planning?week={plan.week_start.isoformat()}",
            at=now,
        )
    db.commit()
    first_name = developer.display_name.split(" ")[0] if developer is not None else "Developer"
    message = (
        f"{first_name} notified that the plan is approved."
        if payload.decision == "approved"
        else f"{first_name} notified about the requested changes."
    )
    return action_ok(message=message)


# ---------------------------------------------------------------------------
# Weekly reflection
# ---------------------------------------------------------------------------


def save_weekly_review(db: DbSession, actor: User, plan_id: str, payload: WeeklyReviewIn) -> dict:
    plan, sprint = _plan_for_actor(db, actor, plan_id)
    if plan.user_id != actor.id:
        raise ForbiddenError("You can only reflect on your own week.")
    if not can(actor.role, "view_planning"):
        raise ForbiddenError("Only developers submit weekly reflections.")
    week = week_for(sprint.start_date, sprint.end_date, plan.week_start)
    if week is None:
        raise InvalidError("That week is not part of a sprint.")
    commitments = list(
        db.scalars(
            select(Commitment)
            .where(Commitment.plan_id == plan.id)
            .order_by(Commitment.scheduled_date.asc(), Commitment.created_at.asc())
        )
    )
    reviews_by_commitment = {item.commitmentId: item for item in payload.commitmentReviews}
    for commitment in commitments:
        review = reviews_by_commitment.get(str(commitment.id))
        if review is None or (review.outcome != ReviewOutcome.completed and not review.note.strip()):
            raise InvalidError(
                "Choose an outcome for every commitment and add a short note for anything unfinished."
            )
    if payload.submit and (
        not payload.accomplished.strip() or not payload.prevented.strip() or not payload.improve.strip()
    ):
        raise InvalidError("Answer all three questions before submitting.")
    existing = db.scalar(select(WeeklyReview).where(WeeklyReview.plan_id == plan.id))
    if existing is not None and existing.status == WeeklyReviewStatus.submitted:
        raise ConflictError("This reflection is already submitted.")

    now = utcnow()
    week_label = week.label
    normalized = _normalize_reviews(payload)
    complete_count = sum(1 for item in normalized if item["outcome"] == ReviewOutcome.completed.value)

    if not payload.submit:
        review_row = existing
        if review_row is None:
            review_row = WeeklyReview(
                plan_id=plan.id,
                sprint_id=sprint.id,
                user_id=actor.id,
                week_start=plan.week_start,
                week_end=plan.week_end,
                status=WeeklyReviewStatus.draft,
                accomplished=payload.accomplished.strip(),
                prevented=payload.prevented.strip(),
                improve=payload.improve.strip(),
                commitment_reviews=normalized,
                created_at=now,
                updated_at=now,
            )
            db.add(review_row)
        else:
            review_row.accomplished = payload.accomplished.strip()
            review_row.prevented = payload.prevented.strip()
            review_row.improve = payload.improve.strip()
            review_row.commitment_reviews = normalized
            review_row.updated_at = now
        db.commit()
        return action_ok(message="Reflection saved as a draft.")

    review_row = existing
    if review_row is None:
        review_row = WeeklyReview(
            plan_id=plan.id,
            sprint_id=sprint.id,
            user_id=actor.id,
            week_start=plan.week_start,
            week_end=plan.week_end,
            status=WeeklyReviewStatus.submitted,
            accomplished=payload.accomplished.strip(),
            prevented=payload.prevented.strip(),
            improve=payload.improve.strip(),
            commitment_reviews=normalized,
            submitted_at=now,
            created_at=now,
            updated_at=now,
        )
        db.add(review_row)
    else:
        review_row.status = WeeklyReviewStatus.submitted
        review_row.accomplished = payload.accomplished.strip()
        review_row.prevented = payload.prevented.strip()
        review_row.improve = payload.improve.strip()
        review_row.commitment_reviews = normalized
        review_row.submitted_at = now
        review_row.updated_at = now

    later_weeks = [
        item for item in sprint_weeks(sprint.start_date, sprint.end_date) if item.week_start > plan.week_start
    ]
    next_week = later_weeks[0] if later_weeks else None
    for commitment in commitments:
        item = reviews_by_commitment[str(commitment.id)]
        commitment.completed = item.outcome == ReviewOutcome.completed
        commitment.review_outcome = item.outcome
        commitment.outcome_note = None if item.outcome == ReviewOutcome.completed else item.note.strip()
        if item.outcome == ReviewOutcome.completed or not item.carryForward or next_week is None:
            continue
        already_carried = db.scalar(
            select(Commitment.id).where(
                Commitment.carried_from_id == commitment.id, Commitment.sprint_id == sprint.id
            )
        )
        if already_carried is not None:
            continue
        next_plan = get_or_create_plan(db, actor.id, sprint, next_week.week_start, next_week.week_end)
        proposed = commitment.scheduled_date + timedelta(days=7)
        scheduled = min(max(proposed, next_week.week_start), next_week.week_end)
        db.add(
            Commitment(
                plan_id=next_plan.id,
                sprint_id=sprint.id,
                user_id=actor.id,
                responsibility_id=commitment.responsibility_id,
                title=commitment.title,
                description=commitment.description,
                expected_outcome=commitment.expected_outcome,
                priority=commitment.priority,
                effort_hours=commitment.effort_hours,
                scheduled_date=scheduled,
                completed=False,
                carried_from_id=commitment.id,
                created_at=now,
            )
        )
    db.flush()

    streak = get_or_create_streak(db, sprint.team_id, actor.id)
    count, last_start = next_week_streak(streak.review_count, streak.last_review_week_start, plan.week_start)
    streak.review_count = count
    streak.last_review_week_start = last_start
    streak.best_review = max(streak.best_review, count)
    db.flush()

    settings_row = get_or_create_settings(db)
    xp = award_xp(
        db,
        team_id=sprint.team_id,
        user_id=actor.id,
        rule_id="weekly_review",
        reason=f"{week_label} reflection completed",
        idempotency_key=f"weekly-review:{plan.id}",
        source_id=str(plan.id),
        at=now,
        settings_row=settings_row,
    )
    unlocked = evaluate_achievements(db, team_id=sprint.team_id, user_id=actor.id, at=now)
    for reviewer_id in reviewer_ids(db, sprint.team_id, actor.id):
        add_notification(
            db,
            user_id=reviewer_id,
            kind=NotificationKind.review,
            title=f"{actor.display_name} submitted a {week_label} reflection",
            body=(
                f"{complete_count} of {len(commitments)} commitments completed. "
                "The context is in Team Insights."
            ),
            href="/insights",
            at=now,
        )
    add_activity(
        db,
        team_id=sprint.team_id,
        actor_id=actor.id,
        kind=ActivityKind.review,
        text=f"submitted the {week_label} reflection",
        href="/insights",
        at=now,
    )
    db.commit()
    if xp:
        suffix = f" \u00b7 {', '.join(unlocked)} unlocked" if unlocked else ""
        message = f"Reflection submitted. +{xp} XP{suffix}"
    else:
        message = "Reflection submitted."
    return action_ok(message=message, xp=xp or None, unlocked=unlocked or None)
