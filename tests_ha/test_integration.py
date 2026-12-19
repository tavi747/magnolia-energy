"""Sources, meters, entity IDs, counting and resets in a real Home Assistant."""

from datetime import datetime

from freezegun.api import FrozenDateTimeFactory
import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed

from homeassistant.core import HomeAssistant
from homeassistant.helpers import area_registry as ar, device_registry as dr, entity_registry as er
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util

DOMAIN = "magnolia_energy"
ENERGY = {"device_class": "energy", "unit_of_measurement": "kWh", "state_class": "total_increasing"}


@pytest.fixture
async def setup(hass: HomeAssistant, enable_custom_integrations):
    await hass.config.async_set_time_zone("America/Toronto")
    assert await async_setup_component(hass, "http", {})
    plug_entry = MockConfigEntry(domain="test")
    plug_entry.add_to_hass(hass)
    kitchen = ar.async_get(hass).async_create("Kitchen")
    device = dr.async_get(hass).async_get_or_create(
        config_entry_id=plug_entry.entry_id, identifiers={("test", "plug")}, name="Fridge plug"
    )
    dr.async_get(hass).async_update_device(device.id, area_id=kitchen.id)
    er.async_get(hass).async_get_or_create(
        "sensor", "test", "plug_energy", suggested_object_id="fridge_energy", device_id=device.id
    )
    hass.states.async_set("sensor.fridge_energy", "100.0", ENERGY)
    hass.states.async_set("sensor.oven_energy", "5000", {**ENERGY, "unit_of_measurement": "Wh"})
    entry = MockConfigEntry(domain=DOMAIN, title="Magnolia Energy", options={"sources": [], "meters": []})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry, device, kitchen


def _our_device(hass, entry, source):
    """The integration's device for this source, or None."""
    devices = dr.async_entries_for_config_entry(dr.async_get(hass), entry.entry_id)
    return next((d for d in devices if (DOMAIN, source["id"]) in d.identifiers), None)


async def _client(hass, hass_client, hass_admin_user):
    """A client with a token issued now (the clock is moved in these tests)."""
    refresh = await hass.auth.async_create_refresh_token(hass_admin_user, "https://example.com/app")
    return await hass_client(hass.auth.async_create_access_token(refresh))


