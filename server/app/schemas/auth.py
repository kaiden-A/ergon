from pydantic import BaseModel


class ProfilePatch(BaseModel):
    name: str | None = None
    title: str | None = None


class NotificationPrefsPatch(BaseModel):
    inApp: bool | None = None
    emailDigest: bool | None = None


class LogoutResponse(BaseModel):
    logoutUrl: str | None = None
