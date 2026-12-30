"""Cycle bounds of daily, monthly and custom meters."""

from datetime import date, datetime
from zoneinfo import ZoneInfo

import pytest

from custom_components.magnolia_energy.cycle import cycle_bounds, meter_bounds

TZ = ZoneInfo("America/Toronto")


def at(*args):
    return datetime(*args, tzinfo=TZ)


def test_daily():
    start, end = cycle_bounds(at(2026, 12, 12, 15, 30), "daily")
    assert (start, end) == (at(2026, 12, 12), at(2026, 12, 13))


def test_daily_across_dst_is_a_wall_clock_day():
    start, end = cycle_bounds(at(2026, 3, 8, 12), "daily")
    assert (start, end) == (at(2026, 3, 8), at(2026, 3, 9))
    utc = ZoneInfo("UTC")
    assert (end.astimezone(utc) - start.astimezone(utc)).total_seconds() == 23 * 3600


@pytest.mark.parametrize(
    ("now", "day", "expected"),
    [
        (at(2026, 12, 12, 9), 1, (at(2026, 12, 1), at(2027, 1, 1))),
        (at(2026, 12, 12, 9), 15, (at(2026, 11, 15), at(2026, 12, 15))),
        (at(2026, 12, 15, 0), 15, (at(2026, 12, 15), at(2027, 1, 15))),
        (at(2026, 12, 14, 23, 59), 15, (at(2026, 11, 15), at(2026, 12, 15))),
        (at(2027, 1, 3), 28, (at(2026, 12, 28), at(2027, 1, 28))),
        (at(2027, 2, 28, 12), 28, (at(2027, 2, 28), at(2027, 3, 28))),
        (at(2027, 3, 1), 28, (at(2027, 2, 28), at(2027, 3, 28))),
    ],
)
def test_monthly(now, day, expected):
    assert cycle_bounds(now, "monthly", reset_day=day) == expected


def test_monthly_reset_day_is_clamped_to_28():
    assert cycle_bounds(at(2027, 2, 10), "monthly", reset_day=31) == (at(2027, 1, 28), at(2027, 2, 28))


def test_custom_counts_from_the_start_date():
    start_date = date(2026, 12, 1)
    assert cycle_bounds(at(2026, 12, 12, 8), "custom", every_days=7, start_date=start_date) == (
        at(2026, 12, 8),
        at(2026, 12, 15),
    )
    # Before the start date the cycles run backwards from it.
    assert cycle_bounds(at(2026, 11, 30, 8), "custom", every_days=7, start_date=start_date) == (
        at(2026, 11, 24),
        at(2026, 12, 1),
    )


def test_meter_bounds_reads_the_saved_settings():
    meter = {"period": "custom", "every_days": 10, "start_date": "2026-12-01"}
    assert meter_bounds(at(2026, 12, 12), meter) == (at(2026, 12, 11), at(2026, 12, 21))


def test_naive_time_is_refused():
    with pytest.raises(ValueError):
        cycle_bounds(datetime(2026, 12, 12), "daily")


@pytest.mark.parametrize(
    ("now", "months", "start_date", "expected"),
    [
        (at(2026, 12, 30), 3, date(2026, 11, 10), (at(2026, 11, 10), at(2027, 2, 10))),
        (at(2027, 2, 10), 3, date(2026, 11, 10), (at(2027, 2, 10), at(2027, 5, 10))),
        (at(2027, 2, 9, 23, 59), 3, date(2026, 11, 10), (at(2026, 11, 10), at(2027, 2, 10))),
        # Before the start date the cycles run backwards from it.
        (at(2026, 11, 9), 2, date(2026, 11, 10), (at(2026, 9, 10), at(2026, 11, 10))),
        (at(2028, 3, 1), 12, date(2026, 7, 1), (at(2027, 7, 1), at(2028, 7, 1))),
        # The 31st: the last day of a shorter month, and the 31st again after it.
        (at(2027, 2, 27), 1, date(2026, 12, 31), (at(2027, 1, 31), at(2027, 2, 28))),
        (at(2027, 2, 28), 1, date(2026, 12, 31), (at(2027, 2, 28), at(2027, 3, 31))),
        (at(2027, 3, 31), 1, date(2026, 12, 31), (at(2027, 3, 31), at(2027, 4, 30))),
    ],
)
def test_every_few_months(now, months, start_date, expected):
    assert cycle_bounds(now, "custom", every_months=months, start_date=start_date) == expected
    meter = {"period": "custom", "every_months": months, "start_date": start_date.isoformat()}
    assert meter_bounds(now, meter) == expected
