"""Renamed, replaced and late sensors, names, and counting the start of a cycle."""

from datetime import datetime, timedelta

import pytest
from pytest_homeassistant_custom_component.common import async_fire_time_changed
from test_integration import DOMAIN, ENERGY, _client, setup  # noqa: F401 - the fixture

from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.util import dt as dt_util

API = "/api/magnolia_energy"
METER = "sensor.mm"


async def _add(hass, client, source, **meter):
    resp = await client.post(f"{API}/sources", json=source)
    assert resp.status == 200, await resp.text()
    source = (await resp.json())["source"]
    body = {"source_id": source["id"], "name": "M", "period": "daily", "object_id": "mm", "backfill": False, **meter}
    resp = await client.post(f"{API}/meters", json=body)
    assert resp.status == 200, await resp.text()
    await hass.async_block_till_done()
    return source, (await resp.json())["meter"]


async def _read(hass, entity_id, value):
    hass.states.async_set(entity_id, value, ENERGY)
    await hass.async_block_till_done()
    return float(hass.states.get(METER).state)


async def test_a_renamed_sensor_is_followed(hass, hass_client, hass_admin_user, setup):  # noqa: F811
    entry, device, _ = setup
    client = await _client(hass, hass_client, hass_admin_user)
    await _add(hass, client, {"device_id": device.id, "entity_id": "sensor.fridge_energy"})
    assert await _read(hass, "sensor.fridge_energy", "101") == pytest.approx(1)

    er.async_get(hass).async_update_entity("sensor.fridge_energy", new_entity_id="sensor.kitchen_fridge")
    hass.states.async_remove("sensor.fridge_energy")
    # Nothing used around the rename is lost.
    assert await _read(hass, "sensor.kitchen_fridge", "110") == pytest.approx(10)
    assert entry.options["sources"][0]["entity_id"] == "sensor.kitchen_fridge"
    assert hass.states.get(METER).attributes["source_entity"] == "sensor.kitchen_fridge"

    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert await _read(hass, "sensor.kitchen_fridge", "111") == pytest.approx(11)


async def test_the_sensor_of_a_removed_device_can_be_changed(hass, hass_client, hass_admin_user, setup):  # noqa: F811
    _entry, device, _ = setup
    client = await _client(hass, hass_client, hass_admin_user)
    source, _ = await _add(hass, client, {"device_id": device.id, "entity_id": "sensor.fridge_energy"})
    await _read(hass, "sensor.fridge_energy", "102")
    dr.async_get(hass).async_remove_device(device.id)
    await hass.async_block_till_done()
    hass.states.async_set("sensor.new_plug", "5", ENERGY)
    resp = await client.patch(f"{API}/sources/{source['id']}", json={"entity_id": "sensor.new_plug"})
    assert resp.status == 200, await resp.text()
    await hass.async_block_till_done()
    assert await _read(hass, "sensor.new_plug", "6") == pytest.approx(3)
    # It keeps the name of the device that is gone.
    assert hass.states.get(METER).attributes["friendly_name"] == "Fridge plug M"
    # A new source still needs a device that exists, and well-formed fields.
    for bad in ({"device_id": device.id, "entity_id": "sensor.new_plug"}, {"entity_id": ["x"]},
                {"device_id": ["x"], "entity_id": "sensor.new_plug"}):
        assert (await client.post(f"{API}/sources", json=bad)).status == 400


async def test_a_sensor_that_loads_late_keeps_its_name(hass, hass_client, hass_admin_user, setup):  # noqa: F811
    entry, _, _ = setup
    oven = {**ENERGY, "friendly_name": "Oven"}
    hass.states.async_set("sensor.oven_energy", "5", oven)
    client = await _client(hass, hass_client, hass_admin_user)
    await _add(hass, client, {"entity_id": "sensor.oven_energy"})
    assert hass.states.get(METER).attributes["friendly_name"] == "Oven M"
    hass.states.async_remove("sensor.oven_energy")
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert hass.states.get(METER).attributes["friendly_name"] == "Oven M"


