from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session as DbSession

from ..config import Settings
from ..domain.catalog import AVATAR_CYCLE
from ..domain.permissions import ROLE_LABELS
from ..models import Session as SessionRow
from ..models import User, WorkspaceSettings
from ..models.enums import AvatarTone, Role
from . import security
from .settings_services import get_or_create_settings

LAST_SEEN_THROTTLE = timedelta(minutes=5)


def _now() -> datetime:
    return datetime.now(UTC)


def create_session(
    db: DbSession,
    user: User,
    *,
    settings: Settings,
    user_agent: str | None = None,
    ip: str | None = None,
) -> str:
    """Creates a server-side session and returns the raw cookie token."""
    token = security.new_session_token()
    expires = _now() + timedelta(days=settings.session_ttl_days)
    db.add(
        SessionRow(
            token_hash=security.hash_token(token),
            user_id=user.id,
            expires_at=expires,
            user_agent=(user_agent or "")[:400] or None,
            ip=(ip or "")[:64] or None,
        )
    )
    db.commit()
    return token


def session_user(db: DbSession, token: str | None, *, settings: Settings) -> User | None:
    if not token:
        return None
    now = _now()
    row = db.get(SessionRow, security.hash_token(token))
    if row is None or row.revoked_at is not None or row.expires_at <= now:
        return None

    user = db.get(User, row.user_id)
    if user is None or user.deleted_at is not None:
        return None

    # Rolling refresh: sessions stay alive while they are being used.
    dirty = False
    ttl = timedelta(days=settings.session_ttl_days)
    if row.expires_at - now < ttl / 2:
        row.expires_at = now + ttl
        dirty = True
    if user.last_seen_at < now - LAST_SEEN_THROTTLE:
        user.touch()
        dirty = True
    if dirty:
        db.commit()

    return user


def revoke_session(db: DbSession, token: str | None) -> None:
    if not token:
        return
    row = db.get(SessionRow, security.hash_token(token))
    if row is not None and row.revoked_at is None:
        row.revoked_at = _now()
        db.commit()


def find_member(db: DbSession, *, issuer: str, subject: str) -> User | None:
    return db.scalar(select(User).where(User.idp_issuer == issuer, User.zitadel_sub == subject))


def profile_from_claims(claims: dict, userinfo: dict | None = None) -> tuple[str | None, str | None]:
    """Derives (display name, email) from the ID token claims, enriched by userinfo.

    Zitadel may put only `sub` in the ID token; the profile and email claims then
    live at the userinfo endpoint. ID token values win when both have a claim.
    Userinfo is ignored when it names a different subject.
    """
    info = dict(userinfo or {})
    if info and claims.get("sub") and info.get("sub") and str(info["sub"]) != str(claims["sub"]):
        info = {}

    def first(*keys: str) -> str | None:
        for source in (claims, info):
            for key in keys:
                value = source.get(key)
                if isinstance(value, str) and value.strip():
                    return value.strip()
        return None

    email = first("email")
    name = first("name")
    if not name:
        parts = [first("given_name"), first("family_name")]
        joined = " ".join(part for part in parts if part)
        name = joined or None
    if not name:
        preferred = first("preferred_username")
        if preferred and "@" not in preferred:
            name = preferred
    if not name and email:
        name = email.split("@", 1)[0]
    return name, email


def find_or_create_member(
    db: DbSession,
    *,
    issuer: str,
    subject: str,
    email: str | None,
    name: str | None,
    settings: Settings,
) -> User:
    """Just-in-time provisioning: the local row is a projection of the IdP user.

    Invited people already have a placeholder row (zitadel_sub IS NULL). The
    first sign-in adopts that row by email so memberships and the invited role
    survive. The very first person to sign in to an empty workspace becomes the
    bootstrap lead developer; everyone else starts as a developer.
    """
    user = find_member(db, issuer=issuer, subject=subject)
    if user is not None:
        changed = False
        if email and user.email != email.strip().lower():
            user.email = email.strip().lower()
            changed = True
        if name and user.display_name != name.strip():
            user.display_name = name.strip()
            changed = True
        if changed:
            db.commit()
        return user

    clean_email = email.strip().lower() if email else None
    if clean_email:
        placeholder = db.scalar(
            select(User)
            .where(
                func.lower(User.email) == clean_email,
                User.zitadel_sub.is_(None),
                User.deleted_at.is_(None),
            )
            .order_by(User.created_at)
            .limit(1)
        )
        if placeholder is not None:
            placeholder.idp_issuer = issuer
            placeholder.zitadel_sub = subject
            placeholder.email = clean_email
            if name and name.strip():
                placeholder.display_name = name.strip()
            db.commit()
            return placeholder

    workspace = get_or_create_settings(db)
    active_lead = db.scalar(select(User.id).where(User.role == Role.lead, User.deleted_at.is_(None)).limit(1))
    role = Role.lead if active_lead is None else Role.developer
    user_count = db.scalar(select(func.count()).select_from(User)) or 0
    user = User(
        idp_issuer=issuer,
        zitadel_sub=subject,
        email=clean_email,
        display_name=(name or email or "User").strip(),
        role=role,
        title=ROLE_LABELS[role],
        avatar_tone=AvatarTone(AVATAR_CYCLE[user_count % len(AVATAR_CYCLE)]),
        timezone=workspace.workspace.get("timezone", settings.app_timezone),
    )
    db.add(user)
    db.commit()
    return user


def update_profile(db: DbSession, user: User, *, name: str | None, title: str | None) -> User:
    if name is not None and name.strip():
        user.display_name = name.strip()
    if title is not None and title.strip():
        user.title = title.strip()
    db.commit()
    return user


def update_notification_prefs(
    db: DbSession, user: User, *, in_app: bool | None, email_digest: bool | None
) -> User:
    prefs = dict(user.notification_prefs or {})
    prefs.setdefault("inApp", True)
    prefs.setdefault("emailDigest", False)
    if in_app is not None:
        prefs["inApp"] = in_app
    if email_digest is not None:
        prefs["emailDigest"] = email_digest
    user.notification_prefs = prefs
    db.commit()
    return user


def settings_row_for(db: DbSession) -> WorkspaceSettings:
    return get_or_create_settings(db)
