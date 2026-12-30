"""Workspace defaults: configuration, not demo content.

The workspace starts empty: no teams, sprints, tasks or history. These
definitions (badges, team achievements, reminder schedules, XP rules and
level thresholds) are the fixed rules ERGON starts with. They mirror
client/lib/initial-data.ts and are seeded into workspace_settings on first use.
"""

from typing import Any

from ..models.enums import GoalTone, TaskStatus

# Every team starts with one project so it has a board immediately. Leads can
# add more projects; each project owns its own sprints and board.
DEFAULT_PROJECT_NAME = "General"

AVATAR_CYCLE = ["sky", "violet", "rose", "amber", "mint", "coral"]
GOAL_CYCLE = [GoalTone.mint, GoalTone.sky, GoalTone.violet, GoalTone.amber, GoalTone.coral]
WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
WEEKDAY_INDEX = {name: index for index, name in enumerate(WEEKDAYS)}

TASK_STATUS_WEIGHTS: dict[TaskStatus, int] = {
    TaskStatus.backlog: 0,
    TaskStatus.todo: 10,
    TaskStatus.in_progress: 50,
    TaskStatus.in_review: 80,
    TaskStatus.done: 100,
}

TASK_STATUS_LABELS: dict[TaskStatus, str] = {
    TaskStatus.backlog: "Backlog",
    TaskStatus.todo: "Todo",
    TaskStatus.in_progress: "In Progress",
    TaskStatus.in_review: "In Review",
    TaskStatus.done: "Done",
}

APPROVAL_KIND_LABELS = {
    "scope_change": "Scope change",
    "new_feature": "New feature",
    "architecture": "Architecture",
    "cost": "Infrastructure cost",
    "production": "Production-critical",
}

ACHIEVEMENTS: list[dict[str, str]] = [
    {
        "id": "ach_first_commit",
        "key": "first_commit",
        "title": "First Commit",
        "description": "Complete your first meaningful task on the board.",
        "hint": "Move a task to Done.",
        "tone": "amber",
        "icon": "git-commit",
    },
    {
        "id": "ach_consistent",
        "key": "consistent_developer",
        "title": "Consistent Developer",
        "description": "Submit a weekly plan three weeks in a row.",
        "hint": "Three consecutive weekly plans.",
        "tone": "mint",
        "icon": "calendar-check",
    },
    {
        "id": "ach_sprint_finisher",
        "key": "sprint_finisher",
        "title": "Sprint Finisher",
        "description": "Play your part in completing a full sprint.",
        "hint": "Be part of a completed sprint.",
        "tone": "violet",
        "icon": "flag",
    },
    {
        "id": "ach_problem_solver",
        "key": "problem_solver",
        "title": "Problem Solver",
        "description": "Resolve a reported blocker for a teammate.",
        "hint": "Resolve an open blocker.",
        "tone": "sky",
        "icon": "wrench",
    },
    {
        "id": "ach_self_starter",
        "key": "self_starter",
        "title": "Self Starter",
        "description": "Ship an improvement you identified yourself.",
        "hint": "Complete a self-initiated task.",
        "tone": "coral",
        "icon": "lightbulb",
    },
    {
        "id": "ach_team_player",
        "key": "team_player",
        "title": "Team Player",
        "description": "Contribute to a shared sprint objective.",
        "hint": "Help ship a sprint objective.",
        "tone": "mint",
        "icon": "users",
    },
]

TEAM_ACHIEVEMENTS: list[dict[str, Any]] = [
    {
        "id": "team_objective",
        "title": "First light",
        "description": "Ship one shared sprint objective as a team.",
        "metric": "objective_shipped",
        "target": 1,
        "tone": "mint",
    },
    {
        "id": "team_all_planned",
        "title": "Everyone has a plan",
        "description": "Every developer submits a plan for the current week.",
        "metric": "all_planned",
        "target": 4,
        "tone": "violet",
    },
    {
        "id": "team_zero_unreviewed",
        "title": "Nothing left waiting",
        "description": "Clear every submitted plan from the review queue.",
        "metric": "no_pending_reviews",
        "target": 1,
        "tone": "sky",
    },
    {
        "id": "team_no_blockers",
        "title": "Clear the runway",
        "description": "Resolve every blocker reported in this sprint.",
        "metric": "no_open_blockers",
        "target": 2,
        "tone": "amber",
    },
    {
        "id": "team_docs",
        "title": "Docs that outlive us",
        "description": "Finish three documentation tasks in this sprint.",
        "metric": "docs_done",
        "target": 3,
        "tone": "mint",
    },
]

