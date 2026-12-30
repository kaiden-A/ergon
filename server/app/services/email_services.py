"""Outbound email through Resend.

One choke point: send_email() takes already-rendered HTML and text. Templates
live in app/templates/emails/ and are rendered with Jinja2. Every attempt is
logged in email_log. With no API key configured, mail is rendered and logged
instead of sent, so dev and tests never leave the machine.
"""

import logging
from pathlib import Path
from typing import Any

import httpx
from jinja2 import Environment, FileSystemLoader, select_autoescape
from sqlalchemy.orm import Session as DbSession

from ..config import Settings, get_settings
from ..models import EmailLog, Team, User, utcnow
from ..utils import iso_date

logger = logging.getLogger(__name__)

TEMPLATES_DIR = Path(__file__).resolve().parent.parent / "templates"
RESEND_ENDPOINT = "https://api.resend.com/emails"

_env = Environment(
    loader=FileSystemLoader(TEMPLATES_DIR),
    autoescape=select_autoescape(["html", "xml"]),
    trim_blocks=True,
    lstrip_blocks=True,
)


def render(template: str, context: dict[str, Any]) -> str:
    return _env.get_template(template).render(**context)


def render_pair(name: str, context: dict[str, Any]) -> tuple[str, str]:
    """Returns (html, text) for templates/emails/<name>.html|.txt."""
    return (
        render(f"emails/{name}.html", context),
        render(f"emails/{name}.txt", context),
    )


def _deliver(*, to: str, subject: str, html: str, text: str) -> str | None:
    """The network seam; tests monkeypatch this."""
    settings = get_settings()
    payload: dict[str, Any] = {
        "from": settings.email_from,
        "to": [to],
        "subject": subject,
        "html": html,
        "text": text,
    }
    if settings.email_reply_to:
        payload["reply_to"] = settings.email_reply_to
    response = httpx.post(
        RESEND_ENDPOINT,
        json=payload,
        headers={"Authorization": f"Bearer {settings.resend_api_key}"},
        timeout=15.0,
    )
    response.raise_for_status()
    return str(response.json().get("id") or "")


def send_email(
    db: DbSession,
    *,
    user: User | None,
    user_id: Any,
    kind: str,
    to: str | None,
    subject: str,
    html: str,
    text: str,
) -> EmailLog:
    """Sends, logs, and never raises: email is always best-effort."""
    settings = get_settings()
    recipient = settings.email_override_to.strip() or (to or "").strip()
    log = EmailLog(
        user_id=user.id if user is not None else user_id,
        kind=kind,
        to_email=recipient or "unknown",
        subject=subject[:300],
        status="logged",
        created_at=utcnow(),
    )
    if not recipient:
        log.status = "skipped"
        log.error = "No email address."
    elif not settings.email_configured:
        log.status = "logged"
    else:
        try:
            provider_id = _deliver(to=recipient, subject=subject, html=html, text=text)
            log.status = "sent"
            log.provider_id = provider_id
        except httpx.HTTPError as exc:
            # Email is best-effort: never fail the user's request for it.
            log.status = "failed"
            log.error = str(exc)[:2000]
            logger.warning("email send failed (%s): %s", kind, exc)
    db.add(log)
    db.commit()
    return log


def send_phase_update(
    db: DbSession,
    *,
    recipient: User,
    team: Team,
    phase_title: str,
    phase_description: str,
    start_date: Any,
    end_date: Any,
    date_label: str,
    subject: str,
    body: str,
) -> EmailLog:
    context = {
        "recipient_name": recipient.display_name or "there",
        "team_name": team.name,
        "phase_title": phase_title,
        "phase_description": phase_description or "Open the timeline to see where the team is now.",
        "date_label": date_label,
        "start_date": iso_date(start_date),
        "end_date": iso_date(end_date),
        "subject": subject,
        "body": body,
        "timeline_url": f"{get_settings().public_base_url.rstrip('/')}/timeline",
    }
    html, text = render_pair("phase_update", context)
    return send_email(
        db,
        user=recipient,
        user_id=recipient.id,
        kind="phase_update",
        to=recipient.email,
        subject=subject,
        html=html,
        text=text,
    )


def send_invite(
    db: DbSession,
    *,
    recipient: User,
    team: Team,
    invited_by: User,
    role_label: str,
    already_member: bool,
) -> EmailLog:
    settings: Settings = get_settings()
    login_url = f"{settings.public_base_url.rstrip('/')}/login"
    subject = (
        f"{invited_by.display_name} added you to {team.name} on ERGON"
        if already_member
        else f"You're invited to {team.name} on ERGON"
    )
    context = {
        "recipient_name": recipient.display_name or "there",
        "team_name": team.name,
        "team_description": team.description or "",
        "invited_by": invited_by.display_name,
        "role_label": role_label,
        "login_url": login_url,
        "already_member": already_member,
        "subject": subject,
    }
    html, text = render_pair("invite", context)
    return send_email(
        db,
        user=recipient,
        user_id=recipient.id,
        kind="invite",
        to=recipient.email,
        subject=subject,
        html=html,
        text=text,
    )
