from datetime import date

from pydantic import BaseModel, Field


class ObjectiveCreate(BaseModel):
    title: str
    description: str = ""


class AssignmentCreate(BaseModel):
    userId: str
    title: str
    summary: str = ""
    expectations: str = ""


class SprintCreate(BaseModel):
    name: str
    description: str = ""
    startDate: date
    endDate: date
    objectives: list[ObjectiveCreate] = Field(default_factory=list)
    assignments: list[AssignmentCreate] = Field(default_factory=list)
    # Optional on the team route: when omitted the team's first project is used.
    projectId: str | None = None


class ProjectCreate(BaseModel):
    name: str
    description: str = ""


class ProjectPatch(BaseModel):
    name: str
    description: str = ""


class MilestoneInput(BaseModel):
    id: str | None = None
    title: str
    weekStart: date
    done: bool = False


class SprintIntentIn(BaseModel):
    summary: str = ""
    milestones: list[MilestoneInput] = Field(default_factory=list)


class RetroExperimentIn(BaseModel):
    title: str
    ownerId: str


class RetrospectiveCreate(BaseModel):
    summary: str = ""
    whatWorked: list[str] = Field(default_factory=list)
    whatDidnt: list[str] = Field(default_factory=list)
    experiments: list[RetroExperimentIn] = Field(default_factory=list)
