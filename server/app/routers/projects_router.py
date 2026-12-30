from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session as DbSession

from ..database import get_db
from ..dependencies import require_user
from ..models import User
from ..schemas.sprints import ProjectCreate, ProjectPatch
from ..services import project_services

router = APIRouter(prefix="/api", tags=["projects"])


@router.post("/teams/{team_id}/projects")
def create_project(
    team_id: str,
    payload: ProjectCreate,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return project_services.create_project(db, user, team_id, payload)


@router.patch("/projects/{project_id}")
def update_project(
    project_id: str,
    payload: ProjectPatch,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return project_services.update_project(db, user, project_id, payload)


@router.delete("/projects/{project_id}")
def delete_project(
    project_id: str,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return project_services.delete_project(db, user, project_id)