async def test_names_of_sensors_and_ids(hass, hass_client, hass_admin_user, setup):  # noqa: F811
    entry, device, _ = setup
    client = await _client(hass, hass_client, hass_admin_user)
    er.async_get(hass).async_get_or_create(
        "sensor", "test", "washer", suggested_object_id="washer_energy", device_id=device.id,
        has_entity_name=True, original_name="Energy",
    )
    hass.states.async_set("sensor.washer_energy", "5", {**ENERGY, "friendly_name": "Fridge plug Energy"})
    await client.post(f"{API}/sources", json={"entity_id": "sensor.washer_energy"})
    state = await (await client.get(f"{API}/state")).json()
    assert state["sources"][0]["name"] == "Fridge plug Energy"

    from custom_components.magnolia_energy.registry import default_meter_object_id

    for name, expected in (("Køkken", "kokken"), ("Straße", "strasse"), ("Холодильник", "kholodilnik"),
                           ("Tavi's Küche", "tavi_s_kuche"), ("💡 Lamp", "lamp")):
        entity_id = f"sensor.s{abs(hash(name))}"
        hass.states.async_set(entity_id, "1", {**ENERGY, "friendly_name": name})
        source = {"id": "x", "device_id": None, "entity_id": entity_id}
        assert default_meter_object_id(hass, entry, source, "daily") == f"me_energy_daily_{expected}"


async def test_a_batterys_charge_is_not_offered(hass, hass_client, hass_admin_user, setup):  # noqa: F811
    client = await _client(hass, hass_client, hass_admin_user)
    unit = {"unit_of_measurement": "kWh"}
    hass.states.async_set("sensor.battery", "5", {**unit, "device_class": "energy_storage"})
    hass.states.async_set("sensor.unclassed", "5", unit)
    state = await (await client.get(f"{API}/state")).json()
    ids = {e["entity_id"] for e in state["energy_entities"]}
    assert "sensor.battery" not in ids and "sensor.unclassed" in ids


async def test_last_cycle_and_counted_from(hass, hass_client, hass_admin_user, setup, freezer):  # noqa: F811
    entry, device, _ = setup
    tz = dt_util.get_default_time_zone()
    freezer.move_to(datetime(2026, 12, 12, 15, tzinfo=tz))
    client = await _client(hass, hass_client, hass_admin_user)
    _, meter = await _add(hass, client, {"device_id": device.id, "entity_id": "sensor.fridge_energy"}, period="monthly", reset_day=13)
    # Started at zero partway: it counts from now, also after a reload.
    assert hass.states.get(METER).attributes["counted_from"].startswith("2026-12-12T15:00")
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert hass.states.get(METER).attributes["counted_from"].startswith("2026-12-12T15:00")
    await _read(hass, "sensor.fridge_energy", "400")

    freezer.move_to(datetime(2026, 12, 13, 0, 0, 1, tzinfo=tz))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    attrs = hass.states.get(METER).attributes
    assert attrs["last_cycle"] == pytest.approx(300) and attrs["counted_from"] == attrs["cycle_start"]

    client = await _client(hass, hass_client, hass_admin_user)
    for body, last in (({"name": "Bill"}, 300), ({"period": "daily"}, None)):
        assert (await client.patch(f"{API}/meters/{meter['id']}", json=body)).status == 200
        await hass.async_block_till_done()
        assert hass.states.get(METER).attributes["last_cycle"] == last


async def test_a_custom_length_replaces_the_other_and_disabled_shows(hass, hass_client, hass_admin_user, setup):  # noqa: F811
    _entry, device, _ = setup
    client = await _client(hass, hass_client, hass_admin_user)
    _, meter = await _add(hass, client, {"device_id": device.id, "entity_id": "sensor.fridge_energy"}, period="custom", every_months=3)
    assert meter["disabled"] is False
    changed = (await (await client.patch(f"{API}/meters/{meter['id']}", json={"every_days": 5})).json())["meter"]
    assert changed["every_days"] == 5 and "every_months" not in changed
    er.async_get(hass).async_update_entity(METER, disabled_by=er.RegistryEntryDisabler.USER)
    state = await (await client.get(f"{API}/state")).json()
    assert state["sources"][0]["meters"][0]["disabled"] is True


