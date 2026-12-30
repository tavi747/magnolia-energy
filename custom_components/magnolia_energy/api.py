"""HTTP API of the Energy meters panel (admins only)."""

from __future__ import annotations

from http import HTTPStatus
from typing import Any
from uuid import uuid4

from aiohttp import web

from homeassistant.components.http import HomeAssistantView
from homeassistant.config_entries import ConfigEntry, ConfigEntryState
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import (
    area_registry as ar,
    device_registry as dr,
    entity_registry as er,
)
from homeassistant.util import dt as dt_util

from .const import API_BASE, CONF_METERS, CONF_SETTINGS, CONF_SOURCES, DOMAIN, PERIODS
from .cycle import meter_bounds
from .meter import ENERGY_UNITS
from .model import FieldError, clean_name, clean_object_id, clean_period, clean_settings, clean_source_flags
from .registry import (
    async_apply,
    async_reset_entity_ids,
    default_meter_object_id,
    entity_id_taken,
    meter_entity_id,
    meters,
    plan_entity_id_reset,
    settings,
    source_info,
    sources,
)


@callback
def async_register_api(hass: HomeAssistant) -> None:
    for view in (
        StateView,
        SourcesView,
        SourceView,
        MetersView,
        MeterView,
        DefaultObjectIdView,
        ResetEntityIdsView,
        CycleView,
        SettingsView,
    ):
        hass.http.register_view(view())


def _error(status: HTTPStatus, message: str, field: str | None = None) -> web.Response:
    return web.json_response({"message": message, "field": field}, status=status)


class _View(HomeAssistantView):
    requires_auth = True

    def _hass(self, request: web.Request) -> HomeAssistant:
        return request.app["hass"]

    def _check(self, request: web.Request) -> tuple[HomeAssistant, ConfigEntry] | web.Response:
        if not request["hass_user"].is_admin:
            return _error(HTTPStatus.UNAUTHORIZED, "Only administrators can change energy meters.")
        hass = self._hass(request)
        entry = next(
            (e for e in hass.config_entries.async_entries(DOMAIN) if e.state is ConfigEntryState.LOADED),
            None,
        )
        if entry is None:
            return _error(HTTPStatus.SERVICE_UNAVAILABLE, "Magnolia Energy is not loaded.")
        return hass, entry

    async def _body(self, request: web.Request) -> dict[str, Any]:
        try:
            body = await request.json()
        except ValueError:
            return {}
        return body if isinstance(body, dict) else {}


# ----- what can be picked -----


@callback
def energy_entities(hass: HomeAssistant) -> dict[str, dict[str, Any]]:
    """Sensors that count energy, except this integration's own meters."""
    ent_reg = er.async_get(hass)
    dev_reg = dr.async_get(hass)
    found: dict[str, dict[str, Any]] = {}
    for state in hass.states.async_all("sensor"):
        attrs = state.attributes
        unit = attrs.get("unit_of_measurement")
        # Without a device class, the unit tells. Another class is something else, such as the
        # energy stored in a battery.
        device_class = attrs.get("device_class")
        if device_class != "energy" and (device_class or unit not in ENERGY_UNITS):
            continue
        entity = ent_reg.async_get(state.entity_id)
        if entity is not None and entity.platform == DOMAIN:
            continue
        device = dev_reg.async_get(entity.device_id) if entity and entity.device_id else None
        found[state.entity_id] = {
            "entity_id": state.entity_id,
            "name": attrs.get("friendly_name") or state.entity_id,
            "unit": unit,
            "device_id": device.id if device else None,
            "area_id": (entity and entity.area_id) or (device and device.area_id),
        }
    return found


