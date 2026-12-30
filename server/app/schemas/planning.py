from datetime import date
from typing import Literal

from pydantic import BaseModel, Field

from ..models.enums import Priority, ReviewOutcome


class WeeklyFocusIn(BaseModel):
    sprintId: str
    weekStart: date
    weekEnd: date
    focus: str = ""


class CommitmentCreate(BaseModel):
    sprintId: str
    weekStart: date
    weekEnd: date
    title: str
    description: str = ""
    expectedOutcome: str
    priority: Priority = Priority.medium
    effortHours: float | None = None
    responsibilityId: str | None = None
    scheduledDate: date


class CommitmentPatch(BaseModel):
    title: str | None = None
    description: str | None = None
    expectedOutcome: str | None = None
    priority: Priority | None = None
    effortHours: float | None = None
    responsibilityId: str | None = None
    scheduledDate: date | None = None


class PlanReviewIn(BaseModel):
    decision: Literal["approved", "changes_requested"]
    comment: str = ""


class CommitmentReviewIn(BaseModel):
    commitmentId: str
    outcome: ReviewOutcome
    note: str = ""
    carryForward: bool = False


class WeeklyReviewIn(BaseModel):
    accomplished: str = ""
    prevented: str = ""
    improve: str = ""
    commitmentReviews: list[CommitmentReviewIn] = Field(default_factory=list)
    submit: bool = False
