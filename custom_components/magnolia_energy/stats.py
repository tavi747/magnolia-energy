"""Energy used since a time, from the recorder's statistics of the source sensor."""

from __future__ import annotations

from datetime import datetime, timedelta
import logging

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from .meter import RESET_BELOW, reading

_LOGGER = logging.getLogger(__name__)


async def async_energy_since(
    hass: HomeAssistant,
    entity_id: str,
    start: datetime,
    last: float | None = None,
    net: bool = False,
    delta: bool = False,
    resets: bool = True,
) -> float | None:
    """The energy the sensor counted from `start` until now, in its statistics' unit.

    Whole hours come from the long-term statistics, the rest of the time from
    the 5-minute statistics, and the minutes since the last of those from the
    sensor's state, or `last` (its last known reading) while it has none.
    With `net` the result can be below zero. With `resets`, a large drop since
    the statistics is the source starting again from zero. Zero when the
    statistics go up to `start` but have nothing after it yet. None when the recorder or the
    statistics are missing, and for a `delta` source without a `last_reset`:
    the recorder then takes its readings for a running total.
    """
    if "recorder" not in hass.config.components:
        return None
    from homeassistant.components.recorder import get_instance  # noqa: PLC0415

    state = hass.states.get(entity_id)
    stamp = state.attributes.get("last_reset") if state else None
    if delta and stamp is None:
        return None
    current = reading(state.state) if state else None
    if current is None:
        current = last
    # When a delta source's reading came in: only one after the statistics is added to them.
    since = state.last_updated if state and delta else None
    # A net source that was reset after the statistics starts again from zero.
    reset_at = dt_util.parse_datetime(str(stamp)) if net and stamp else None
    try:
        return await get_instance(hass).async_add_executor_job(
            _energy_since, hass, entity_id, dt_util.as_utc(start), current, net, since, reset_at, resets
        )
    except Exception:  # noqa: BLE001 - a backfill is optional; the meter counts on from now
        _LOGGER.exception("Could not read the statistics of %s", entity_id)
        return None


def _energy_since(
    hass: HomeAssistant,
    entity_id: str,
    start: datetime,
    current: float | None,
    net: bool,
    since: datetime | None,
    reset_at: datetime | None,
    resets: bool,
) -> float | None:
    """Runs in the recorder's executor."""
    from homeassistant.components.recorder.statistics import (  # noqa: PLC0415
        statistics_during_period,
    )

    def rows(begin: datetime, end: datetime | None, period: str) -> list:
        return statistics_during_period(
            hass, begin, end, {entity_id}, period, None, {"change", "state"}
        ).get(entity_id, [])

    total = 0.0
    found = False
    last_state: float | None = None
    cursor = start
    # Statistics are kept per UTC hour. Where local midnight falls inside one (India,
    # Newfoundland), the rest of that hour comes from the 5-minute statistics, or once
    # those are gone, from the hour's share.
    hour = start.replace(minute=0, second=0, microsecond=0)
    next_hour = hour + timedelta(hours=1)
    if start > hour and next_hour <= dt_util.utcnow():
        if lead := rows(start, next_hour, "5minute"):
            share = 1.0
        else:
            lead = rows(hour, next_hour, "hour")
            share = (next_hour - start) / timedelta(hours=1)
        for row in lead:
            total += (row.get("change") or 0.0) * share
            last_state = row.get("state", last_state)
            cursor = max(cursor, dt_util.utc_from_timestamp(row["end"]))
            found = True
    for row in rows(next_hour if start > hour else start, None, "hour"):
        found = True
        total += row.get("change") or 0.0
        last_state = row.get("state", last_state)
        cursor = max(cursor, dt_util.utc_from_timestamp(row["end"]))
    for row in rows(cursor, None, "5minute"):
        total += row.get("change") or 0.0
        last_state = row.get("state", last_state)
        cursor = max(cursor, dt_util.utc_from_timestamp(row["end"]))
        found = True
    if not found:
        # A cycle that has just started: its first statistics come in a few minutes.
        return 0.0 if rows(start - timedelta(hours=2), start, "hour") else None
    if current is not None and since is not None:
        if since >= cursor and (net or current > 0):
            total += current
    elif current is not None and last_state is not None:
        if reset_at is not None and reset_at >= cursor:
            total += current
        elif net or current >= last_state:
            total += current - last_state
        elif resets and current < RESET_BELOW * last_state:
            total += current
    return total if net else max(total, 0.0)


