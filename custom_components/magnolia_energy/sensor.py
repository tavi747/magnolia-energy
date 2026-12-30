"""The meters: one sensor each, counting a source's energy in the current cycle."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
import logging
from typing import Any

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorStateClass,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import UnitOfEnergy
from homeassistant.core import Event, EventStateChangedData, HomeAssistant, State, callback
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.event import async_track_point_in_time, async_track_state_change_event
from homeassistant.helpers.restore_state import ExtraStoredData, RestoreEntity
from homeassistant.util import dt as dt_util

from .const import DOMAIN, PERIOD_CUSTOM, PERIOD_MONTHLY, SIGNAL_SOURCE_RENAMED, SIGNAL_SYNC
from .cycle import meter_bounds
from .meter import Accumulator, convert
from .model import SOURCE_FLAGS
from .registry import meter_unique_id, meters, sources
from .stats import async_energy_since

_LOGGER = logging.getLogger(__name__)


def pending_backfills(hass: HomeAssistant) -> set[str]:
    """Ids of new meters that count from the start of their cycle (set by the API)."""
    return hass.data.setdefault(DOMAIN, {}).setdefault("backfill", set())


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    """Add a sensor for each meter, and follow the meters as they change."""
    entities: dict[str, MeterSensor] = {}

    @callback
    def _sync() -> None:
        by_id = {source["id"]: source for source in sources(entry)}
        new: list[MeterSensor] = []
        seen: set[str] = set()
        for meter in meters(entry):
            source = by_id.get(meter["source_id"])
            if source is None:
                continue
            seen.add(meter["id"])
            if (entity := entities.get(meter["id"])) is not None:
                entity.apply(meter, source["entity_id"])
            else:
                entities[meter["id"]] = entity = MeterSensor(meter, source)
                new.append(entity)
        # Removed meters: their registry entries are removed, which removes the entities.
        for meter_id in set(entities) - seen:
            entities.pop(meter_id)
        if new:
            async_add_entities(new)

    @callback
    def _renamed(old: str, new: str) -> None:
        for entity in entities.values():
            entity.source_renamed(old, new)

    _sync()
    entry.async_on_unload(async_dispatcher_connect(hass, SIGNAL_SYNC, _sync))
    entry.async_on_unload(async_dispatcher_connect(hass, SIGNAL_SOURCE_RENAMED, _renamed))


@dataclass
class MeterData(ExtraStoredData):
    """What a meter keeps across restarts."""

    data: dict[str, Any]

    def as_dict(self) -> dict[str, Any]:
        return self.data


def _parse(value: Any) -> datetime | None:
    return dt_util.parse_datetime(value) if isinstance(value, str) else None


def _reading_of(state: State) -> tuple[str, str | None, str | None]:
    """A source's state as the accumulator takes it: reading, unit and last_reset."""
    stamp = state.attributes.get("last_reset")
    return state.state, state.attributes.get("unit_of_measurement"), None if stamp is None else str(stamp)


