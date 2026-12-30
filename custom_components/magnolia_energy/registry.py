"""Sources, meters and the devices and entities that show them.

The hub entry's options hold the picked sources (a device with its energy
sensor, or an energy sensor alone) and their meters. A source shows up as a
device of this integration once it has a meter, with its meters as sensors.
"""

from __future__ import annotations

import re
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers import area_registry as ar, device_registry as dr, entity_registry as er
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.util import slugify

from .const import CONF_METERS, CONF_SETTINGS, CONF_SOURCES, DOMAIN, MANUFACTURER, MODEL, SIGNAL_SOURCE_RENAMED, SIGNAL_SYNC
from .model import clean_settings, default_object_id, plan_default_ids


def sources(entry: ConfigEntry) -> list[dict[str, Any]]:
    return list(entry.options.get(CONF_SOURCES, []))


def meters(entry: ConfigEntry) -> list[dict[str, Any]]:
    return list(entry.options.get(CONF_METERS, []))


def settings(entry: ConfigEntry) -> dict[str, Any]:
    """The panel's settings, with a value for each of them."""
    return clean_settings({}, dict(entry.options.get(CONF_SETTINGS) or {}))


def meter_unique_id(meter_id: str) -> str:
    return f"meter_{meter_id}"


def meter_entity_id(hass: HomeAssistant, meter_id: str) -> str | None:
    return er.async_get(hass).async_get_entity_id("sensor", DOMAIN, meter_unique_id(meter_id))


@callback
def source_info(hass: HomeAssistant, entry: ConfigEntry, source: dict[str, Any]) -> dict[str, Any]:
    """The source's name and area, read live from the registries.

    While its device or sensor is missing (gone, or not loaded yet after a
    start), it keeps the name its meters' device has.
    """
    dev_reg = dr.async_get(hass)
    ent_reg = er.async_get(hass)
    entity_id = source.get("entity_id")
    entity = ent_reg.async_get(entity_id) if entity_id else None
    device = dev_reg.async_get(source["device_id"]) if source.get("device_id") else None
    if device is None and entity is not None and entity.device_id:
        entity_device = dev_reg.async_get(entity.device_id)
    else:
        entity_device = None

    if device is not None:
        name = device.name_by_user or device.name
        area_id = device.area_id
    else:
        state = hass.states.get(entity_id) if entity_id else None
        if state is not None and state.attributes.get("restored"):
            state = None  # Written at a start, before the sensor is loaded: its name is not whole.
        ours = source_device(hass, entry, source["id"])
        name = None
        if not source.get("device_id"):
            name = state and state.attributes.get("friendly_name")
        name = name or (ours and ours.name) or _registry_name(entity, entity_device) or entity_id
        area_id = (entity and entity.area_id) or (entity_device and entity_device.area_id)
    return {
        "name": source.get("name") or name or entity_id or "Energy",
        "area_id": area_id,
        "device_missing": bool(source.get("device_id")) and device is None,
    }


def _registry_name(entity: er.RegistryEntry | None, device: dr.DeviceEntry | None) -> str | None:
    """A sensor's full name from the registries: many only give the part after the device's."""
    if entity is None:
        return None
    name = entity.name or entity.original_name
    if entity.has_entity_name and not entity.name and device is not None:
        return " ".join(part for part in (device.name_by_user or device.name, name) if part) or None
    return name


def _latin(name: str | None) -> str | None:
    """The name with its other letters turned into Latin ones, as Home Assistant does in entity IDs."""
    if name is None or name.isascii():
        return name

    def convert(word: re.Match[str]) -> str:
        if word[0].isascii():
            return word[0]
        slug = slugify(word[0])
        return "" if slug == "unknown" else slug  # Nothing to convert, such as an emoji.

    return re.sub(r"\S+", convert, name)


def entity_id_taken(hass: HomeAssistant, entity_id: str, own: str | None = None) -> bool:
    """Whether another entity has this ID, in the registry or as a state."""
    return entity_id != own and bool(er.async_get(hass).async_get(entity_id) or hass.states.get(entity_id))


