"""Calendar helpers that mirror client/lib/domain.ts (sprint weeks, due dates)."""

from dataclasses import dataclass
from datetime import date, timedelta

from .catalog import WEEKDAY_INDEX


@dataclass(frozen=True)
class SprintWeek:
    week_start: date
    week_end: date
    label: str


def sprint_weeks(sprint_start: date, sprint_end: date) -> list[SprintWeek]:
    """Seven-day blocks from the sprint start, the last one clamped to the end."""
    weeks: list[SprintWeek] = []
    cursor = sprint_start
    index = 0
    while cursor <= sprint_end:
        raw_end = cursor + timedelta(days=6)
        week_end = raw_end if raw_end <= sprint_end else sprint_end
        weeks.append(SprintWeek(week_start=cursor, week_end=week_end, label=f"Week {index + 1}"))
        cursor = cursor + timedelta(days=7)
        index += 1
    return weeks


def week_for(sprint_start: date, sprint_end: date, week_start: date) -> SprintWeek | None:
    for week in sprint_weeks(sprint_start, sprint_end):
        if week.week_start == week_start:
            return week
    return None


def due_date_for_plan(week_start: date, due_day: str) -> date:
    offset = WEEKDAY_INDEX.get(due_day, 0)
    return week_start + timedelta(days=offset)


def whole_days_between(later: date, earlier: date) -> int:
    return (later - earlier).days
