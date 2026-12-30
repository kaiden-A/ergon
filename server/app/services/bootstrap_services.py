"""One snapshot of everything the signed-in user can see.

Mirrors the AppData shape the client store already consumes, scoped to the
teams the user can access. Leads see every team; supervisors and developers
see only teams they belong to. The lead's first call for a brand-new
workspace returns an empty workspace (no teams) plus settings and catalogs.
"""

import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from ..domain.catalog import (
    ACHIEVEMENTS,
    LEVELS,
    TEAM_ACHIEVEMENTS,
)
from ..models import (
    ActivityEvent,
    Approval,
    ApprovalEvent,
    Blocker,
    Commitment,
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
    XpTransaction,
    utcnow,
)
from ..models.enums import Role
from ..serializers import (
    activity_out,
    approval_out,
    blocker_out,
    commitment_out,
    notification_out,
    project_out,
    responsibility_out,
    retrospective_out,
    settings_out,
    sprint_intent_out,
    sprint_out,
    streak_out,
    task_out,
    task_update_out,
    team_member_out,
    team_out,
    timeline_email_out,
    timeline_phase_out,
    user_achievement_out,
    user_out,
    weekly_plan_out,
    weekly_review_out,
    xp_transaction_out,
)
from ..utils import iso
from .settings_services import get_or_create_settings


def _parse_uuid(value: str | None) -> uuid.UUID | None:
    if not value:
        return None
    try:
        return uuid.UUID(str(value))
    except (ValueError, AttributeError, TypeError):
        return None


