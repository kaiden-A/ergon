import re
import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session as DbSession

from ..config import get_settings
from ..domain.catalog import AVATAR_CYCLE, DEFAULT_PROJECT_NAME
from ..domain.permissions import ROLE_LABELS
from ..models import Project, Team, TeamMember, User, WorkspaceSettings, utcnow
from ..models.enums import ActivityKind, AvatarTone, NotificationKind, Role, TeamRole
from ..schemas.teams import InviteCreate
from ..serializers import action_ok
from ..utils import local_today
from . import email_services
from .access import as_uuid, require_permission, require_team_access
from .activity_services import add_activity, add_notification
from .errors import ConflictError, ForbiddenError, InvalidError, NotFoundError
from .gamification_services import get_or_create_streak
from .settings_services import get_or_create_settings

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def _workspace_timezone(settings_row: WorkspaceSettings) -> str:
    return settings_row.workspace.get("timezone", get_settings().app_timezone)


def _team_name_taken(db: DbSession, name: str, *, exclude_id: uuid.UUID | None = None) -> bool:
    statement = select(Team.id).where(func.lower(Team.name) == name.lower())
    if exclude_id is not None:
        statement = statement.where(Team.id != exclude_id)
    return db.scalar(statement.limit(1)) is not None


def create_team(db: DbSession, actor: User, *, name: str, description: str) -> dict:
    require_permission(actor, "manage_people", "Only a lead developer can create a team.")
    clean_name = name.strip()
    if len(clean_name) < 2:
        raise InvalidError("Give your team a name.")
    if _team_name_taken(db, clean_name):
        raise ConflictError("A team with that name already exists.")
    settings_row = get_or_create_settings(db)
    now = utcnow()
    today = local_today(_workspace_timezone(settings_row))
    team = Team(name=clean_name, description=description.strip(), created_at=now, updated_at=now)
    db.add(team)
    db.flush()
    # Every team starts with one project so it has a board immediately.
    db.add(
        Project(
            team_id=team.id,
            name=DEFAULT_PROJECT_NAME,
            description="",
            created_at=now,
            updated_at=now,
        )
    )
    db.add(TeamMember(team_id=team.id, user_id=actor.id, team_role=TeamRole.lead, joined_at=today))
    get_or_create_streak(db, team.id, actor.id)
    add_activity(
        db,
        team_id=team.id,
        actor_id=actor.id,
        kind=ActivityKind.people,
        text=f"created the team {clean_name}",
        href="/workspace",
        at=now,
    )
    db.commit()
    return action_ok(
        entity_id=str(team.id),
        message=f"Team \u201c{clean_name}\u201d created. Invite a supervisor and developers next.",
    )


def update_team(db: DbSession, actor: User, team_id: str, *, name: str, description: str) -> dict:
    require_permission(actor, "manage_people", "Only a lead developer can edit the team profile.")
    team = require_team_access(db, actor, team_id)
    clean_name = name.strip()
    if not clean_name:
        raise InvalidError("The team needs a name.")
    if _team_name_taken(db, clean_name, exclude_id=team.id):
        raise ConflictError("A team with that name already exists.")
    team.name = clean_name
    team.description = description.strip()
    db.commit()
    return action_ok(message="Team profile saved.")


