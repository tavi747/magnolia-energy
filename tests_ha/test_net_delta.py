"""Net and delta sources, and cycles of several months, in a real Home Assistant."""

from datetime import datetime

import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed

from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util

DOMAIN = "magnolia_energy"
SOURCE = "sensor.grid"
METER = "sensor.grid_plug_meter"
ENERGY = {"device_class": "energy", "unit_of_measurement": "kWh", "state_class": "total"}


async def _setup(hass, **meter):
    await hass.config.async_set_time_zone("America/Toronto")
    assert await async_setup_component(hass, "http", {})
    entry = MockConfigEntry(domain=DOMAIN, title="Magnolia Energy", options={
        "sources": [{"id": "s1", "device_id": None, "entity_id": SOURCE}],
        "meters": [{"id": "m1", "source_id": "s1", "name": "Meter", "period": "daily", **meter}],
    })
    entry.add_to_hass(hass)
    from homeassistant.helpers import entity_registry as er

    er.async_get(hass).async_get_or_create(
        "sensor", DOMAIN, "meter_m1", suggested_object_id=METER.removeprefix("sensor."), config_entry=entry
    )
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def _read(hass, value, **attrs):
    hass.states.async_set(SOURCE, value, {**ENERGY, **attrs})
    await hass.async_block_till_done()
    return float(hass.states.get(METER).state)


def _change(hass, entry, **meter):
    from custom_components.magnolia_energy.registry import async_apply

    [current] = entry.options["meters"]
    async_apply(hass, entry, {**entry.options, "meters": [{**current, **meter}]})


async def test_a_net_meter_goes_down(hass, freezer, enable_custom_integrations):
    freezer.move_to(datetime(2026, 12, 19, 15, tzinfo=dt_util.get_time_zone("America/Toronto")))
    hass.states.async_set(SOURCE, "100", ENERGY)
    entry = await _setup(hass, source_net=True)
    assert await _read(hass, "102") == pytest.approx(2)
    assert await _read(hass, "99") == pytest.approx(-1)
    st = hass.states.get(METER)
    # Home Assistant's statistics need both to follow a total that drops.
    assert st.attributes["state_class"] == "total"
    assert st.attributes["last_reset"].startswith("2026-12-19T00:00:00")

    # Kept over a reload, with the sensor's last reading.
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert await _read(hass, "98.5") == pytest.approx(-1.5)

    freezer.move_to(datetime(2026, 12, 20, 0, 0, 1, tzinfo=dt_util.get_default_time_zone()))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    st = hass.states.get(METER)
    assert float(st.state) == 0 and st.attributes["last_cycle"] == pytest.approx(-1.5)
    assert st.attributes["last_reset"].startswith("2026-12-20T00:00:00")


async def test_a_delta_meter_adds_readings_once(hass, enable_custom_integrations):
    hass.states.async_set(SOURCE, "0.4", ENERGY)
    entry = await _setup(hass, source_delta=True)
    # The reading from before the meter is not its own.
    assert float(hass.states.get(METER).state) == 0
    assert await _read(hass, "0.3") == pytest.approx(0.3)
    # Only another attribute changed, or the same reading came back.
    assert await _read(hass, "0.3", rssi=-60) == pytest.approx(0.3)
    assert await _read(hass, "unavailable") == pytest.approx(0.3)
    assert await _read(hass, "0.3") == pytest.approx(0.3)
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert float(hass.states.get(METER).state) == pytest.approx(0.3)
    assert await _read(hass, "0.5") == pytest.approx(0.8)
    st = hass.states.get(METER)
    assert st.attributes["state_class"] == "total_increasing" and "last_reset" not in st.attributes


