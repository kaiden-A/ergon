from datetime import date

from pydantic import BaseModel, Field

from ..models.enums import Priority, TaskStatus


class TaskCreate(BaseModel):
    title: str
    description: str = ""
    status: TaskStatus = TaskStatus.todo
    priority: Priority = Priority.medium
    assigneeId: str | None = None
    responsibilityId: str | None = None
    commitmentId: str | None = None
    objectiveId: str | None = None
    dueDate: date | None = None
    labels: list[str] = Field(default_factory=list)
    selfInitiated: bool = False
    sprintId: str | None = None
    teamId: str | None = None


class TaskPatch(BaseModel):
    title: str | None = None
    description: str | None = None
    priority: Priority | None = None
    assigneeId: str | None = None
    responsibilityId: str | None = None
    objectiveId: str | None = None
    dueDate: date | None = None
    labels: list[str] | None = None


class TaskMove(BaseModel):
    status: TaskStatus


class CommentCreate(BaseModel):
    message: str


class SubtaskCreate(BaseModel):
    title: str


class SubtaskPatch(BaseModel):
    done: bool | None = None


class LinkCreate(BaseModel):
    label: str = ""
    url: str


class BlockerCreate(BaseModel):
    taskId: str
    description: str
    reason: str
    requiredAssistance: str
    relevantPersonId: str | None = None
    relevantTeam: str = "Team"


class BlockerResolve(BaseModel):
    note: str = ""
