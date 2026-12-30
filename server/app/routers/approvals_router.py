from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session as DbSession

from ..database import get_db
from ..dependencies import require_user
from ..models import User
from ..schemas.approvals import ApprovalCreate, ApprovalDecision
from ..services import approval_services

router = APIRouter(prefix="/api/approvals", tags=["approvals"])


@router.post("")
def create_approval(
    payload: ApprovalCreate,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return approval_services.create_approval(db, user, payload)


@router.post("/{approval_id}/decide")
def decide_approval(
    approval_id: str,
    payload: ApprovalDecision,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return approval_services.decide_approval(db, user, approval_id, payload)
