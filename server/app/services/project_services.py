"""Projects inside a team. Each project owns its own sprints and board."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session as DbSession

from ..models import Project, Sprint, User, utcnow
from ..schemas.sprints import ProjectCreate, ProjectPatch
from ..serializers import action_ok
from .access import require_permission, require_project_access, require_team_access
from .errors import ConflictError, InvalidError

PROJECT_CREATE_DENIED = "Only a lead developer can create a project."
PROJECT_EDIT_DENIED = "Only a lead developer can edit a project."
PROJECT_DELETE_DENIED = "Only a lead developer can remove a project."


def _name_taken(db: DbSession, team_id, name: str, exclude_id=None) -> bool:
    statement = select(Project.id).where(Project.team_id == team_id, func.lower(Project.name) == name.lower())
    if exclude_id is not None:
        statement = statement.where(Project.id != exclude_id)
    return db.scalar(statement.limit(1)) is not None


def create_project(db: DbSession, actor: User, team_id: str, payload: ProjectCreate) -> dict:
    require_permission(actor, "manage_sprints", PROJECT_CREATE_DENIED)
    team = require_team_access(db, actor, team_id)
    name = payload.name.strip()
    if len(name) < 2:
        raise InvalidError("Give the project a name.")
    if _name_taken(db, team.id, name):
        raise ConflictError("A project with that name already exists.")
    now = utcnow()
    project = Project(
        team_id=team.id,
        name=name,
        description=payload.description.strip(),
        created_at=now,
        updated_at=now,
    )
    db.add(project)
    db.commit()
    return action_ok(entity_id=str(project.id), message=f"Project \u201c{name}\u201d created.")


def update_project(db: DbSession, actor: User, project_id: str, payload: ProjectPatch) -> dict:
    require_permission(actor, "manage_sprints", PROJECT_EDIT_DENIED)
    project = require_project_access(db, actor, project_id)
    name = payload.name.strip()
    if len(name) < 2:
        raise InvalidError("Give the project a name.")
    if _name_taken(db, project.team_id, name, exclude_id=project.id):
        raise ConflictError("A project with that name already exists.")
    project.name = name
    project.description = payload.description.strip()
    project.updated_at = utcnow()
    db.commit()
    return action_ok(message="Project updated.")


def delete_project(db: DbSession, actor: User, project_id: str) -> dict:
    require_permission(actor, "manage_sprints", PROJECT_DELETE_DENIED)
    project = require_project_access(db, actor, project_id)
    project_count = (
        db.scalar(select(func.count()).select_from(Project).where(Project.team_id == project.team_id)) or 0
    )
    if project_count <= 1:
        raise ConflictError("A team needs at least one project.")
    name = project.name
    sprint_count = (
        db.scalar(select(func.count()).select_from(Sprint).where(Sprint.project_id == project.id)) or 0
    )
    # Sprints (and their tasks, plans, approvals, retrospectives) cascade with the project.
    db.delete(project)
    db.commit()
    if sprint_count:
        message = f"Project \u201c{name}\u201d and its {sprint_count} sprint(s) were removed."
    else:
        message = f"Project \u201c{name}\u201d removed."
    return action_ok(message=message)
