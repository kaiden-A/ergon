from pydantic import BaseModel

from ..models.enums import Role


class TeamCreate(BaseModel):
    name: str
    description: str = ""


class TeamPatch(BaseModel):
    name: str
    description: str = ""


class InviteCreate(BaseModel):
    name: str
    email: str
    title: str = ""
    role: Role = Role.developer


class RolePatch(BaseModel):
    role: Role
    teamId: str | None = None