def _devices(hass: HomeAssistant, entry: ConfigEntry, energy: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
    by_device: dict[str, list[str]] = {}
    for item in energy.values():
        if item["device_id"]:
            by_device.setdefault(item["device_id"], []).append(item["entity_id"])
    dev_reg = dr.async_get(hass)
    own = {device.id for device in dr.async_entries_for_config_entry(dev_reg, entry.entry_id)}
    result = []
    for item in dev_reg.devices:
        # Home Assistant before 2026.9 iterates the device IDs, later ones the devices.
        device = dev_reg.async_get(item) if isinstance(item, str) else item
        if device is None or device.id in own or device.disabled_by:
            continue
        name = device.name_by_user or device.name
        if not name:
            continue
        result.append(
            {
                "id": device.id,
                "name": name,
                "area_id": device.area_id,
                "manufacturer": device.manufacturer,
                "model": device.model,
                "energy": sorted(by_device.get(device.id, [])),
            }
        )
    result.sort(key=lambda d: d["name"].casefold())
    return result


def _meter_out(hass: HomeAssistant, meter: dict[str, Any]) -> dict[str, Any]:
    entity_id = meter_entity_id(hass, meter["id"])
    entity = er.async_get(hass).async_get(entity_id) if entity_id else None
    return {**meter, "entity_id": entity_id, "disabled": bool(entity and entity.disabled_by)}


class StateView(_View):
    url = f"{API_BASE}/state"
    name = f"api:{DOMAIN}:state"

    async def get(self, request: web.Request) -> web.Response:
        checked = self._check(request)
        if isinstance(checked, web.Response):
            return checked
        hass, entry = checked
        energy = energy_entities(hass)
        all_meters = meters(entry)
        out_sources = []
        for source in sources(entry):
            out_sources.append(
                {
                    **source,
                    **source_info(hass, entry, source),
                    "meters": [_meter_out(hass, m) for m in all_meters if m["source_id"] == source["id"]],
                }
            )
        areas = sorted(
            ({"area_id": a.id, "name": a.name} for a in ar.async_get(hass).async_list_areas()),
            key=lambda a: a["name"].casefold(),
        )
        return self.json(
            {
                "sources": out_sources,
                "devices": _devices(hass, entry, energy),
                "energy_entities": sorted(energy.values(), key=lambda e: e["name"].casefold()),
                "areas": areas,
                "time_zone": hass.config.time_zone,
                "settings": settings(entry),
            }
        )


# ----- sources -----


def _clean_source(hass: HomeAssistant, entry: ConfigEntry, body: dict[str, Any], own_id: str | None = None) -> dict[str, Any]:
    entity_id = body.get("entity_id")
    if not isinstance(entity_id, str) or entity_id not in energy_entities(hass):
        raise FieldError("entity_id", "Pick an energy sensor.")
    device_id = body.get("device_id") or None
    # A source that exists keeps its device, also when that was removed: its sensor can still change.
    if own_id is None and device_id is not None and (
        not isinstance(device_id, str) or dr.async_get(hass).async_get(device_id) is None
    ):
        raise FieldError("device_id", "That device no longer exists.")
    for source in sources(entry):
        if source["id"] == own_id:
            continue
        if device_id and source.get("device_id") == device_id:
            raise FieldError("device_id", "This device is already added.")
        if not device_id and not source.get("device_id") and source["entity_id"] == entity_id:
            raise FieldError("entity_id", "This energy sensor is already added.")
    return {"device_id": device_id, "entity_id": entity_id}


class SourcesView(_View):
    url = f"{API_BASE}/sources"
    name = f"api:{DOMAIN}:sources"

    async def post(self, request: web.Request) -> web.Response:
        checked = self._check(request)
        if isinstance(checked, web.Response):
            return checked
        hass, entry = checked
        try:
            source = {"id": uuid4().hex, **_clean_source(hass, entry, await self._body(request))}
        except FieldError as err:
            return _error(HTTPStatus.BAD_REQUEST, err.message, err.field)
        async_apply(hass, entry, {**entry.options, CONF_SOURCES: [*sources(entry), source]})
        return self.json({"source": source})


class SourceView(_View):
    url = f"{API_BASE}/sources/{{source_id}}"
    name = f"api:{DOMAIN}:source"

    async def patch(self, request: web.Request, source_id: str) -> web.Response:
        """Change the energy sensor of a source."""
        checked = self._check(request)
        if isinstance(checked, web.Response):
            return checked
        hass, entry = checked
        current = next((s for s in sources(entry) if s["id"] == source_id), None)
        if current is None:
            return _error(HTTPStatus.NOT_FOUND, "This device is no longer added.")
        body = await self._body(request)
        try:
            cleaned = _clean_source(hass, entry, {**body, "device_id": current.get("device_id")}, source_id)
        except FieldError as err:
            return _error(HTTPStatus.BAD_REQUEST, err.message, err.field)
        updated = {**current, "entity_id": cleaned["entity_id"]}
        async_apply(
            hass,
            entry,
            {**entry.options, CONF_SOURCES: [updated if s["id"] == source_id else s for s in sources(entry)]},
        )
        return self.json({"source": updated})

    async def delete(self, request: web.Request, source_id: str) -> web.Response:
        """Remove a source with its meters."""
        checked = self._check(request)
        if isinstance(checked, web.Response):
            return checked
        hass, entry = checked
        async_apply(
            hass,
            entry,
            {
                **entry.options,
                CONF_SOURCES: [s for s in sources(entry) if s["id"] != source_id],
                CONF_METERS: [m for m in meters(entry) if m["source_id"] != source_id],
            },
        )
        return self.json({})


# ----- meters -----


def _check_free(hass: HomeAssistant, object_id: str, own: str | None = None) -> str:
    entity_id = f"sensor.{object_id}"
    if entity_id_taken(hass, entity_id, own):
        raise FieldError("object_id", f"{entity_id} is already used by another entity.")
    return entity_id


class MetersView(_View):
    url = f"{API_BASE}/meters"
    name = f"api:{DOMAIN}:meters"

    async def post(self, request: web.Request) -> web.Response:
        checked = self._check(request)
        if isinstance(checked, web.Response):
            return checked
        hass, entry = checked
        body = await self._body(request)
        source_id = body.get("source_id")
        source = next((s for s in sources(entry) if s["id"] == source_id), None)
        if source is None:
            return _error(HTTPStatus.NOT_FOUND, "This device is no longer added.")
        try:
            meter = {
                "id": uuid4().hex,
                "source_id": source_id,
                "name": clean_name(body.get("name")),
                **clean_period(body, dt_util.now().date()),
                **clean_source_flags(body),
            }
            # Without an entity ID, the meter gets the default one.
            if body.get("object_id") in (None, ""):
                object_id = default_meter_object_id(hass, entry, source, meter["period"])
            else:
                object_id = clean_object_id(body.get("object_id"))
                _check_free(hass, object_id)
        except FieldError as err:
            return _error(HTTPStatus.BAD_REQUEST, err.message, err.field)
        if body.get("backfill", True):
            from .sensor import pending_backfills  # noqa: PLC0415

            pending_backfills(hass).add(meter["id"])
        async_apply(
            hass, entry, {**entry.options, CONF_METERS: [*meters(entry), meter]}, {meter["id"]: object_id}
        )
        return self.json({"meter": _meter_out(hass, meter)})


class MeterView(_View):
    url = f"{API_BASE}/meters/{{meter_id}}"
    name = f"api:{DOMAIN}:meter"

    async def patch(self, request: web.Request, meter_id: str) -> web.Response:
        checked = self._check(request)
        if isinstance(checked, web.Response):
            return checked
        hass, entry = checked
        current = next((m for m in meters(entry) if m["id"] == meter_id), None)
        if current is None:
            return _error(HTTPStatus.NOT_FOUND, "This meter no longer exists.")
        body = await self._body(request)
        entity_id = meter_entity_id(hass, meter_id)
        # The length of a custom cycle is in days or in months: a new one replaces both.
        kept = current
        if "every_days" in body or "every_months" in body:
            kept = {k: v for k, v in current.items() if k not in ("every_days", "every_months")}
        try:
            updated = {
                "id": meter_id,
                "source_id": current["source_id"],
                "name": clean_name(body.get("name", current["name"])),
                **clean_period({**kept, **body}, dt_util.now().date()),
                **clean_source_flags(body, current),
            }
            new_entity_id = None
            if "object_id" in body:
                new_entity_id = _check_free(hass, clean_object_id(body["object_id"]), entity_id)
        except FieldError as err:
            return _error(HTTPStatus.BAD_REQUEST, err.message, err.field)
        if entity_id and new_entity_id and new_entity_id != entity_id:
            er.async_get(hass).async_update_entity(entity_id, new_entity_id=new_entity_id)
        async_apply(
            hass,
            entry,
            {**entry.options, CONF_METERS: [updated if m["id"] == meter_id else m for m in meters(entry)]},
        )
        return self.json({"meter": _meter_out(hass, updated)})

    async def delete(self, request: web.Request, meter_id: str) -> web.Response:
        checked = self._check(request)
        if isinstance(checked, web.Response):
            return checked
        hass, entry = checked
        async_apply(
            hass, entry, {**entry.options, CONF_METERS: [m for m in meters(entry) if m["id"] != meter_id]}
        )
        return self.json({})


class DefaultObjectIdView(_View):
    """The default entity ID of a meter: sensor.me_{type}_{room}_{device}.

    Query: source_id and period; meter_id for a meter that exists, whose own
    entity ID does not count as taken. A taken ID gets a number (_2, _3, ...).
    """

    url = f"{API_BASE}/default_object_id"
    name = f"api:{DOMAIN}:default_object_id"

    async def get(self, request: web.Request) -> web.Response:
        checked = self._check(request)
        if isinstance(checked, web.Response):
            return checked
        hass, entry = checked
        query = request.query
        source = next((s for s in sources(entry) if s["id"] == query.get("source_id")), None)
        if source is None:
            return _error(HTTPStatus.NOT_FOUND, "This device is no longer added.")
        if query.get("period") not in PERIODS:
            return _error(HTTPStatus.BAD_REQUEST, "Choose daily, monthly or custom.", "period")
        own = meter_entity_id(hass, query["meter_id"]) if query.get("meter_id") else None
        return self.json({"object_id": default_meter_object_id(hass, entry, source, query["period"], own)})


class ResetEntityIdsView(_View):
    """Every meter's entity ID back to its default (the settings page).

    GET lists the renames it would make; POST makes them and lists them.
    Meters already on their default are left out.
    """

    url = f"{API_BASE}/reset_entity_ids"
    name = f"api:{DOMAIN}:reset_entity_ids"

    async def get(self, request: web.Request) -> web.Response:
        checked = self._check(request)
        if isinstance(checked, web.Response):
            return checked
        hass, entry = checked
        return self.json({"changes": plan_entity_id_reset(hass, entry)})

    async def post(self, request: web.Request) -> web.Response:
        checked = self._check(request)
        if isinstance(checked, web.Response):
            return checked
        hass, entry = checked
        return self.json({"changes": async_reset_entity_ids(hass, entry)})


class CycleView(_View):
    """The cycle a meter with these settings would be in now (the form's preview)."""

    url = f"{API_BASE}/cycle"
    name = f"api:{DOMAIN}:cycle"

    async def get(self, request: web.Request) -> web.Response:
        checked = self._check(request)
        if isinstance(checked, web.Response):
            return checked
        now = dt_util.now()
        try:
            settings = clean_period(dict(request.query), now.date())
        except FieldError as err:
            return _error(HTTPStatus.BAD_REQUEST, err.message, err.field)
        start, end = meter_bounds(now, settings)
        return self.json({"start": start.isoformat(), "end": end.isoformat()})


class SettingsView(_View):
    """The panel's settings: accent color, the provider's meter reading day, weekend bars."""

    url = f"{API_BASE}/settings"
    name = f"api:{DOMAIN}:settings"

    async def patch(self, request: web.Request) -> web.Response:
        checked = self._check(request)
        if isinstance(checked, web.Response):
            return checked
        hass, entry = checked
        try:
            updated = clean_settings(await self._body(request), settings(entry))
        except FieldError as err:
            return _error(HTTPStatus.BAD_REQUEST, err.message, err.field)
        # Only the settings change: no device or meter to sync.
        hass.config_entries.async_update_entry(entry, options={**entry.options, CONF_SETTINGS: updated})
        return self.json({"settings": updated})