async def test_device_meter_counts_and_resets(hass, hass_client, hass_admin_user, setup, freezer: FrozenDateTimeFactory):
    entry, device, kitchen = setup
    freezer.move_to(datetime(2026, 12, 12, 15, 0, tzinfo=dt_util.get_default_time_zone()))
    client = await _client(hass, hass_client, hass_admin_user)

    state = await (await client.get("/api/magnolia_energy/state")).json()
    picked = next(d for d in state["devices"] if d["id"] == device.id)
    assert picked["energy"] == ["sensor.fridge_energy"]
    assert {e["entity_id"] for e in state["energy_entities"]} == {"sensor.fridge_energy", "sensor.oven_energy"}

    resp = await client.post("/api/magnolia_energy/sources", json={"device_id": device.id, "entity_id": "sensor.fridge_energy"})
    assert resp.status == 200, await resp.text()
    source = (await resp.json())["source"]
    # No meters yet: no device of ours.
    assert _our_device(hass, entry, source) is None

    bad = await client.post("/api/magnolia_energy/meters", json={"source_id": source["id"], "name": "Monthly", "object_id": "x", "period": "monthly", "reset_day": 29})
    assert bad.status == 400 and (await bad.json())["field"] == "reset_day"

    resp = await client.post(
        "/api/magnolia_energy/meters",
        json={"source_id": source["id"], "name": "Monthly", "object_id": "fridge_monthly", "period": "monthly", "reset_day": 15, "backfill": False},
    )
    assert resp.status == 200, await resp.text()
    meter = (await resp.json())["meter"]
    assert meter["entity_id"] == "sensor.fridge_monthly"
    await hass.async_block_till_done()

    ours = _our_device(hass, entry, source)
    assert ours.name == "Fridge plug" and ours.area_id == kitchen.id
    st = hass.states.get("sensor.fridge_monthly")
    assert st.state == "0.0"
    assert st.attributes["friendly_name"] == "Fridge plug Monthly"
    assert st.attributes["cycle_start"].startswith("2026-11-15T00:00:00")
    assert st.attributes["next_reset"].startswith("2026-12-15T00:00:00")

    hass.states.async_set("sensor.fridge_energy", "101.5", ENERGY)
    await hass.async_block_till_done()
    assert float(hass.states.get("sensor.fridge_monthly").state) == pytest.approx(1.5)

    # Same entity ID again is refused.
    dup = await client.post("/api/magnolia_energy/meters", json={"source_id": source["id"], "name": "D", "object_id": "fridge_monthly", "period": "daily"})
    assert dup.status == 400 and (await dup.json())["field"] == "object_id"

    # Rename the entity and change the reset day: without statistics, the total is kept.
    resp = await client.patch(f"/api/magnolia_energy/meters/{meter['id']}", json={"name": "Bill", "object_id": "fridge_bill", "period": "monthly", "reset_day": 13})
    assert resp.status == 200, await resp.text()
    await hass.async_block_till_done()
    assert hass.states.get("sensor.fridge_monthly") is None
    st = hass.states.get("sensor.fridge_bill")
    assert float(st.state) == pytest.approx(1.5)
    assert st.attributes["friendly_name"] == "Fridge plug Bill"
    assert st.attributes["next_reset"].startswith("2026-12-13T00:00:00")

    # The reset: the total starts again at zero and the last cycle is kept.
    freezer.move_to(datetime(2026, 12, 13, 0, 0, 1, tzinfo=dt_util.get_default_time_zone()))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    st = hass.states.get("sensor.fridge_bill")
    assert float(st.state) == 0
    assert st.attributes["last_cycle"] == pytest.approx(1.5)
    assert st.attributes["next_reset"].startswith("2027-01-13T00:00:00")

    hass.states.async_set("sensor.fridge_energy", "102.0", ENERGY)
    await hass.async_block_till_done()
    assert float(hass.states.get("sensor.fridge_bill").state) == pytest.approx(0.5)
    client = await _client(hass, hass_client, hass_admin_user)

    state = await (await client.get("/api/magnolia_energy/state")).json()
    [src] = state["sources"]
    assert src["name"] == "Fridge plug" and src["area_id"] == kitchen.id
    assert src["meters"][0]["entity_id"] == "sensor.fridge_bill"

    # Deleting the last meter removes our device and the entity.
    resp = await client.delete(f"/api/magnolia_energy/meters/{meter['id']}")
    assert resp.status == 200
    await hass.async_block_till_done()
    assert hass.states.get("sensor.fridge_bill") is None
    assert er.async_get(hass).async_get("sensor.fridge_bill") is None
    assert _our_device(hass, entry, source) is None


async def test_entity_only_source_daily_meter_in_wh(hass, hass_client, setup):
    entry, _device, _kitchen = setup
    client = await hass_client()
    resp = await client.post("/api/magnolia_energy/sources", json={"entity_id": "sensor.oven_energy"})
    source = (await resp.json())["source"]
    again = await client.post("/api/magnolia_energy/sources", json={"entity_id": "sensor.oven_energy"})
    assert again.status == 400
    resp = await client.post("/api/magnolia_energy/meters", json={"source_id": source["id"], "name": "Today", "object_id": "oven_today", "period": "daily"})
    assert resp.status == 200, await resp.text()
    await hass.async_block_till_done()
    hass.states.async_set("sensor.oven_energy", "6250", {**ENERGY, "unit_of_measurement": "Wh"})
    await hass.async_block_till_done()
    st = hass.states.get("sensor.oven_today")
    assert float(st.state) == pytest.approx(1250) and st.attributes["unit_of_measurement"] == "Wh"

    # Removing the source removes its meters.
    await client.delete(f"/api/magnolia_energy/sources/{source['id']}")
    await hass.async_block_till_done()
    assert hass.states.get("sensor.oven_today") is None


async def test_meters_survive_a_reload(hass, hass_client, setup):
    entry, device, _ = setup
    client = await hass_client()
    source = (await (await client.post("/api/magnolia_energy/sources", json={"device_id": device.id, "entity_id": "sensor.fridge_energy"})).json())["source"]
    await client.post("/api/magnolia_energy/meters", json={"source_id": source["id"], "name": "Week", "object_id": "fridge_week", "period": "custom", "every_days": 7})
    await hass.async_block_till_done()
    hass.states.async_set("sensor.fridge_energy", "103", ENERGY)
    await hass.async_block_till_done()
    assert float(hass.states.get("sensor.fridge_week").state) == pytest.approx(3)
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert float(hass.states.get("sensor.fridge_week").state) == pytest.approx(3)
    hass.states.async_set("sensor.fridge_energy", "104", ENERGY)
    await hass.async_block_till_done()
    assert float(hass.states.get("sensor.fridge_week").state) == pytest.approx(4)