class MeterSensor(RestoreEntity, SensorEntity):
    """The energy a source used in the meter's current cycle."""

    _attr_has_entity_name = True
    _attr_should_poll = False
    _attr_device_class = SensorDeviceClass.ENERGY
    _attr_suggested_display_precision = 2
    _attr_icon = "mdi:meter-electric-outline"

    def __init__(self, meter: dict[str, Any], source: dict[str, Any]) -> None:
        self._meter = meter
        self._source_entity: str = source["entity_id"]
        self._attr_unique_id = meter_unique_id(meter["id"])
        self._attr_name = meter["name"]
        self._attr_device_info = DeviceInfo(identifiers={(DOMAIN, source["id"])})
        self._acc = Accumulator(None, **self._counting())
        self._cycle_start: datetime | None = None
        self._cycle_end: datetime | None = None
        self._last_cycle: float | None = None
        # When counting began, for a meter that started at zero partway through its cycle.
        self._counted_from: datetime | None = None
        self._ready = False
        # False for a total kept by a version that took small drops for resets.
        self._drops_checked = True
        self._unsub_source: Any = None
        self._unsub_reset: Any = None

    # ----- state -----

    def _counting(self) -> dict[str, bool]:
        """How the source counts, from the meter's settings."""
        flags = {key: self._meter.get(key, default) for key, default in SOURCE_FLAGS.items()}
        return {
            "resets": flags["source_resets"],
            "net": flags["source_net"],
            "delta": flags["source_delta"],
        }

    @property
    def state_class(self) -> SensorStateClass:
        return SensorStateClass.TOTAL if self._acc.net else SensorStateClass.TOTAL_INCREASING

    @property
    def last_reset(self) -> datetime | None:
        """Only for a net meter: its total can drop without a reset."""
        return self._cycle_start if self._acc.net else None

    @property
    def native_value(self) -> float:
        return round(self._acc.value, 6)

    @property
    def native_unit_of_measurement(self) -> str:
        return self._acc.unit or UnitOfEnergy.KILO_WATT_HOUR

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        meter = self._meter
        attrs: dict[str, Any] = {
            "source_entity": self._source_entity,
            "period": meter["period"],
            "cycle_start": self._cycle_start.isoformat() if self._cycle_start else None,
            "counted_from": self._first_counted(),
            "next_reset": self._cycle_end.isoformat() if self._cycle_end else None,
            "last_cycle": None if self._last_cycle is None else round(self._last_cycle, 6),
        }
        if meter["period"] == PERIOD_MONTHLY:
            attrs["reset_day"] = meter["reset_day"]
        elif meter["period"] == PERIOD_CUSTOM:
            key = "every_months" if "every_months" in meter else "every_days"
            attrs[key] = meter[key]
            attrs["start_date"] = meter["start_date"]
        return attrs

    def _first_counted(self) -> str | None:
        """Since when the total counts: the cycle's start, or later in a meter's first cycle."""
        times = [time for time in (self._cycle_start, self._counted_from) if time]
        return dt_util.as_local(max(times)).isoformat() if times else None

    @property
    def extra_restore_state_data(self) -> MeterData:
        return MeterData(
            {
                "value": self._acc.value,
                "unit": self._acc.unit,
                "last": self._acc.last,
                "last_unit": self._acc.last_unit,
                "last_stamp": self._acc.last_stamp,
                "source_entity": self._source_entity,
                "cycle_start": self._cycle_start.isoformat() if self._cycle_start else None,
                "last_cycle": self._last_cycle,
                "counted_from": self._counted_from.isoformat() if self._counted_from else None,
                "drops_checked": self._drops_checked,
            }
        )

    # ----- lifecycle -----

    async def async_added_to_hass(self) -> None:
        await super().async_added_to_hass()
        # Also called again when the entity ID changes: the running total is kept.
        if not self._ready:
            self._ready = True
            await self._async_restore()
        self._follow_source()
        self._schedule_reset()

    async def async_will_remove_from_hass(self) -> None:
        for unsub in (self._unsub_source, self._unsub_reset):
            if unsub:
                unsub()
        self._unsub_source = self._unsub_reset = None

    async def _async_restore(self) -> None:
        start, end = meter_bounds(dt_util.now(), self._meter)
        stored = await self.async_get_last_extra_data()
        data = stored.as_dict() if stored else None
        if data:
            self._acc = Accumulator(
                data.get("unit"),
                float(data.get("value") or 0.0),
                data.get("last"),
                data.get("last_unit"),
                last_stamp=data.get("last_stamp"),
                **self._counting(),
            )
            if data.get("source_entity") != self._source_entity:
                self._acc.forget()
            self._last_cycle = data.get("last_cycle")
            self._drops_checked = bool(data.get("drops_checked"))
            self._counted_from = _parse(data.get("counted_from"))
            saved_start = _parse(data.get("cycle_start"))
            # A reset was due while Home Assistant was stopped.
            if saved_start is not None and saved_start < start:
                self._last_cycle = self._acc.reset()
                self._counted_from = None
        else:
            self._counted_from = dt_util.now()
        self._cycle_start, self._cycle_end = start, end
        self._baseline()
        if not data and self._meter["id"] in pending_backfills(self.hass):
            pending_backfills(self.hass).discard(self._meter["id"])
            await self._async_backfill(start)
        # Only meters from before 0.1.13, which counted neither way.
        if not self._drops_checked and not self._acc.net and not self._acc.delta:
            await self._async_repair(start)

    def _source_unit(self) -> str | None:
        state = self.hass.states.get(self._source_entity)
        return state.attributes.get("unit_of_measurement") if state else None

    def _baseline(self) -> None:
        """Take the source's reading now as the starting point, when there is none yet."""
        if (state := self.hass.states.get(self._source_entity)) is None:
            return
        if self._acc.last is None:
            self._acc.prime(*_reading_of(state))
        elif self._acc.delta:
            # A reading that came in before this meter was back; the one it knows is skipped.
            self._acc.feed(*_reading_of(state))

    async def _async_used(self, start: datetime, last: float | None = None) -> float | None:
        return await async_energy_since(
            self.hass, self._source_entity, start, last, self._acc.net, self._acc.delta, self._acc.resets
        )

    async def _async_backfill(self, start: datetime) -> None:
        """Count the energy used since the cycle started, from the recorder."""
        used = await self._async_used(start)
        if used is None:
            return
        unit = self._source_unit()
        if self._acc.unit is None:
            self._acc.unit = unit
        self._acc.value += convert(used, unit, self._acc.unit)
        self._counted_from = None
        _LOGGER.debug("%s starts at %s %s", self.entity_id, self._acc.value, self._acc.unit)

    async def _async_repair(self, start: datetime) -> None:
        """Once: take back what small drops of the source added to the total.

        Versions up to 0.1.12 took every drop for a reset and added the whole
        reading again. A meter never counts more than the recorder has for its
        cycle, so a higher total is replaced. A lower one is kept: the meter
        may have been set to start at zero.
        """
        # Count up to the source's reading now (or its last one), as the statistics below do.
        if state := self.hass.states.get(self._source_entity):
            self._acc.feed(*_reading_of(state))
        used = await self._async_used(start, self._acc.last)
        if used is None:
            return  # No statistics: try again at the next start.
        self._drops_checked = True
        used = convert(used, self._source_unit() or self._acc.last_unit, self._acc.unit)
        if self._acc.value > used:
            _LOGGER.info("%s corrected from %s to %s %s", self.entity_id, self._acc.value, used, self._acc.unit)
            self._acc.value = used

    @callback
    def _follow_source(self) -> None:
        if self._unsub_source:
            self._unsub_source()
        self._unsub_source = async_track_state_change_event(
            self.hass, [self._source_entity], self._source_changed
        )

    @callback
    def _source_changed(self, event: Event[EventStateChangedData]) -> None:
        state = event.data["new_state"]
        if state is None:
            return
        if self._acc.feed(*_reading_of(state)):
            self.async_write_ha_state()

    @callback
    def _schedule_reset(self) -> None:
        if self._unsub_reset:
            self._unsub_reset()
        self._unsub_reset = None
        if self._cycle_end is not None:
            self._unsub_reset = async_track_point_in_time(self.hass, self._reset, self._cycle_end)

    @callback
    def _reset(self, _now: datetime) -> None:
        """The cycle ended: start the next one at zero."""
        self._unsub_reset = None
        self._last_cycle = self._acc.reset()
        self._counted_from = None
        self._cycle_start, self._cycle_end = meter_bounds(dt_util.now(), self._meter)
        self._schedule_reset()
        self.async_write_ha_state()

    # ----- settings changed in the panel -----

    @callback
    def source_renamed(self, old: str, new: str) -> None:
        """The source is the same sensor under another entity ID: count on from its last reading."""
        if self._source_entity != old:
            return
        self._source_entity = new
        if self._unsub_source:
            self._follow_source()
            self.async_write_ha_state()

    @callback
    def apply(self, meter: dict[str, Any], source_entity: str) -> None:
        """New settings: the reset follows the new period.

        When the cycle now starts at another time, or the source is now read
        another way (net consumption, delta values), the total is counted again
        from the recorder for the new cycle: the old total covered other days,
        or was counted wrong.
        Otherwise, or without statistics, the total so far is kept.
        """
        if meter == self._meter and source_entity == self._source_entity:
            return
        if any(meter.get(key) != self._meter.get(key) for key in ("period", "every_days", "every_months")):
            # The last cycle was of another length: last month's total is not yesterday's.
            self._last_cycle = None
        self._meter = meter
        self._attr_name = meter["name"]
        counting = self._counting()
        recount = (counting["net"], counting["delta"]) != (self._acc.net, self._acc.delta)
        self._acc.resets, self._acc.net, self._acc.delta = counting.values()
        if not self._ready or self.hass is None:
            self._source_entity = source_entity
            return
        if source_entity != self._source_entity or recount:
            self._source_entity = source_entity
            self._acc.forget()
            self._baseline()
            self._follow_source()
        old_start = self._cycle_start
        self._cycle_start, self._cycle_end = meter_bounds(dt_util.now(), meter)
        self._schedule_reset()
        self.async_write_ha_state()
        if recount or self._cycle_start != old_start:
            self.hass.async_create_task(self._async_recount(self._cycle_start))

    async def _async_recount(self, start: datetime) -> None:
        """Count the cycle's total again from the recorder, from `start` until now."""
        before = self._acc.value
        used = await self._async_used(start)
        if used is None or self._cycle_start != start:
            return
        unit = self._source_unit()
        if self._acc.unit is None:
            self._acc.unit = unit
        # Readings that came in while the recorder was read are on top of `used`.
        self._acc.value = convert(used, unit, self._acc.unit) + (self._acc.value - before)
        self._counted_from = None
        _LOGGER.debug("%s counted again from %s: %s %s", self.entity_id, start, self._acc.value, self._acc.unit)
        self.async_write_ha_state()
