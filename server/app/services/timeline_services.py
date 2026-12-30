from sqlalchemy import delete, select
from sqlalchemy.orm import Session as DbSession

from ..config import get_settings
from ..domain.catalog import MONTH_ABBR
from ..models import Team, TeamMember, TimelineEmail, TimelinePhase, User, utcnow
from ..models.enums import ActivityKind, NotificationKind
from ..schemas.timeline import PhaseCreate, PhasePatch
from ..serializers import action_ok
from ..utils import local_today
from . import email_services
from .access import as_uuid, can_access_team, require_permission, require_team_access
from .activity_services import add_activity, add_notification
from .errors import InvalidError, NotFoundError
from .settings_services import get_or_create_settings

PHASE_NOT_FOUND = "That phase no longer exists."
TIMELINE_DENIED = "Only a lead developer or supervisor can shape the timeline."


def _short_date(value) -> str:
    return f"{value.day} {MONTH_ABBR[value.month - 1]}"


def _long_date(value) -> str:
    return f"{value.day} {MONTH_ABBR[value.month - 1]} {value.year}"


def date_label(start, end) -> str:
    return f"{_short_date(start)} \u2013 {_long_date(end)}"


def _team_timezone(db: DbSession) -> str:
    row = get_or_create_settings(db)
    return row.workspace.get("timezone", get_settings().app_timezone)


def _phase_for_actor(db: DbSession, actor: User, phase_id: str) -> TimelinePhase:
    phase = db.get(TimelinePhase, as_uuid(phase_id, not_found=PHASE_NOT_FOUND))
    if phase is None:
        raise NotFoundError(PHASE_NOT_FOUND)
    if not can_access_team(db, actor, phase.team_id):
        raise NotFoundError(PHASE_NOT_FOUND)
    return phase


def deliver_phase_email(db: DbSession, phase: TimelinePhase, team: Team, actor: User, at) -> int:
    """Records the phase email, notifies every teammate and sends real mail if configured."""
    member_ids = list(
        db.scalars(
            select(TeamMember.user_id)
            .where(TeamMember.team_id == team.id)
            .order_by(TeamMember.joined_at.asc(), TeamMember.id.asc())
        )
    )
    recipient_ids = list(dict.fromkeys(member_ids))
    label = date_label(phase.start_date, phase.end_date)
    subject = f"{phase.title} \u00b7 {team.name} timeline"
    body = (
        f"{phase.title} runs {label}. "
        f"{phase.description or 'Open the timeline to see where the team is now.'}"
    )
    db.add(
        TimelineEmail(
            team_id=team.id,
            phase_id=phase.id,
            phase_title=phase.title,
            subject=subject,
            body=body,
            sent_at=at,
            sent_by=actor.id,
            recipient_ids=[str(user_id) for user_id in recipient_ids],
        )
    )
    for user_id in recipient_ids:
        add_notification(
            db,
            user_id=user_id,
            kind=NotificationKind.system,
            title=f"Timeline update \u00b7 {phase.title}",
            body=f"{label}. {phase.description or 'Open the timeline to see where the team is now.'}",
            href="/timeline",
            at=at,
        )
    add_activity(
        db,
        team_id=team.id,
        actor_id=actor.id,
        kind=ActivityKind.people,
        text=f"shared the {phase.title} phase with the team",
        href="/timeline",
        at=at,
    )
    db.flush()

    # Real delivery is best-effort and commits its own email_log rows.
    for user_id in recipient_ids:
        recipient = db.get(User, user_id)
        if recipient is None or not recipient.email:
            continue
        email_services.send_phase_update(
            db,
            recipient=recipient,
            team=team,
            phase_title=phase.title,
            phase_description=phase.description,
            start_date=phase.start_date,
            end_date=phase.end_date,
            date_label=label,
            subject=subject,
            body=body,
        )
    return len(recipient_ids)


def _email_count_phrase(count: int) -> str:
    return f"{count} teammate" if count == 1 else f"{count} teammates"


