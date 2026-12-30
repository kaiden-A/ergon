from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session as DbSession

from ..database import get_db
from ..dependencies import require_user
from ..models import User
from ..schemas.timeline import PhaseCreate, PhasePatch
from ..services import timeline_services

router = APIRouter(prefix="/api", tags=["timeline"])


@router.post("/teams/{team_id}/timeline-phases")
def create_timeline_phase(
    team_id: str,
    payload: PhaseCreate,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return timeline_services.create_phase(db, user, team_id, payload)


@router.patch("/timeline-phases/{phase_id}")
def update_timeline_phase(
    phase_id: str,
    payload: PhasePatch,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return timeline_services.update_phase(db, user, phase_id, payload)


@router.delete("/timeline-phases/{phase_id}")
def delete_timeline_phase(
    phase_id: str,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return timeline_services.delete_phase(db, user, phase_id)


@router.post("/timeline-phases/{phase_id}/email")
def send_timeline_phase_email(
    phase_id: str,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return timeline_services.send_phase_email(db, user, phase_id)