async def test_cycle_preview(hass, hass_client, setup):
    client = await hass_client()
    resp = await client.get("/api/magnolia_energy/cycle", params={"period": "monthly", "reset_day": "1"})
    body = await resp.json()
    assert resp.status == 200 and body["start"] < body["end"]
    resp = await client.get("/api/magnolia_energy/cycle", params={"period": "monthly", "reset_day": "30"})
    assert resp.status == 400


async def test_settings_are_kept_with_the_meters(hass, hass_client, setup):
    entry, device, _ = setup
    client = await hass_client()
    state = await (await client.get("/api/magnolia_energy/state")).json()
    assert state["settings"] == {"accent_color": None, "reading_day": None, "weekend_bars": True}

    resp = await client.patch("/api/magnolia_energy/settings", json={"reading_day": 29})
    assert resp.status == 400 and (await resp.json())["field"] == "reading_day"
    resp = await client.patch("/api/magnolia_energy/settings", json={"reading_day": 18})
    assert resp.status == 200, await resp.text()
    resp = await client.patch("/api/magnolia_energy/settings", json={"accent_color": "#EF6C17"})
    assert (await resp.json())["settings"] == {"accent_color": "#ef6c17", "reading_day": 18, "weekend_bars": True}
    resp = await client.patch("/api/magnolia_energy/settings", json={"weekend_bars": False})
    assert (await resp.json())["settings"] == {"accent_color": "#ef6c17", "reading_day": 18, "weekend_bars": False}

    # Adding a meter keeps the settings, and they survive a reload.
    source = (await (await client.post("/api/magnolia_energy/sources", json={"device_id": device.id, "entity_id": "sensor.fridge_energy"})).json())["source"]
    await client.post("/api/magnolia_energy/meters", json={"source_id": source["id"], "name": "Bill", "object_id": "fridge_bill", "period": "monthly", "reset_day": 18})
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    state = await (await client.get("/api/magnolia_energy/state")).json()
    assert state["settings"] == {"accent_color": "#ef6c17", "reading_day": 18, "weekend_bars": False}
    assert state["sources"][0]["meters"][0]["reset_day"] == 18


async def test_new_meter_counts_from_the_cycle_start(recorder_mock, hass, hass_client, hass_admin_user, setup, freezer):
    from homeassistant.components.recorder.statistics import async_import_statistics
    from pytest_homeassistant_custom_component.components.recorder.common import async_wait_recording_done

    _entry, device, _ = setup
    tz = dt_util.get_default_time_zone()
    freezer.move_to(datetime(2026, 12, 12, 15, 10, tzinfo=tz))
    # The fridge used 1 kWh an hour from 10:00 to 15:00 today; the sensor reads 100.5 now.
    start = datetime(2026, 12, 12, 10, tzinfo=tz)
    rows = [
        {"start": start.replace(hour=10 + i), "state": 95.0 + i, "sum": float(i)}
        for i in range(5)
    ]
    rows.insert(0, {"start": start.replace(hour=9), "state": 94.0, "sum": 0.0})
    for r in rows[1:]:
        r["sum"] += 1
    async_import_statistics(
        hass,
        {"has_mean": False, "has_sum": True, "name": None, "source": "recorder", "statistic_id": "sensor.fridge_energy",
         "unit_of_measurement": "kWh", "mean_type": 0, "unit_class": "energy"},
        rows,
    )
    await async_wait_recording_done(hass)
    hass.states.async_set("sensor.fridge_energy", "100.5", ENERGY)
    client = await _client(hass, hass_client, hass_admin_user)
    source = (await (await client.post("/api/magnolia_energy/sources", json={"device_id": device.id, "entity_id": "sensor.fridge_energy"})).json())["source"]
    resp = await client.post("/api/magnolia_energy/meters", json={"source_id": source["id"], "name": "Today", "object_id": "fridge_today", "period": "daily"})
    assert resp.status == 200, await resp.text()
    await hass.async_block_till_done()
    await async_wait_recording_done(hass)
    await hass.async_block_till_done()
    # 5 hours of 1 kWh (10:00-15:00), then 100.5 - 99 since the last hour.
    assert float(hass.states.get("sensor.fridge_today").state) == pytest.approx(6.5)