DEFAULT_XP_RULES: list[dict[str, Any]] = [
    {
        "id": "task_completed",
        "label": "Deliver a meaningful task",
        "description": "Awarded once when a task first reaches Done.",
        "xp": 30,
        "enabled": True,
    },
    {
        "id": "weekly_plan_on_time",
        "label": "Submit a weekly plan on time",
        "description": "Awarded once per plan, on first submission by the due day.",
        "xp": 40,
        "enabled": True,
    },
    {
        "id": "weekly_review",
        "label": "Complete a weekly reflection",
        "description": "Awarded once when a weekly review is submitted.",
        "xp": 25,
        "enabled": True,
    },
    {
        "id": "blocker_resolved",
        "label": "Resolve a team blocker",
        "description": "Awarded to the person who resolves an open blocker.",
        "xp": 35,
        "enabled": True,
    },
    {
        "id": "self_initiated",
        "label": "Ship a self-started improvement",
        "description": "Extra recognition for completing work you identified yourself.",
        "xp": 45,
        "enabled": True,
    },
    {
        "id": "objective_shipped",
        "label": "Contribute to a shipped objective",
        "description": "Awarded once to each contributor when an objective is fully delivered.",
        "xp": 100,
        "enabled": True,
    },
    {
        "id": "sprint_finished",
        "label": "Finish a sprint",
        "description": "Awarded when a sprint is completed with the team.",
        "xp": 80,
        "enabled": True,
    },
]

DEFAULT_NOTIFICATION_RULES: list[dict[str, Any]] = [
    {
        "id": "plan_window",
        "label": "Weekly planning window opens",
        "description": "Give developers a nudge to shape the week ahead.",
        "day": "Sunday",
        "time": "18:00",
        "audience": "Developers",
        "enabled": True,
    },
    {
        "id": "plan_due",
        "label": "Weekly commitments due",
        "description": "A same-day reminder before the Monday review window.",
        "day": "Monday",
        "time": "08:00",
        "audience": "Developers",
        "enabled": True,
    },
    {
        "id": "progress_nudge",
        "label": "Mid-week progress nudge",
        "description": "A light check-in on commitments, not a status interrogation.",
        "day": "Friday",
        "time": "14:00",
        "audience": "Developers",
        "enabled": True,
    },
    {
        "id": "review_reminder",
        "label": "Weekly reflection reminder",
        "description": "Remind developers to close the loop on the week that ended.",
        "day": "Sunday",
        "time": "18:00",
        "audience": "Developers",
        "enabled": True,
    },
    {
        "id": "sprint_end",
        "label": "Sprint completion reminder",
        "description": "Heads-up that the sprint is ending and the retrospective is near.",
        "day": "Final two days of sprint",
        "time": "09:00",
        "audience": "Sprint participants",
        "enabled": True,
    },
]

DEFAULT_WORKSPACE_SETTINGS: dict[str, Any] = {
    "defaultSprintDays": 14,
    "planningOpensDay": "Sunday",
    "planDueDay": "Monday",
    "timezone": "Asia/Kuala_Lumpur",
}

# Fixed level thresholds (XP per team). Shown on Achievements.
LEVELS: list[dict[str, Any]] = [
    {"name": "Newcomer", "min": 0},
    {"name": "Contributor", "min": 120},
    {"name": "Builder", "min": 300},
    {"name": "Owner", "min": 550},
    {"name": "Momentum Maker", "min": 850},
    {"name": "Systems Thinker", "min": 1200},
    {"name": "Sprint Architect", "min": 1650},
    {"name": "ERGON Fellow", "min": 2150},
]

MONTH_ABBR = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
]
