from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session as DbSession

from ..database import get_db
from ..dependencies import require_user
from ..models import User
from ..schemas.sprints import RetrospectiveCreate, SprintCreate, SprintIntentIn
from ..services import sprint_services

router = APIRouter(prefix="/api", tags=["sprints"])


@router.post("/teams/{team_id}/sprints")
def create_sprint(
    team_id: str,
    payload: SprintCreate,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    """Creates a sprint in payload.projectId, or in the team's first project."""
    return sprint_services.create_sprint(db, user, team_id, payload)


@router.post("/projects/{project_id}/sprints")
def create_sprint_in_project(
    project_id: str,
    payload: SprintCreate,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return sprint_services.create_sprint_in_project(db, user, project_id, payload)


@router.put("/sprints/{sprint_id}/intent")
def save_sprint_intent(
    sprint_id: str,
    payload: SprintIntentIn,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return sprint_services.save_sprint_intent(db, user, sprint_id, payload)


@router.post("/sprints/{sprint_id}/retrospectives")
def start_retrospective(
    sprint_id: str,
    payload: RetrospectiveCreate,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return sprint_services.start_retrospective(db, user, sprint_id, payload)