async def test_turning_net_on_and_off_keeps_the_total(hass, enable_custom_integrations):
    """Without statistics to count again from."""
    hass.states.async_set(SOURCE, "100", ENERGY)
    entry = await _setup(hass)
    assert await _read(hass, "102") == pytest.approx(2)
    _change(hass, entry, source_net=True)
    await hass.async_block_till_done()
    assert hass.states.get(METER).attributes["state_class"] == "total"
    assert await _read(hass, "101") == pytest.approx(1)
    _change(hass, entry, source_net=False)
    await hass.async_block_till_done()
    assert hass.states.get(METER).attributes["state_class"] == "total_increasing"
    assert await _read(hass, "100.5") == pytest.approx(1)


async def test_every_three_months(hass, freezer, enable_custom_integrations):
    freezer.move_to(datetime(2026, 12, 19, 15, tzinfo=dt_util.get_time_zone("America/Toronto")))
    hass.states.async_set(SOURCE, "100", ENERGY)
    await _setup(hass, period="custom", every_months=3, start_date="2026-11-10")
    st = hass.states.get(METER)
    assert st.attributes["every_months"] == 3 and "every_days" not in st.attributes
    assert st.attributes["cycle_start"].startswith("2026-11-10T00:00:00")
    assert st.attributes["next_reset"].startswith("2027-02-10T00:00:00")


async def _statistics(hass, freezer, rows):
    from homeassistant.components.recorder.statistics import async_import_statistics
    from pytest_homeassistant_custom_component.components.recorder.common import async_wait_recording_done

    await hass.config.async_set_time_zone("America/Toronto")
    tz = dt_util.get_default_time_zone()
    freezer.move_to(datetime(2026, 12, 19, 15, 10, tzinfo=tz))
    async_import_statistics(
        hass,
        {"has_mean": False, "has_sum": True, "name": None, "source": "recorder", "statistic_id": SOURCE,
         "unit_of_measurement": "kWh", "mean_type": 0, "unit_class": "energy"},
        [{"start": datetime(2026, 12, *at, tzinfo=tz), "state": state, "sum": total} for at, state, total in rows],
    )
    await async_wait_recording_done(hass)
    return async_wait_recording_done


async def _backfilled(hass, wait, **meter):
    from custom_components.magnolia_energy.sensor import pending_backfills

    pending_backfills(hass).add("m1")
    entry = await _setup(hass, **meter)
    await wait(hass)
    await hass.async_block_till_done()
    return entry, float(hass.states.get(METER).state)


async def test_a_net_meter_starts_below_zero(recorder_mock, hass, freezer, enable_custom_integrations):
    wait = await _statistics(hass, freezer, [((18, 23), 100.0, 50.0), ((19, 14), 97.0, 47.0)])
    hass.states.async_set(SOURCE, "96.5", ENERGY)
    # 3 kWh less in the statistics, and 0.5 since.
    _, total = await _backfilled(hass, wait, source_net=True)
    assert total == pytest.approx(-3.5)


async def test_turning_net_on_counts_the_cycle_again(recorder_mock, hass, freezer, enable_custom_integrations):
    wait = await _statistics(hass, freezer, [((18, 23), 100.0, 50.0), ((19, 14), 97.0, 47.0)])
    hass.states.async_set(SOURCE, "97", ENERGY)
    entry = await _setup(hass)
    assert await _read(hass, "50") == pytest.approx(50)  # taken for a reset
    _change(hass, entry, source_net=True)
    await wait(hass)
    await hass.async_block_till_done()
    assert float(hass.states.get(METER).state) == pytest.approx(-50)


@pytest.mark.parametrize(("stamp", "expected"), [("2026-12-19T15:05:00-05:00", 5.4), (None, 0)])
async def test_a_delta_meter_starts_from_statistics_only_with_last_reset(
    recorder_mock, hass, freezer, enable_custom_integrations, stamp, expected
):
    wait = await _statistics(hass, freezer, [((18, 23), 0.3, 50.0), ((19, 14), 0.2, 55.0)])
    hass.states.async_set(SOURCE, "0.4", {**ENERGY, **({"last_reset": stamp} if stamp else {})})
    _, total = await _backfilled(hass, wait, source_delta=True)
    assert total == pytest.approx(expected)
