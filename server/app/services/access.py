"""Team access and role checks shared by every router/service.

Roles live in the local system. Lead developers can see every team;
supervisors and developers only see teams they belong to. Missing and
not-accessible both look like 404 so ids cannot be probed.
"""

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from ..domain.permissions import can
from ..models import Project, Sprint, Team, TeamMember, User
from .errors import ForbiddenError, InvalidError, NotFoundError


def as_uuid(value: str | uuid.UUID, *, not_found: str = "Not found.") -> uuid.UUID:
    if isinstance(value, uuid.UUID):
        return value
    try:
        return uuid.UUID(str(value))
    except (ValueError, AttributeError, TypeError) as exc:
        raise NotFoundError(not_found) from exc


def require_permission(actor: User, permission: str, message: str) -> None:
    if not can(actor.role, permission):
        raise ForbiddenError(message)


def can_access_team(db: DbSession, actor: User, team_id: uuid.UUID) -> bool:
    if can(actor.role, "manage_people"):  # leads see every team
        return True
    return (
        db.scalar(select(TeamMember.id).where(TeamMember.team_id == team_id, TeamMember.user_id == actor.id))
        is not None
    )


def get_team_or_404(db: DbSession, team_id: str | uuid.UUID) -> Team:
    team = db.get(Team, as_uuid(team_id, not_found="That team no longer exists."))
    if team is None:
        raise NotFoundError("That team no longer exists.")
    return team


def require_team_access(db: DbSession, actor: User, team_id: str | uuid.UUID) -> Team:
    team = get_team_or_404(db, team_id)
    if not can_access_team(db, actor, team.id):
        raise NotFoundError("That team is not available.")
    return team


def require_sprint_access(
    db: DbSession,
    actor: User,
    sprint_id: str | uuid.UUID,
    *,
    not_found: str = "That sprint no longer exists.",
) -> Sprint:
    sprint = db.get(Sprint, as_uuid(sprint_id, not_found=not_found))
    if sprint is None:
        raise NotFoundError(not_found)
    if not can_access_team(db, actor, sprint.team_id):
        raise NotFoundError(not_found)
    return sprint


def require_project_access(db: DbSession, actor: User, project_id: str | uuid.UUID) -> Project:
    project = db.get(Project, as_uuid(project_id, not_found="That project no longer exists."))
    if project is None or not can_access_team(db, actor, project.team_id):
        raise NotFoundError("That project no longer exists.")
    return project


def require_member(db: DbSession, actor: User, team_id: uuid.UUID, user_id: uuid.UUID | None) -> None:
    """The referenced user must belong to the team."""
    if user_id is None:
        return
    exists = db.scalar(
        select(TeamMember.id).where(TeamMember.team_id == team_id, TeamMember.user_id == user_id)
    )
    if exists is None:
        raise InvalidError("Choose a member of this team.")


def team_member_rows(db: DbSession, team_id: uuid.UUID) -> list[TeamMember]:
    return list(db.scalars(select(TeamMember).where(TeamMember.team_id == team_id)))


def team_member_ids(db: DbSession, team_id: uuid.UUID) -> set[uuid.UUID]:
    return {row for row in db.scalars(select(TeamMember.user_id).where(TeamMember.team_id == team_id))}


def team_members_by_role(db: DbSession, team_id: uuid.UUID) -> list[tuple[User, TeamMember]]:
    rows = db.execute(
        select(User, TeamMember)
        .join(TeamMember, TeamMember.user_id == User.id)
        .where(TeamMember.team_id == team_id, User.deleted_at.is_(None))
        .order_by(User.created_at.asc())
    ).all()
    return [(row[0], row[1]) for row in rows]