async def _import(hass, entity_id, rows):
    from homeassistant.components.recorder.statistics import async_import_statistics
    from pytest_homeassistant_custom_component.components.recorder.common import async_wait_recording_done

    async_import_statistics(
        hass,
        {"has_mean": False, "has_sum": True, "name": None, "source": "recorder", "statistic_id": entity_id,
         "unit_of_measurement": "kWh", "mean_type": 0, "unit_class": "energy"},
        [{"start": start, "state": state, "sum": total} for start, state, total in rows],
    )
    await async_wait_recording_done(hass)


async def test_a_half_hour_time_zone(recorder_mock, hass, freezer, enable_custom_integrations):
    from custom_components.magnolia_energy.stats import async_energy_since

    await hass.config.async_set_time_zone("Asia/Kolkata")
    tz = dt_util.get_default_time_zone()
    freezer.move_to(datetime(2026, 12, 12, 15, 30, tzinfo=tz))
    first = datetime(2026, 12, 11, 12, tzinfo=dt_util.UTC)
    # 1 kWh an hour, up to 15:30.
    await _import(hass, "sensor.a", [(first + timedelta(hours=i), 100.0 + i, float(i)) for i in range(22)])
    hass.states.async_set("sensor.a", "121", ENERGY)
    assert await async_energy_since(hass, "sensor.a", datetime(2026, 12, 12, tzinfo=tz)) == pytest.approx(15.5)


async def test_a_reset_since_the_statistics(recorder_mock, hass, freezer, enable_custom_integrations):
    from custom_components.magnolia_energy.stats import async_energy_since

    await hass.config.async_set_time_zone("America/Toronto")
    tz = dt_util.get_default_time_zone()
    freezer.move_to(datetime(2026, 12, 12, 15, 10, tzinfo=tz))
    await _import(hass, "sensor.a", [(datetime(2026, 12, 11, 23, tzinfo=tz), 300.0, 0.0),
                                    (datetime(2026, 12, 12, 14, tzinfo=tz), 310.0, 10.0)])
    hass.states.async_set("sensor.a", "2", ENERGY)
    start = datetime(2026, 12, 12, tzinfo=tz)
    assert await async_energy_since(hass, "sensor.a", start) == pytest.approx(12)
    assert await async_energy_since(hass, "sensor.a", start, resets=False) == pytest.approx(10)
    # A small drop is not a reset.
    hass.states.async_set("sensor.a", "309", ENERGY)
    assert await async_energy_since(hass, "sensor.a", start) == pytest.approx(10)


async def test_a_shorter_cycle_just_after_midnight(recorder_mock, hass, hass_client, hass_admin_user, setup, freezer):  # noqa: F811
    from pytest_homeassistant_custom_component.components.recorder.common import async_wait_recording_done

    _entry, device, _ = setup
    tz = dt_util.get_default_time_zone()
    freezer.move_to(datetime(2026, 12, 13, 0, 2, tzinfo=tz))
    await _import(hass, "sensor.fridge_energy", [(datetime(2026, 12, 12, 22, tzinfo=tz), 100.0, 5.0)])
    client = await _client(hass, hass_client, hass_admin_user)
    _, meter = await _add(hass, client, {"device_id": device.id, "entity_id": "sensor.fridge_energy"}, period="monthly", reset_day=1)
    assert await _read(hass, "sensor.fridge_energy", "290") == pytest.approx(190)
    assert (await client.patch(f"{API}/meters/{meter['id']}", json={"period": "daily"})).status == 200
    await hass.async_block_till_done()
    await async_wait_recording_done(hass)
    await hass.async_block_till_done()
    assert float(hass.states.get(METER).state) == 0
    assert await _read(hass, "sensor.fridge_energy", "290.5") == pytest.approx(0.5)
