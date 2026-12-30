from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session as DbSession

from ..database import get_db
from ..dependencies import require_user
from ..models import User
from ..schemas.planning import (
    CommitmentCreate,
    CommitmentPatch,
    PlanReviewIn,
    WeeklyFocusIn,
    WeeklyReviewIn,
)
from ..services import planning_services

router = APIRouter(prefix="/api/planning", tags=["planning"])


@router.put("/focus")
def update_weekly_focus(
    payload: WeeklyFocusIn,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return planning_services.update_weekly_focus(db, user, payload)


@router.post("/commitments")
def add_commitment(
    payload: CommitmentCreate,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return planning_services.add_commitment(db, user, payload)


@router.patch("/commitments/{commitment_id}")
def update_commitment(
    commitment_id: str,
    payload: CommitmentPatch,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return planning_services.update_commitment(db, user, commitment_id, payload)


@router.delete("/commitments/{commitment_id}")
def delete_commitment(
    commitment_id: str,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return planning_services.delete_commitment(db, user, commitment_id)


@router.post("/plans/{plan_id}/submit")
def submit_weekly_plan(
    plan_id: str,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return planning_services.submit_weekly_plan(db, user, plan_id)


@router.post("/plans/{plan_id}/review")
def review_weekly_plan(
    plan_id: str,
    payload: PlanReviewIn,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return planning_services.review_weekly_plan(db, user, plan_id, payload)


@router.put("/plans/{plan_id}/reflection")
def save_weekly_review(
    plan_id: str,
    payload: WeeklyReviewIn,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return planning_services.save_weekly_review(db, user, plan_id, payload)
