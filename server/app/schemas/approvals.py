from typing import Literal

from pydantic import BaseModel

from ..models.enums import ApprovalKind


class ApprovalCreate(BaseModel):
    kind: ApprovalKind
    title: str
    description: str
    reason: str
    impact: str
    effort: str
    sprintId: str
    relatedTaskId: str | None = None


class ApprovalDecision(BaseModel):
    decision: Literal["approved", "rejected", "changes_requested"]
    comment: str = ""