@callback
def source_device(hass: HomeAssistant, entry: ConfigEntry, source_id: str) -> dr.DeviceEntry | None:
    """The device of this integration that shows the source's meters, if it has any."""
    identifier = (DOMAIN, source_id)
    devices = dr.async_entries_for_config_entry(dr.async_get(hass), entry.entry_id)
    return next((device for device in devices if identifier in device.identifiers), None)


@callback
def source_room(hass: HomeAssistant, entry: ConfigEntry, source: dict[str, Any]) -> str | None:
    """The name of the source's area: its meters' device's area once it has one."""
    device = source_device(hass, entry, source["id"])
    area_id = (device and device.area_id) or source_info(hass, entry, source)["area_id"]
    area = ar.async_get(hass).async_get_area(area_id) if area_id else None
    return area.name if area else None


@callback
def default_meter_object_id(
    hass: HomeAssistant, entry: ConfigEntry, source: dict[str, Any], period: str, own: str | None = None
) -> str:
    """The default object ID of a meter of this source: me_{type}_{room}_{device}.

    `own` is the meter's current entity ID, which does not count as taken.
    """
    return default_object_id(
        period,
        _latin(source_room(hass, entry, source)),
        _latin(source_info(hass, entry, source)["name"]),
        lambda object_id: entity_id_taken(hass, f"sensor.{object_id}", own),
    )


@callback
def plan_entity_id_reset(hass: HomeAssistant, entry: ConfigEntry) -> list[dict[str, Any]]:
    """The meters whose entity ID differs from their default, with old and new IDs.

    All meters move together, so they can take each other's IDs.
    """
    by_id = {source["id"]: source for source in sources(entry)}
    found: list[tuple[dict[str, Any], dict[str, Any], str]] = []
    for meter in meters(entry):
        source = by_id.get(meter["source_id"])
        entity_id = meter_entity_id(hass, meter["id"])
        if source is not None and entity_id:
            found.append((meter, source, entity_id))
    own = {entity_id for _, _, entity_id in found}
    items = []
    names: dict[str, str] = {}
    for meter, source, entity_id in found:
        info = source_info(hass, entry, source)
        names[meter["id"]] = info["name"]
        room = source_room(hass, entry, source)
        items.append((meter["id"], entity_id.removeprefix("sensor."), meter["period"], _latin(room), _latin(info["name"])))
    plan = plan_default_ids(
        items,
        lambda object_id: f"sensor.{object_id}" not in own and entity_id_taken(hass, f"sensor.{object_id}"),
    )
    return [
        {
            "meter_id": meter["id"],
            "name": meter["name"],
            "source_name": names[meter["id"]],
            "old": entity_id,
            "new": f"sensor.{plan[meter['id']]}",
        }
        for meter, _, entity_id in found
        if f"sensor.{plan[meter['id']]}" != entity_id
    ]


@callback
def async_reset_entity_ids(hass: HomeAssistant, entry: ConfigEntry) -> list[dict[str, Any]]:
    """Rename every meter whose entity ID differs from its default; returns the changes.

    A rename waits until its new ID is free; meters that would swap IDs go
    through a temporary ID first.
    """
    ent_reg = er.async_get(hass)
    changes = plan_entity_id_reset(hass, entry)
    pending = {change["meter_id"]: change["new"] for change in changes}
    while pending:
        moved = False
        for meter_id, new in list(pending.items()):
            if ent_reg.async_get(new) is None:
                ent_reg.async_update_entity(meter_entity_id(hass, meter_id), new_entity_id=new)
                del pending[meter_id]
                moved = True
        if not moved:
            # A cycle: move one meter aside to free its ID.
            meter_id = next(iter(pending))
            ent_reg.async_update_entity(
                meter_entity_id(hass, meter_id), new_entity_id=f"sensor.me_renaming_{meter_id}"
            )
    return changes


