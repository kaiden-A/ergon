"""XP ledger, streaks and badges.

Every award carries an idempotency key, existing ledger entries never change,
and rule values are read at award time (changes apply to future awards only).
"""

import uuid
from datetime import date, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from ..domain.catalog import (
    ACHIEVEMENTS,
    TASK_STATUS_WEIGHTS,
    WEEKDAY_INDEX,
)
from ..models import (
    Blocker,
    Objective,
    Sprint,
    Streak,
    Task,
    TeamMember,
    User,
    UserAchievement,
    WorkspaceSettings,
    XpTransaction,
)
from ..models.enums import ActivityKind, BlockerStatus, NotificationKind, TaskStatus
from ..utils import round_half_up
from .activity_services import add_activity, add_notification
from .settings_services import get_or_create_settings


def rule_value(settings_row: WorkspaceSettings, rule_id: str) -> tuple[int, bool]:
    for item in settings_row.xp_rules or []:
        if item.get("id") == rule_id:
            return int(item.get("xp", 0)), bool(item.get("enabled", False))
    return 0, False


def award_xp(
    db: DbSession,
    *,
    team_id: uuid.UUID,
    user_id: uuid.UUID,
    rule_id: str,
    reason: str,
    idempotency_key: str,
    source_id: str | None,
    at: datetime,
    settings_row: WorkspaceSettings | None = None,
) -> int:
    settings_row = settings_row or get_or_create_settings(db)
    xp, enabled = rule_value(settings_row, rule_id)
    if not enabled or xp <= 0:
        return 0
    existing = db.scalar(select(XpTransaction.id).where(XpTransaction.idempotency_key == idempotency_key))
    if existing is not None:
        return 0
    db.add(
        XpTransaction(
            team_id=team_id,
            user_id=user_id,
            rule_id=rule_id,
            amount=xp,
            reason=reason,
            source_id=source_id,
            idempotency_key=idempotency_key,
            created_at=at,
        )
    )
    return xp


def get_or_create_streak(db: DbSession, team_id: uuid.UUID, user_id: uuid.UUID) -> Streak:
    streak = db.get(Streak, (team_id, user_id))
    if streak is None:
        streak = Streak(team_id=team_id, user_id=user_id)
        db.add(streak)
        db.flush()
    return streak


def next_week_streak(current_count: int, last_week_start: date | None, week_start: date) -> tuple[int, date]:
    """A week continues the streak only when it starts exactly 7 days later."""
    if last_week_start == week_start:
        return max(1, current_count), week_start
    if last_week_start is not None and (week_start - last_week_start).days == 7:
        return current_count + 1, week_start
    return 1, week_start


def due_date_for_week(week_start: date, due_day: str) -> date:
    return week_start + timedelta(days=WEEKDAY_INDEX.get(due_day, 0))


def objective_progress(
    db: DbSession, sprint_id: uuid.UUID, objective_id: uuid.UUID, baseline: int | None
) -> int:
    statuses = list(
        db.scalars(select(Task.status).where(Task.sprint_id == sprint_id, Task.objective_id == objective_id))
    )
    if not statuses:
        return baseline or 0
    total = sum(TASK_STATUS_WEIGHTS[status] for status in statuses)
    return round_half_up(total / len(statuses))


def outstanding_contributors(db: DbSession, sprint_id: uuid.UUID, objective_id: uuid.UUID) -> list[uuid.UUID]:
    """Assignees of tasks in this sprint linked to this objective, in creation order."""
    rows = db.execute(
        select(Task.assignee_id)
        .where(
            Task.sprint_id == sprint_id,
            Task.objective_id == objective_id,
            Task.assignee_id.is_not(None),
        )
        .order_by(Task.created_at.asc())
    ).all()
    seen: list[uuid.UUID] = []
    for (assignee_id,) in rows:
        if assignee_id is not None and assignee_id not in seen:
            seen.append(assignee_id)
    return seen


