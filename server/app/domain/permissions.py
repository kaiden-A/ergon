"""Server mirror of client/lib/permissions.ts.

Roles live in the local system: leads run the workspace and also build,
supervisors review and shape the timeline, developers own their execution.
The server is the authority; the client map is display only.
"""

from ..models.enums import Role

PERMISSIONS: dict[Role, frozenset[str]] = {
    Role.developer: frozenset(
        {
            "view_workspace",
            "view_planning",
            "edit_tasks",
            "create_approval_requests",
        }
    ),
    Role.supervisor: frozenset(
        {
            "view_approvals",
            "view_insights",
            "review_plans",
            "decide_approvals",
            "manage_timeline",
        }
    ),
    Role.lead: frozenset(
        {
            "view_workspace",
            "view_planning",
            "view_approvals",
            "view_insights",
            "edit_tasks",
            "review_plans",
            "decide_approvals",
            "create_approval_requests",
            "manage_sprints",
            "start_retrospective",
            "manage_settings",
            "manage_people",
            "manage_gamification",
            "manage_timeline",
        }
    ),
}

ROLE_LABELS: dict[Role, str] = {
    Role.developer: "Developer",
    Role.supervisor: "Supervisor",
    Role.lead: "Lead Developer",
}


def is_developer_role(role: Role | str) -> bool:
    """Lead developers are developers too: they plan, build and raise requests."""
    return role in {Role.developer, Role.lead, "developer", "lead"}


def can(role: Role | str, permission: str) -> bool:
    try:
        key = Role(role)
    except ValueError:
        return False
    return permission in PERMISSIONS[key]


def can_move_task(task_assignee_id: object, user_id: object, role: Role | str) -> bool:
    """Only the person doing the work moves it forward; a lead places unassigned work."""
    if not is_developer_role(role):
        return False
    if task_assignee_id:
        return task_assignee_id == user_id
    return role in {Role.lead, "lead"}