async def test_moving_the_cycle_start_counts_the_new_cycle(recorder_mock, hass, hass_client, hass_admin_user, setup, freezer):
    """A monthly meter made with reset day 1, then moved to the 24th, counts from the 24th.

    Before, the total from the 1st was kept, so it fell short of the days the panel shows.
    """
    from homeassistant.components.recorder.statistics import async_import_statistics
    from pytest_homeassistant_custom_component.components.recorder.common import async_wait_recording_done

    _entry, device, _ = setup
    tz = dt_util.get_default_time_zone()
    freezer.move_to(datetime(2026, 12, 12, 15, 10, tzinfo=tz))
    # 2 kWh on Nov 26, 3 kWh on Dec 5, 4 kWh today; the sensor reads 100.5 now, 1.5 since the last hour.
    rows = [
        {"start": datetime(2026, 11, 20, 0, tzinfo=tz), "state": 90.0, "sum": 0.0},
        {"start": datetime(2026, 11, 26, 10, tzinfo=tz), "state": 92.0, "sum": 2.0},
        {"start": datetime(2026, 12, 5, 10, tzinfo=tz), "state": 95.0, "sum": 5.0},
        {"start": datetime(2026, 12, 12, 14, tzinfo=tz), "state": 99.0, "sum": 9.0},
    ]
    async_import_statistics(
        hass,
        {"has_mean": False, "has_sum": True, "name": None, "source": "recorder", "statistic_id": "sensor.fridge_energy",
         "unit_of_measurement": "kWh", "mean_type": 0, "unit_class": "energy"},
        rows,
    )
    await async_wait_recording_done(hass)
    hass.states.async_set("sensor.fridge_energy", "100.5", ENERGY)
    client = await _client(hass, hass_client, hass_admin_user)
    source = (await (await client.post("/api/magnolia_energy/sources", json={"device_id": device.id, "entity_id": "sensor.fridge_energy"})).json())["source"]
    resp = await client.post("/api/magnolia_energy/meters", json={"source_id": source["id"], "name": "Bill", "object_id": "fridge_bill", "period": "monthly", "reset_day": 1})
    meter = (await resp.json())["meter"]
    await hass.async_block_till_done()
    await async_wait_recording_done(hass)
    await hass.async_block_till_done()
    assert float(hass.states.get("sensor.fridge_bill").state) == pytest.approx(3 + 4 + 1.5)

    resp = await client.patch(f"/api/magnolia_energy/meters/{meter['id']}", json={"period": "monthly", "reset_day": 24})
    assert resp.status == 200, await resp.text()
    await hass.async_block_till_done()
    await async_wait_recording_done(hass)
    await hass.async_block_till_done()
    st = hass.states.get("sensor.fridge_bill")
    assert st.attributes["cycle_start"].startswith("2026-11-24T00:00:00")
    assert float(st.state) == pytest.approx(2 + 3 + 4 + 1.5)

    # It counts on from there.
    hass.states.async_set("sensor.fridge_energy", "101.0", ENERGY)
    await hass.async_block_till_done()
    assert float(hass.states.get("sensor.fridge_bill").state) == pytest.approx(11.0)

    # A name change alone keeps the total.
    resp = await client.patch(f"/api/magnolia_energy/meters/{meter['id']}", json={"name": "Hydro"})
    await hass.async_block_till_done()
    await async_wait_recording_done(hass)
    await hass.async_block_till_done()
    assert float(hass.states.get("sensor.fridge_bill").state) == pytest.approx(11.0)