@callback
def async_apply(
    hass: HomeAssistant,
    entry: ConfigEntry,
    options: dict[str, Any],
    object_ids: dict[str, str] | None = None,
) -> None:
    """Save new options and bring the devices and entities in line with them.

    `object_ids` gives new meters their entity IDs (sensor.<object_id>).
    """
    hass.config_entries.async_update_entry(entry, options=options)
    async_sync(hass, entry, object_ids)


@callback
def async_follow_renames(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Keep the sources on their sensors when those get another entity ID."""

    @callback
    def _updated(event: Event[er.EventEntityRegistryUpdatedData]) -> None:
        old, new = event.data.get("old_entity_id"), event.data["entity_id"]
        if not old or not any(source["entity_id"] == old for source in sources(entry)):
            return
        # The meters first: for them this is not another sensor, and counting goes on.
        async_dispatcher_send(hass, SIGNAL_SOURCE_RENAMED, old, new)
        renamed = [{**s, "entity_id": new} if s["entity_id"] == old else s for s in sources(entry)]
        async_apply(hass, entry, {**entry.options, CONF_SOURCES: renamed})

    entry.async_on_unload(hass.bus.async_listen(er.EVENT_ENTITY_REGISTRY_UPDATED, _updated))


@callback
def async_sync(
    hass: HomeAssistant, entry: ConfigEntry, object_ids: dict[str, str] | None = None
) -> None:
    """Create or remove the devices and meter entities to match the options."""
    dev_reg = dr.async_get(hass)
    ent_reg = er.async_get(hass)
    all_meters = meters(entry)
    with_meters = {meter["source_id"] for meter in all_meters}

    device_ids: dict[str, str] = {}
    for source in sources(entry):
        if source["id"] not in with_meters:
            continue
        is_new = source_device(hass, entry, source["id"]) is None
        info = source_info(hass, entry, source)
        device = dev_reg.async_get_or_create(
            config_entry_id=entry.entry_id,
            identifiers={(DOMAIN, source["id"])},
            name=info["name"],
            manufacturer=MANUFACTURER,
            model=MODEL,
        )
        # The area is set only when the device is first created, so a change
        # made in Home Assistant is never overwritten.
        if is_new and info["area_id"]:
            device = dev_reg.async_update_device(device.id, area_id=info["area_id"]) or device
        device_ids[source["id"]] = device.id

    for device in dr.async_entries_for_config_entry(dev_reg, entry.entry_id):
        if not any(ident[0] == DOMAIN and ident[1] in device_ids for ident in device.identifiers):
            dev_reg.async_remove_device(device.id)

    wanted: set[str] = set()
    for meter in all_meters:
        unique_id = meter_unique_id(meter["id"])
        wanted.add(unique_id)
        device_id = device_ids.get(meter["source_id"])
        entity_id = ent_reg.async_get_entity_id("sensor", DOMAIN, unique_id)
        if entity_id is None:
            entity = ent_reg.async_get_or_create(
                "sensor",
                DOMAIN,
                unique_id,
                suggested_object_id=(object_ids or {}).get(meter["id"]),
                config_entry=entry,
                device_id=device_id,
                has_entity_name=True,
                original_name=meter["name"],
            )
            # The entity ID is the user's choice: never a "_2" suffix added.
            wanted_id = f"sensor.{object_ids[meter['id']]}" if meter["id"] in (object_ids or {}) else None
            if wanted_id and entity.entity_id != wanted_id and ent_reg.async_get(wanted_id) is None:
                ent_reg.async_update_entity(entity.entity_id, new_entity_id=wanted_id)
        elif ent_reg.async_get(entity_id).device_id != device_id:
            ent_reg.async_update_entity(entity_id, device_id=device_id)

    for entity in er.async_entries_for_config_entry(ent_reg, entry.entry_id):
        if entity.domain == "sensor" and entity.unique_id not in wanted:
            ent_reg.async_remove(entity.entity_id)

    async_dispatcher_send(hass, SIGNAL_SYNC)
