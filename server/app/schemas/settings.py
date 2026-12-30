from pydantic import BaseModel


class WorkspaceSettingsPatch(BaseModel):
    defaultSprintDays: int | None = None
    planningOpensDay: str | None = None
    planDueDay: str | None = None
    timezone: str | None = None


class NotificationRulePatch(BaseModel):
    day: str | None = None
    time: str | None = None
    enabled: bool | None = None


class XpRulePatch(BaseModel):
    xp: float | None = None
    enabled: bool | None = None