def build_bootstrap(db: DbSession, actor: User, team_id: str | None = None) -> dict[str, Any]:
    settings_row = get_or_create_settings(db)

    # --- teams the actor can see ------------------------------------------
    if actor.role == Role.lead:
        teams = list(db.scalars(select(Team).order_by(Team.created_at.asc(), Team.name.asc())))
    else:
        teams = list(
            db.scalars(
                select(Team)
                .join(TeamMember, TeamMember.team_id == Team.id)
                .where(TeamMember.user_id == actor.id)
                .order_by(Team.created_at.asc(), Team.name.asc())
            )
        )
    team_ids = [team.id for team in teams]
    requested = _parse_uuid(team_id)
    active_team_id = requested if requested in team_ids else (team_ids[0] if team_ids else None)

    team_members: list[TeamMember] = []
    users_by_id: dict[uuid.UUID, User] = {actor.id: actor}
    if team_ids:
        team_members = list(
            db.scalars(
                select(TeamMember)
                .where(TeamMember.team_id.in_(team_ids))
                .order_by(TeamMember.joined_at.asc(), TeamMember.id.asc())
            )
        )
        member_user_ids = {member.user_id for member in team_members} | {actor.id}
        for user in db.scalars(
            select(User).where(User.id.in_(member_user_ids)).order_by(User.created_at.asc())
        ):
            users_by_id[user.id] = user

    # --- projects ----------------------------------------------------------
    projects: list[Project] = []
    if team_ids:
        projects = list(
            db.scalars(
                select(Project)
                .where(Project.team_id.in_(team_ids))
                .order_by(Project.created_at.asc(), Project.name.asc())
            )
        )

    # --- sprints and their children ---------------------------------------
    sprints: list[Sprint] = []
    objectives: list[Objective] = []
    responsibilities: list[Responsibility] = []
    sprint_intents: list[SprintIntent] = []
    if team_ids:
        sprints = list(
            db.scalars(
                select(Sprint)
                .where(Sprint.team_id.in_(team_ids))
                .order_by(Sprint.created_at.desc(), Sprint.code.desc())
            )
        )
    sprint_ids = [sprint.id for sprint in sprints]
    if sprint_ids:
        objectives = list(
            db.scalars(
                select(Objective)
                .where(Objective.sprint_id.in_(sprint_ids))
                .order_by(Objective.position.asc())
            )
        )
        responsibilities = list(
            db.scalars(
                select(Responsibility)
                .where(Responsibility.sprint_id.in_(sprint_ids))
                .order_by(Responsibility.created_at.asc(), Responsibility.position.asc())
            )
        )
        sprint_intents = list(
            db.scalars(
                select(SprintIntent)
                .where(SprintIntent.sprint_id.in_(sprint_ids))
                .order_by(SprintIntent.created_at.asc())
            )
        )

    objectives_by_sprint: dict[uuid.UUID, list[Objective]] = {}
    for objective in objectives:
        objectives_by_sprint.setdefault(objective.sprint_id, []).append(objective)

    # --- planning ----------------------------------------------------------
    plans: list[WeeklyPlan] = []
    commitments: list[Commitment] = []
    reviews: list[WeeklyReview] = []
    if sprint_ids:
        plans = list(
            db.scalars(
                select(WeeklyPlan)
                .where(WeeklyPlan.sprint_id.in_(sprint_ids))
                .order_by(WeeklyPlan.created_at.asc())
            )
        )
        commitments = list(
            db.scalars(
                select(Commitment)
                .where(Commitment.sprint_id.in_(sprint_ids))
                .order_by(Commitment.created_at.asc())
            )
        )
        reviews = list(
            db.scalars(
                select(WeeklyReview)
                .where(WeeklyReview.sprint_id.in_(sprint_ids))
                .order_by(WeeklyReview.created_at.asc())
            )
        )

    # --- tasks -------------------------------------------------------------
    tasks: list[Task] = []
    if sprint_ids:
        tasks = list(
            db.scalars(select(Task).where(Task.sprint_id.in_(sprint_ids)).order_by(Task.created_at.asc()))
        )
    task_ids = [task.id for task in tasks]
    links: list[TaskLink] = []
    subtasks: list[Subtask] = []
    task_updates: list[TaskUpdate] = []
    if task_ids:
        links = list(
            db.scalars(
                select(TaskLink).where(TaskLink.task_id.in_(task_ids)).order_by(TaskLink.position.asc())
            )
        )
        subtasks = list(
            db.scalars(select(Subtask).where(Subtask.task_id.in_(task_ids)).order_by(Subtask.position.asc()))
        )
        task_updates = list(
            db.scalars(
                select(TaskUpdate).where(TaskUpdate.task_id.in_(task_ids)).order_by(TaskUpdate.at.desc())
            )
        )
    links_by_task: dict[uuid.UUID, list[TaskLink]] = {}
    for link in links:
        links_by_task.setdefault(link.task_id, []).append(link)
    subtasks_by_task: dict[uuid.UUID, list[Subtask]] = {}
    for subtask in subtasks:
        subtasks_by_task.setdefault(subtask.task_id, []).append(subtask)

    blockers: list[Blocker] = []
    approvals: list[Approval] = []
    approval_events: list[ApprovalEvent] = []
    retrospectives: list[Retrospective] = []
    if sprint_ids:
        blockers = list(
            db.scalars(
                select(Blocker).where(Blocker.sprint_id.in_(sprint_ids)).order_by(Blocker.reported_at.asc())
            )
        )
        approvals = list(
            db.scalars(
                select(Approval)
                .where(Approval.sprint_id.in_(sprint_ids))
                .order_by(Approval.submitted_at.desc())
            )
        )
        if approvals:
            approval_events = list(
                db.scalars(
                    select(ApprovalEvent)
                    .where(ApprovalEvent.approval_id.in_([item.id for item in approvals]))
                    .order_by(ApprovalEvent.position.asc())
                )
            )
        retrospectives = list(
            db.scalars(
                select(Retrospective)
                .where(Retrospective.sprint_id.in_(sprint_ids))
                .order_by(Retrospective.created_at.desc())
            )
        )
    events_by_approval: dict[uuid.UUID, list[ApprovalEvent]] = {}
    for event in approval_events:
        events_by_approval.setdefault(event.approval_id, []).append(event)

    # --- timeline ----------------------------------------------------------
    phases: list[TimelinePhase] = []
    timeline_emails: list[TimelineEmail] = []
    if team_ids:
        phases = list(
            db.scalars(
                select(TimelinePhase)
                .where(TimelinePhase.team_id.in_(team_ids))
                .order_by(TimelinePhase.created_at.asc())
            )
        )
        timeline_emails = list(
            db.scalars(
                select(TimelineEmail)
                .where(TimelineEmail.team_id.in_(team_ids))
                .order_by(TimelineEmail.sent_at.desc())
            )
        )

    # --- recognition, notifications, activity ----------------------------
    notifications = list(
        db.scalars(
            select(Notification)
            .where(Notification.user_id == actor.id)
            .order_by(Notification.created_at.asc())
        )
    )[-200:]
    user_achievements: list[UserAchievement] = []
    xp_transactions: list[XpTransaction] = []
    streaks: list[Streak] = []
    activity: list[ActivityEvent] = []
    if team_ids:
        user_achievements = list(
            db.scalars(
                select(UserAchievement)
                .where(UserAchievement.team_id.in_(team_ids))
                .order_by(UserAchievement.earned_at.asc())
            )
        )
        xp_transactions = list(
            db.scalars(
                select(XpTransaction)
                .where(XpTransaction.team_id.in_(team_ids))
                .order_by(XpTransaction.created_at.asc())
            )
        )
        streaks = list(db.scalars(select(Streak).where(Streak.team_id.in_(team_ids))).all())
        activity = list(
            db.scalars(
                select(ActivityEvent)
                .where(ActivityEvent.team_id.in_(team_ids))
                .order_by(ActivityEvent.at.desc())
                .limit(80)
            )
        )

    return {
        "now": iso(utcnow()),
        "currentUserId": str(actor.id),
        "teams": [team_out(team) for team in teams],
        "activeTeamId": str(active_team_id) if active_team_id is not None else None,
        "users": [user_out(user) for user in sorted(users_by_id.values(), key=lambda item: item.created_at)],
        "teamMembers": [team_member_out(member) for member in team_members],
        "projects": [project_out(project) for project in projects],
        "sprints": [sprint_out(sprint, objectives_by_sprint.get(sprint.id, [])) for sprint in sprints],
        "responsibilities": [responsibility_out(item) for item in responsibilities],
        "sprintIntents": [sprint_intent_out(item) for item in sprint_intents],
        "plans": [weekly_plan_out(plan) for plan in plans],
        "commitments": [commitment_out(item) for item in commitments],
        "tasks": [
            task_out(task, links_by_task.get(task.id, []), subtasks_by_task.get(task.id, []))
            for task in tasks
        ],
        "taskUpdates": [task_update_out(item) for item in task_updates],
        "blockers": [blocker_out(item) for item in blockers],
        "approvals": [approval_out(item, events_by_approval.get(item.id, [])) for item in approvals],
        "reviews": [weekly_review_out(item) for item in reviews],
        "notifications": [notification_out(item) for item in notifications],
        "achievements": ACHIEVEMENTS,
        "userAchievements": [user_achievement_out(item) for item in user_achievements],
        "teamAchievements": TEAM_ACHIEVEMENTS,
        "timelinePhases": [timeline_phase_out(item) for item in phases],
        "timelineEmails": [timeline_email_out(item) for item in timeline_emails],
        "xpTransactions": [xp_transaction_out(item) for item in xp_transactions],
        "streaks": [streak_out(item) for item in streaks],
        "retrospectives": [retrospective_out(item) for item in retrospectives],
        "activity": [activity_out(item) for item in activity],
        "settings": settings_out(settings_row),
        "levels": LEVELS,
    }
