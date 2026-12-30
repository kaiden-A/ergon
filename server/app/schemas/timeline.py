from datetime import date

from pydantic import BaseModel


class PhaseCreate(BaseModel):
    title: str
    description: str = ""
    startDate: date
    endDate: date
    highlighted: bool = False
    notifyOnStart: bool = False


class PhasePatch(BaseModel):
    title: str | None = None
    description: str | None = None
    startDate: date | None = None
    endDate: date | None = None
    highlighted: bool | None = None
    notifyOnStart: bool | None = None