def team_developers(db: DbSession, team_id: uuid.UUID) -> list[User]:
    users = db.scalars(
        select(User)
        .join(TeamMember, TeamMember.user_id == User.id)
        .where(TeamMember.team_id == team_id, User.deleted_at.is_(None))
        .order_by(User.created_at.asc())
    )
    return [user for user in users if user.role in {"lead", "developer"}]


def _has_badge(db: DbSession, team_id: uuid.UUID, user_id: uuid.UUID, achievement_id: str) -> bool:
    return (
        db.scalar(
            select(UserAchievement.id).where(
                UserAchievement.team_id == team_id,
                UserAchievement.user_id == user_id,
                UserAchievement.achievement_id == achievement_id,
            )
        )
        is not None
    )


def evaluate_achievements(
    db: DbSession, *, team_id: uuid.UUID, user_id: uuid.UUID, at: datetime
) -> list[str]:
    """Evaluates the badge rules from current state and unlocks anything newly earned."""
    db.flush()  # make pending tasks, blockers, streaks and XP rows visible to the checks
    streak = db.get(Streak, (team_id, user_id))
    tx_rules = set(
        db.scalars(
            select(XpTransaction.rule_id).where(
                XpTransaction.team_id == team_id, XpTransaction.user_id == user_id
            )
        )
    )
    sprint_ids = list(db.scalars(select(Sprint.id).where(Sprint.team_id == team_id)))
    team_tasks = list(db.scalars(select(Task).where(Task.sprint_id.in_(sprint_ids)))) if sprint_ids else []
    objectives = (
        {row.id: row for row in db.scalars(select(Objective).where(Objective.sprint_id.in_(sprint_ids)))}
        if sprint_ids
        else {}
    )

    resolved_blocker_count = (
        len(
            list(
                db.scalars(
                    select(Blocker.id).where(
                        Blocker.sprint_id.in_(sprint_ids),
                        Blocker.status == BlockerStatus.resolved,
                        Blocker.resolved_by == user_id,
                    )
                )
            )
        )
        if sprint_ids
        else 0
    )

    def team_player_condition() -> bool:
        if "objective_shipped" in tx_rules:
            return True
        for task in team_tasks:
            if task.assignee_id != user_id or task.objective_id is None:
                continue
            objective = objectives.get(task.objective_id)
            if objective is None:
                continue
            related = [
                item
                for item in team_tasks
                if item.sprint_id == task.sprint_id and item.objective_id == objective.id
            ]
            if not related:
                if (objective.baseline_progress or 0) >= 100:
                    return True
                continue
            total = sum(TASK_STATUS_WEIGHTS[item.status] for item in related)
            if round_half_up(total / len(related)) >= 100:
                return True
        return False

    conditions: dict[str, bool] = {
        "ach_first_commit": any(
            task.assignee_id == user_id and task.status == TaskStatus.done for task in team_tasks
        )
        or "task_completed" in tx_rules,
        "ach_consistent": (streak.planning_count if streak else 0) >= 3,
        "ach_sprint_finisher": "sprint_finished" in tx_rules,
        "ach_problem_solver": resolved_blocker_count > 0,
        "ach_self_starter": any(
            task.assignee_id == user_id and task.self_initiated and task.status == TaskStatus.done
            for task in team_tasks
        )
        or "self_initiated" in tx_rules,
        "ach_team_player": team_player_condition(),
    }

    unlocked: list[str] = []
    for achievement in ACHIEVEMENTS:
        achievement_id = achievement["id"]
        if not conditions.get(achievement_id):
            continue
        if _has_badge(db, team_id, user_id, achievement_id):
            continue
        db.add(
            UserAchievement(
                team_id=team_id,
                user_id=user_id,
                achievement_id=achievement_id,
                earned_at=at,
            )
        )
        add_notification(
            db,
            user_id=user_id,
            kind=NotificationKind.achievement,
            title=f"Badge earned: {achievement['title']}",
            body=achievement["description"],
            href="/achievements",
            at=at,
        )
        add_activity(
            db,
            team_id=team_id,
            actor_id=user_id,
            kind=ActivityKind.achievement,
            text=f"earned the {achievement['title']} badge",
            href="/achievements",
            at=at,
        )
        unlocked.append(achievement["title"])
    return unlocked
