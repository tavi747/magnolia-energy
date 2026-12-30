"""When a meter's cycle starts and ends.

Kept free of Home Assistant imports so the logic is easy to test. All times
are aware datetimes in Home Assistant's time zone; a cycle starts and ends at
local midnight.
"""

from __future__ import annotations

from calendar import monthrange
from datetime import date, datetime, time, timedelta, tzinfo

from .const import MAX_RESET_DAY, MIN_RESET_DAY, PERIOD_CUSTOM, PERIOD_DAILY, PERIOD_MONTHLY


def _midnight(day: date, tz: tzinfo) -> datetime:
    return datetime.combine(day, time(0), tzinfo=tz)


def _add_months(day: date, months: int) -> date:
    """The same day `months` later; the month's last day when it is shorter."""
    year, month = divmod(day.year * 12 + (day.month - 1) + months, 12)
    return date(year, month + 1, min(day.day, monthrange(year, month + 1)[1]))


def cycle_bounds(
    now: datetime,
    period: str,
    *,
    reset_day: int = 1,
    every_days: int = 1,
    every_months: int | None = None,
    start_date: date | None = None,
) -> tuple[datetime, datetime]:
    """Return (start, end) of the cycle that holds `now`, in now's time zone.

    - daily: from today's midnight to tomorrow's.
    - monthly: from the last `reset_day` of a month (1 to 28) to the next one.
    - custom: every `every_days` days, counted from `start_date` (today if missing),
      or every `every_months` months when given, on the start date's day (or a
      shorter month's last day).
    """
    tz = now.tzinfo
    if tz is None:
        raise ValueError("now must be timezone-aware")
    today = now.date()

    if period == PERIOD_DAILY:
        return _midnight(today, tz), _midnight(today + timedelta(days=1), tz)

    if period == PERIOD_MONTHLY:
        day = min(max(int(reset_day), MIN_RESET_DAY), MAX_RESET_DAY)
        start = today.replace(day=day)
        if today.day < day:
            start = _add_months(start, -1)
        return _midnight(start, tz), _midnight(_add_months(start, 1), tz)

    if period == PERIOD_CUSTOM:
        anchor = start_date or today
        if every_months:
            months = max(int(every_months), 1)
            # Counted from the start date each time, so a 31st stays a 31st after a short month.
            passed = (today.year - anchor.year) * 12 + today.month - anchor.month
            if today < _add_months(anchor, passed):
                passed -= 1
            first = passed // months * months
            return (
                _midnight(_add_months(anchor, first), tz),
                _midnight(_add_months(anchor, first + months), tz),
            )
        days = max(int(every_days), 1)
        cycles = (today - anchor).days // days
        start = anchor + timedelta(days=cycles * days)
        return _midnight(start, tz), _midnight(start + timedelta(days=days), tz)

    raise ValueError(f"Unknown period {period!r}")


def meter_bounds(now: datetime, meter: dict) -> tuple[datetime, datetime]:
    """cycle_bounds for a saved meter configuration."""
    start_date = meter.get("start_date")
    return cycle_bounds(
        now,
        meter["period"],
        reset_day=meter.get("reset_day") or 1,
        every_days=meter.get("every_days") or 1,
        every_months=meter.get("every_months"),
        start_date=date.fromisoformat(start_date) if start_date else None,
    )
