import math
from datetime import UTC, date, datetime
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


def local_path(value: str | None, *, default: str = "/") -> str:
    """Same-site redirect targets only: "/..." but never "//host"."""
    if not value or not value.startswith("/") or value.startswith("//"):
        return default
    return value


def iso(value: datetime | None) -> str | None:
    """UTC ISO-8601 timestamp for the wire, e.g. 2026-12-29T09:41:02.000Z."""
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)
    return value.astimezone(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def iso_date(value: date | None) -> str | None:
    return value.isoformat() if value is not None else None


def local_today(timezone: str) -> date:
    """Today's date in the workspace timezone (falls back to the app timezone)."""
    try:
        zone = ZoneInfo(timezone)
    except (ZoneInfoNotFoundError, ValueError):
        zone = ZoneInfo("UTC")
    return datetime.now(UTC).astimezone(zone).date()


def valid_timezone(timezone: str) -> bool:
    try:
        ZoneInfo(timezone)
    except (ZoneInfoNotFoundError, ValueError):
        return False
    return True


def round_half_up(value: float) -> int:
    """JS Math.round semantics (half up), unlike Python's banker's rounding."""
    return int(math.floor(value + 0.5))


def safe_url(value: str) -> str:
    trimmed = value.strip()
    lowered = trimmed.lower()
    if lowered.startswith("http://") or lowered.startswith("https://"):
        return trimmed
    return f"https://{trimmed}"