def create_phase(db: DbSession, actor: User, team_id: str, payload: PhaseCreate) -> dict:
    require_permission(actor, "manage_timeline", TIMELINE_DENIED)
    team = require_team_access(db, actor, team_id)
    title = payload.title.strip()
    description = payload.description.strip()
    if len(title) < 3:
        raise InvalidError("Give this phase a descriptive title.")
    if payload.endDate < payload.startDate:
        raise InvalidError("Choose a valid start and end date.")

    now = utcnow()
    if payload.highlighted:
        for other in db.scalars(
            select(TimelinePhase).where(TimelinePhase.team_id == team.id, TimelinePhase.highlighted.is_(True))
        ):
            other.highlighted = False
    phase = TimelinePhase(
        team_id=team.id,
        title=title,
        description=description,
        start_date=payload.startDate,
        end_date=payload.endDate,
        highlighted=payload.highlighted,
        notify_on_start=payload.notifyOnStart,
        created_at=now,
        updated_at=now,
    )
    db.add(phase)
    db.flush()
    today = local_today(_team_timezone(db))
    emailed = 0
    if phase.notify_on_start and phase.start_date <= today <= phase.end_date:
        emailed = deliver_phase_email(db, phase, team, actor, now)
    db.commit()
    if emailed > 0:
        message = f"Phase \u201c{title}\u201d added. Phase email sent to {_email_count_phrase(emailed)}."
    else:
        message = f"Phase \u201c{title}\u201d added to the {team.name} timeline."
    return action_ok(entity_id=str(phase.id), message=message)


def update_phase(db: DbSession, actor: User, phase_id: str, payload: PhasePatch) -> dict:
    require_permission(actor, "manage_timeline", TIMELINE_DENIED)
    phase = _phase_for_actor(db, actor, phase_id)
    team = db.get(Team, phase.team_id)
    if team is None:
        raise NotFoundError(PHASE_NOT_FOUND)
    fields = payload.model_fields_set

    title = phase.title if payload.title is None else payload.title.strip()
    description = (
        phase.description
        if "description" not in fields or payload.description is None
        else payload.description.strip()
    )
    start_date = payload.startDate if payload.startDate is not None else phase.start_date
    end_date = payload.endDate if payload.endDate is not None else phase.end_date
    if len(title) < 3:
        raise InvalidError("Give this phase a descriptive title.")
    if end_date < start_date:
        raise InvalidError("Choose a valid start and end date.")

    now = utcnow()
    phase.title = title
    phase.description = description
    phase.start_date = start_date
    phase.end_date = end_date
    phase.updated_at = now
    if payload.highlighted is not None:
        if payload.highlighted:
            for other in db.scalars(
                select(TimelinePhase).where(
                    TimelinePhase.team_id == phase.team_id, TimelinePhase.id != phase.id
                )
            ):
                other.highlighted = False
        phase.highlighted = payload.highlighted
    if payload.notifyOnStart is not None:
        phase.notify_on_start = payload.notifyOnStart
    db.flush()

    today = local_today(_team_timezone(db))
    already_sent = (
        db.scalar(select(TimelineEmail.id).where(TimelineEmail.phase_id == phase.id).limit(1)) is not None
    )
    emailed = 0
    if phase.notify_on_start and phase.start_date <= today <= phase.end_date and not already_sent:
        emailed = deliver_phase_email(db, phase, team, actor, now)
    db.commit()
    if emailed > 0:
        message = f"Phase updated. Phase email sent to {_email_count_phrase(emailed)}."
    else:
        message = "Phase updated."
    return action_ok(message=message)


def delete_phase(db: DbSession, actor: User, phase_id: str) -> dict:
    require_permission(actor, "manage_timeline", TIMELINE_DENIED)
    phase = _phase_for_actor(db, actor, phase_id)
    title = phase.title
    db.execute(delete(TimelineEmail).where(TimelineEmail.phase_id == phase.id))
    db.delete(phase)
    db.commit()
    return action_ok(message=f"Phase \u201c{title}\u201d removed.")


def send_phase_email(db: DbSession, actor: User, phase_id: str) -> dict:
    require_permission(
        actor, "manage_timeline", "Only a lead developer or supervisor can email the team about a phase."
    )
    phase = _phase_for_actor(db, actor, phase_id)
    team = db.get(Team, phase.team_id)
    if team is None:
        raise NotFoundError(PHASE_NOT_FOUND)
    now = utcnow()
    count = deliver_phase_email(db, phase, team, actor, now)
    db.commit()
    if count > 0:
        message = f"Phase email sent to {_email_count_phrase(count)}."
    else:
        message = "No teammates to notify yet."
    return action_ok(message=message)