async def test_default_entity_ids(hass, hass_client, hass_admin_user, setup):
    """sensor.me_{type}_{room}_{device}: numbered when taken, the meter's own ID not counted."""
    entry, device, kitchen = setup
    client = await _client(hass, hass_client, hass_admin_user)
    resp = await client.post("/api/magnolia_energy/sources", json={"device_id": device.id, "entity_id": "sensor.fridge_energy"})
    source = (await resp.json())["source"]

    async def default(period, meter_id=None):
        query = {"source_id": source["id"], "period": period, **({"meter_id": meter_id} if meter_id else {})}
        resp = await client.get("/api/magnolia_energy/default_object_id", params=query)
        assert resp.status == 200, await resp.text()
        return (await resp.json())["object_id"]

    assert await default("daily") == "me_energy_daily_kitchen_fridge_plug"
    assert await default("monthly") == "me_energy_monthly_kitchen_fridge_plug"
    assert await default("custom") == "me_energy_custom_kitchen_fridge_plug"
    bad = await client.get("/api/magnolia_energy/default_object_id", params={"source_id": source["id"], "period": "weekly"})
    assert bad.status == 400

    # A new meter without an entity ID gets the default one.
    resp = await client.post("/api/magnolia_energy/meters", json={"source_id": source["id"], "name": "Today", "period": "daily", "backfill": False})
    assert resp.status == 200, await resp.text()
    meter = (await resp.json())["meter"]
    assert meter["entity_id"] == "sensor.me_energy_daily_kitchen_fridge_plug"
    await hass.async_block_till_done()

    # Taken by another meter: numbered. Its own ID is free for the meter itself.
    assert await default("daily") == "me_energy_daily_kitchen_fridge_plug_2"
    assert await default("daily", meter["id"]) == "me_energy_daily_kitchen_fridge_plug"

    # The room follows our device's area once it has one.
    garage = ar.async_get(hass).async_create("Garage")
    ours = _our_device(hass, entry, source)
    dr.async_get(hass).async_update_device(ours.id, area_id=garage.id)
    assert await default("monthly") == "me_energy_monthly_garage_fridge_plug"

    # Without an area, the room is left out.
    dr.async_get(hass).async_update_device(ours.id, area_id=None)
    dr.async_get(hass).async_update_device(device.id, area_id=None)
    assert await default("monthly") == "me_energy_monthly_fridge_plug"


async def test_reset_all_entity_ids(hass, hass_client, hass_admin_user, setup):
    """Settings: every meter back to its default ID, listed first, applied on POST."""
    entry, device, kitchen = setup
    client = await _client(hass, hass_client, hass_admin_user)
    resp = await client.post("/api/magnolia_energy/sources", json={"device_id": device.id, "entity_id": "sensor.fridge_energy"})
    source = (await resp.json())["source"]

    async def add(name, period, object_id=None):
        body = {"source_id": source["id"], "name": name, "period": period, "reset_day": 1, "every_days": 7, "backfill": False}
        if object_id:
            body["object_id"] = object_id
        resp = await client.post("/api/magnolia_energy/meters", json=body)
        assert resp.status == 200, await resp.text()
        return (await resp.json())["meter"]

    # Two meters hold each other's defaults, one is custom-named, one is already on its default.
    swap_a = await add("A", "monthly", "me_energy_daily_kitchen_fridge_plug")
    swap_b = await add("B", "daily", "me_energy_monthly_kitchen_fridge_plug")
    named = await add("Bill", "custom", "fridge_bill")
    await hass.async_block_till_done()
    hass.states.async_set("sensor.me_energy_custom_kitchen_fridge_plug", "1")  # another entity holds this default

    resp = await client.get("/api/magnolia_energy/reset_entity_ids")
    assert resp.status == 200, await resp.text()
    changes = {c["meter_id"]: (c["old"], c["new"]) for c in (await resp.json())["changes"]}
    assert changes == {
        swap_a["id"]: ("sensor.me_energy_daily_kitchen_fridge_plug", "sensor.me_energy_monthly_kitchen_fridge_plug"),
        swap_b["id"]: ("sensor.me_energy_monthly_kitchen_fridge_plug", "sensor.me_energy_daily_kitchen_fridge_plug"),
        named["id"]: ("sensor.fridge_bill", "sensor.me_energy_custom_kitchen_fridge_plug_2"),
    }
    # Nothing is renamed by the preview.
    assert er.async_get(hass).async_get_entity_id("sensor", DOMAIN, f"meter_{named['id']}") == "sensor.fridge_bill"

    resp = await client.post("/api/magnolia_energy/reset_entity_ids")
    assert resp.status == 200, await resp.text()
    assert len((await resp.json())["changes"]) == 3
    await hass.async_block_till_done()
    ent_reg = er.async_get(hass)
    for meter_id, (_, new) in changes.items():
        assert ent_reg.async_get_entity_id("sensor", DOMAIN, f"meter_{meter_id}") == new
    assert hass.states.get("sensor.me_energy_custom_kitchen_fridge_plug_2") is not None

    # Already all on their defaults: nothing to do.
    resp = await client.get("/api/magnolia_energy/reset_entity_ids")
    assert (await resp.json())["changes"] == []
