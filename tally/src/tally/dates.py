"""Date and month helpers. Months are represented as "YYYY-MM" strings."""

from __future__ import annotations

import calendar
import re
from datetime import date

from tally import TallyError

_MONTH_RE = re.compile(r"^(\d{4})-(\d{2})$")


def parse_date(text: str) -> date:
    """Parse an ISO date, or the shortcuts "today" / "yesterday"."""
    lowered = text.strip().lower()
    if lowered == "today":
        return date.today()
    if lowered == "yesterday":
        return date.fromordinal(date.today().toordinal() - 1)
    try:
        return date.fromisoformat(text.strip())
    except ValueError:
        raise TallyError(f"invalid date {text!r} (expected YYYY-MM-DD)") from None


def parse_month(text: str) -> str:
    match = _MONTH_RE.match(text.strip())
    if not match or not 1 <= int(match.group(2)) <= 12:
        raise TallyError(f"invalid month {text!r} (expected YYYY-MM)")
    return text.strip()


def month_of(day: date) -> str:
    return f"{day.year:04d}-{day.month:02d}"


def add_months(month: str, delta: int) -> str:
    year, mon = (int(part) for part in month.split("-"))
    index = year * 12 + (mon - 1) + delta
    return f"{index // 12:04d}-{index % 12 + 1:02d}"


def month_bounds(month: str) -> tuple[date, date]:
    """Return the first and last day of a month (inclusive)."""
    year, mon = (int(part) for part in month.split("-"))
    return date(year, mon, 1), date(year, mon, calendar.monthrange(year, mon)[1])


def months_between(start: str, end: str) -> list[str]:
    """All months from start to end inclusive; empty if start > end."""
    months: list[str] = []
    current = start
    while current <= end:
        months.append(current)
        current = add_months(current, 1)
    return months
