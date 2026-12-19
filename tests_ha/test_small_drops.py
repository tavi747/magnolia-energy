"""Small drops of the source are not resets, and totals they inflated are corrected once."""

from datetime import datetime

import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry, mock_restore_cache_with_extra_data

from homeassistant.core import State
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util

DOMAIN = "magnolia_energy"
ENERGY = {"device_class": "energy", "unit_of_measurement": "kWh", "state_class": "total_increasing"}


async def _restored_meter(hass, freezer, value, source="320.5", **extra):
    """A daily meter restored with `value`; the recorder has 5 kWh for today up to 320.0 kWh."""
    from homeassistant.components.recorder.statistics import async_import_statistics
    from pytest_homeassistant_custom_component.components.recorder.common import async_wait_recording_done

    await hass.config.async_set_time_zone("America/Toronto")
    tz = dt_util.get_default_time_zone()
    freezer.move_to(datetime(2026, 12, 19, 15, 10, tzinfo=tz))
    async_import_statistics(
        hass,
        {"has_mean": False, "has_sum": True, "name": None, "source": "recorder", "statistic_id": "sensor.ac_energy",
         "unit_of_measurement": "kWh", "mean_type": 0, "unit_class": "energy"},
        [
            {"start": datetime(2026, 12, 18, 23, tzinfo=tz), "state": 315.0, "sum": 100.0},
            {"start": datetime(2026, 12, 19, 14, tzinfo=tz), "state": 320.0, "sum": 105.0},
        ],
    )
    await async_wait_recording_done(hass)
    hass.states.async_set("sensor.ac_energy", source, ENERGY)
    stored = {"value": value, "unit": "kWh", "last": 320.4, "last_unit": "kWh", "source_entity": "sensor.ac_energy",
              "cycle_start": datetime(2026, 12, 19, tzinfo=tz).isoformat(), "last_cycle": 9.1, **extra}
    mock_restore_cache_with_extra_data(hass, [(State("sensor.ac_plug_today", str(value)), stored)])
    assert await async_setup_component(hass, "http", {})
    entry = MockConfigEntry(domain=DOMAIN, title="Magnolia Energy", options={
        "sources": [{"id": "s1", "device_id": None, "entity_id": "sensor.ac_energy"}],
        "meters": [{"id": "m1", "source_id": "s1", "name": "Today", "period": "daily"}],
    })
    entry.add_to_hass(hass)
    from homeassistant.helpers import entity_registry as er

    er.async_get(hass).async_get_or_create(
        "sensor", DOMAIN, "meter_m1", suggested_object_id="ac_plug_today", config_entry=entry
    )
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    await async_wait_recording_done(hass)
    await hass.async_block_till_done()
    return entry


def _total(hass):
    return float(hass.states.get("sensor.ac_plug_today").state)


async def test_an_inflated_total_is_corrected_once(recorder_mock, hass, freezer, enable_custom_integrations):
    entry = await _restored_meter(hass, freezer, 325.4)
    # 5 kWh in the statistics and 0.5 since.
    assert _total(hass) == pytest.approx(5.5)
    assert hass.states.get("sensor.ac_plug_today").attributes["last_cycle"] == pytest.approx(9.1)

    # It counts on from there, and a small drop adds nothing.
    for reading, total in (("320.6", 5.6), ("320.5998", 5.6), ("320.6", 5.6), ("320.8", 5.8)):
        hass.states.async_set("sensor.ac_energy", reading, ENERGY)
        await hass.async_block_till_done()
        assert _total(hass) == pytest.approx(total)

    # A real reset is still counted, and the total survives a reload as it is.
    hass.states.async_set("sensor.ac_energy", "0.3", ENERGY)
    await hass.async_block_till_done()
    assert _total(hass) == pytest.approx(6.1)
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert _total(hass) == pytest.approx(6.1)


async def test_the_correction_works_before_the_source_is_back(recorder_mock, hass, freezer, enable_custom_integrations):
    """Right after a start the source may be unavailable: its last reading is used."""
    await _restored_meter(hass, freezer, 325.4, source="unavailable")
    assert _total(hass) == pytest.approx(5.4)
    hass.states.async_set("sensor.ac_energy", "320.6", ENERGY)
    await hass.async_block_till_done()
    assert _total(hass) == pytest.approx(5.6)


async def test_a_total_below_the_statistics_is_kept(recorder_mock, hass, freezer, enable_custom_integrations):
    """A meter set to start at zero has counted less than the recorder has."""
    await _restored_meter(hass, freezer, 2.0)
    assert _total(hass) == pytest.approx(2.1)


async def test_a_checked_total_is_not_compared_again(recorder_mock, hass, freezer, enable_custom_integrations):
    await _restored_meter(hass, freezer, 50.0, drops_checked=True)
    hass.states.async_set("sensor.ac_energy", "320.6", ENERGY)
    await hass.async_block_till_done()
    assert _total(hass) == pytest.approx(50.2)