def update_member_role(db: DbSession, actor: User, user_id: str, *, role: Role, team_id: str | None) -> dict:
    require_permission(actor, "manage_people", "Only a lead developer can change roles.")
    target = db.get(User, as_uuid(user_id, not_found="That member no longer exists."))
    if target is None or target.deleted_at is not None:
        raise NotFoundError("That member no longer exists.")
    if target.role == role:
        return action_ok()
    if target.id == actor.id:
        raise ForbiddenError("You cannot change your own role. Ask another lead developer to do it.")
    if target.role == Role.lead and role != Role.lead:
        leads = list(db.scalars(select(User.id).where(User.role == Role.lead, User.deleted_at.is_(None))))
        if len(leads) <= 1:
            raise ConflictError("The workspace needs at least one lead developer.")

    chain: list[TeamMember] = []
    if team_id is not None:
        team = require_team_access(db, actor, team_id)
        membership = db.scalar(
            select(TeamMember).where(TeamMember.user_id == target.id, TeamMember.team_id == team.id)
        )
        if membership is not None:
            chain = [membership]
    else:
        chain = list(
            db.scalars(
                select(TeamMember).where(TeamMember.user_id == target.id).order_by(TeamMember.joined_at)
            )
        )
        if len(chain) != 1:
            chain = []

    now = utcnow()
    target.role = role
    for membership in chain:
        membership.team_role = TeamRole.lead if role == Role.lead else TeamRole.member
    activity_team_id = chain[0].team_id if chain else None
    add_activity(
        db,
        team_id=activity_team_id,
        actor_id=actor.id,
        kind=ActivityKind.people,
        text=f"changed {target.display_name}'s role to {ROLE_LABELS[role]}",
        href="/settings?tab=team",
        at=now,
    )
    add_notification(
        db,
        user_id=target.id,
        kind=NotificationKind.system,
        title=f"Your ERGON role is now {ROLE_LABELS[role]}",
        body=(
            f"{actor.display_name} updated your access. Your navigation and permissions update automatically."
        ),
        href="/",
        at=now,
    )
    db.commit()
    return action_ok(message=f"{target.display_name} is now a {ROLE_LABELS[role]}.")


def invite_member(db: DbSession, actor: User, team_id: str, payload: InviteCreate) -> dict:
    require_permission(actor, "manage_people", "Only a lead developer can invite members.")
    team = require_team_access(db, actor, team_id)
    name = payload.name.strip()
    email = payload.email.strip().lower()
    if len(name) < 2:
        raise InvalidError("Add the member's full name.")
    if not EMAIL_RE.match(email):
        raise InvalidError("Enter a valid email address.")

    settings_row = get_or_create_settings(db)
    existing_user = db.scalar(
        select(User)
        .where(func.lower(User.email) == email, User.deleted_at.is_(None))
        .order_by(User.created_at)
    )
    if existing_user is not None:
        already = db.scalar(
            select(TeamMember.id).where(TeamMember.team_id == team.id, TeamMember.user_id == existing_user.id)
        )
        if already is not None:
            raise ConflictError("That person is already on this team.")

    now = utcnow()
    today = local_today(_workspace_timezone(settings_row))
    if existing_user is not None:
        user = existing_user
        assigned_role = user.role
        user_name = user.display_name
        already_member = True
    else:
        assigned_role = payload.role
        user_name = name
        user_count = len(list(db.scalars(select(User.id))))
        user = User(
            display_name=name,
            email=email,
            role=payload.role,
            title=payload.title.strip() or ROLE_LABELS[payload.role],
            avatar_tone=AvatarTone(AVATAR_CYCLE[user_count % len(AVATAR_CYCLE)]),
            timezone=_workspace_timezone(settings_row),
            notification_prefs={"inApp": True, "emailDigest": False},
            created_at=now,
            updated_at=now,
            last_seen_at=now,
        )
        db.add(user)
        db.flush()
        already_member = False

    db.add(
        TeamMember(
            team_id=team.id,
            user_id=user.id,
            team_role=TeamRole.lead if assigned_role == Role.lead else TeamRole.member,
            joined_at=today,
        )
    )
    get_or_create_streak(db, team.id, user.id)
    activity_text = (
        f"added {user_name} to {team.name}"
        if already_member
        else f"invited {name} to {team.name} as {ROLE_LABELS[payload.role]}"
    )
    add_activity(
        db,
        team_id=team.id,
        actor_id=actor.id,
        kind=ActivityKind.people,
        text=activity_text,
        href="/workspace",
        at=now,
    )
    add_notification(
        db,
        user_id=user.id,
        kind=NotificationKind.system,
        title=f"Added to {team.name}" if already_member else "Welcome to ERGON",
        body=f"{actor.display_name} added you to {team.name} as a {ROLE_LABELS[assigned_role]}.",
        href="/workspace",
        at=now,
    )
    db.commit()

    email_services.send_invite(
        db,
        recipient=user,
        team=team,
        invited_by=actor,
        role_label=ROLE_LABELS[assigned_role],
        already_member=already_member,
    )
    message = (
        f"{user_name} added to {team.name} with their existing {ROLE_LABELS[assigned_role]} role."
        if already_member
        else f"{name} added as {ROLE_LABELS[assigned_role]}."
    )
    return action_ok(entity_id=str(user.id), message=message)
