import uuid
from datetime import UTC, datetime

from sqlalchemy import DateTime, Enum, String, UniqueConstraint, Uuid
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from ..database import Base
from .enums import AvatarTone, Role, enum_values


def utcnow() -> datetime:
    return datetime.now(UTC)


def default_notification_prefs() -> dict:
    return {"inApp": True, "emailDigest": False}


class User(Base):
    """A workspace member. Identity comes from Elysiaa SSO; the role lives here.

    Invited people exist as placeholders (zitadel_sub IS NULL) until their
    first sign-in adopts the row by email, so memberships survive.
    """

    __tablename__ = "users"
    __table_args__ = (UniqueConstraint("idp_issuer", "zitadel_sub", name="uq_users_idp_subject"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    idp_issuer: Mapped[str | None] = mapped_column(String(255))
    zitadel_sub: Mapped[str | None] = mapped_column(String(64), index=True)
    email: Mapped[str | None] = mapped_column(String(320), index=True)
    display_name: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    role: Mapped[Role] = mapped_column(
        Enum(Role, name="role", values_callable=enum_values),
        default=Role.developer,
        nullable=False,
    )
    title: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    avatar_tone: Mapped[AvatarTone] = mapped_column(
        Enum(AvatarTone, name="avatar_tone", values_callable=enum_values),
        default=AvatarTone.mint,
        nullable=False,
    )
    timezone: Mapped[str] = mapped_column(String(64), default="Asia/Kuala_Lumpur", nullable=False)
    notification_prefs: Mapped[dict] = mapped_column(
        JSONB, default=default_notification_prefs, nullable=False
    )

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    def touch(self) -> None:
        self.last_seen_at = utcnow()
