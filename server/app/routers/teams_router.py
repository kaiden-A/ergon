from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session as DbSession

from ..database import get_db
from ..dependencies import require_user
from ..models import User
from ..schemas.teams import InviteCreate, RolePatch, TeamCreate
from ..services import team_services

router = APIRouter(prefix="/api", tags=["teams"])


@router.post("/teams")
def create_team(
    payload: TeamCreate,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return team_services.create_team(db, user, name=payload.name, description=payload.description)


@router.patch("/teams/{team_id}")
def update_team(
    team_id: str,
    payload: TeamCreate,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return team_services.update_team(db, user, team_id, name=payload.name, description=payload.description)


@router.post("/teams/{team_id}/members")
def invite_member(
    team_id: str,
    payload: InviteCreate,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return team_services.invite_member(db, user, team_id, payload)


@router.patch("/users/{user_id}/role")
def update_member_role(
    user_id: str,
    payload: RolePatch,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return team_services.update_member_role(db, user, user_id, role=payload.role, team_id=payload.teamId)
