"""Energy used since a time, from the recorder's statistics of the source sensor."""

from __future__ import annotations

from datetime import datetime
import logging

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from .meter import reading

_LOGGER = logging.getLogger(__name__)


async def async_energy_since(
    hass: HomeAssistant, entity_id: str, start: datetime, last: float | None = None
) -> float | None:
    """The energy the sensor counted from `start` until now, in its statistics' unit.

    Whole hours come from the long-term statistics, the rest of the time from
    the 5-minute statistics, and the minutes since the last of those from the
    sensor's state, or `last` (its last known reading) while it has none.
    None when the recorder or the statistics are missing.
    """
    if "recorder" not in hass.config.components:
        return None
    from homeassistant.components.recorder import get_instance  # noqa: PLC0415

    current = reading(state.state) if (state := hass.states.get(entity_id)) else None
    if current is None:
        current = last
    try:
        return await get_instance(hass).async_add_executor_job(
            _energy_since, hass, entity_id, dt_util.as_utc(start), current
        )
    except Exception:  # noqa: BLE001 - a backfill is optional; the meter counts on from now
        _LOGGER.exception("Could not read the statistics of %s", entity_id)
        return None


def _energy_since(
    hass: HomeAssistant, entity_id: str, start: datetime, current: float | None
) -> float | None:
    """Runs in the recorder's executor."""
    from homeassistant.components.recorder.statistics import (  # noqa: PLC0415
        statistics_during_period,
    )

    ids = {entity_id}
    types = {"change", "state"}
    hours = statistics_during_period(hass, start, None, ids, "hour", None, types).get(entity_id, [])
    total = 0.0
    found = bool(hours)
    last_state: float | None = None
    cursor = start
    for row in hours:
        total += row.get("change") or 0.0
        last_state = row.get("state", last_state)
        cursor = max(cursor, dt_util.utc_from_timestamp(row["end"]))
    fives = statistics_during_period(hass, cursor, None, ids, "5minute", None, types).get(entity_id, [])
    for row in fives:
        total += row.get("change") or 0.0
        last_state = row.get("state", last_state)
        found = True
    if not found:
        return None
    if current is not None and last_state is not None and current >= last_state:
        total += current - last_state
    return max(total, 0.0)


