"""Changing only a meter's name or entity ID: updated in place, no reload and no recount."""

from unittest.mock import patch

import custom_components.magnolia_energy.sensor as sensor_module
from test_integration import _client, setup  # noqa: F401 - the fixture

from homeassistant.helpers import entity_registry as er


async def test_name_or_entity_id_change_updates_in_place(hass, hass_client, hass_admin_user, setup):  # noqa: F811
    _entry, device, _ = setup
    client = await _client(hass, hass_client, hass_admin_user)
    source = (await (await client.post("/api/magnolia_energy/sources", json={"device_id": device.id, "entity_id": "sensor.fridge_energy"})).json())["source"]
    meter = (await (await client.post("/api/magnolia_energy/meters", json={"source_id": source["id"], "name": "Bill", "object_id": "fridge_bill", "period": "monthly", "reset_day": 1, "backfill": False})).json())["meter"]
    await hass.async_block_till_done()
    hass.states.async_set("sensor.fridge_energy", "102.5", {"device_class": "energy", "unit_of_measurement": "kWh", "state_class": "total_increasing"})
    await hass.async_block_till_done()
    assert float(hass.states.get("sensor.fridge_bill").state) == 2.5

    recounts = []

    async def spy(*args):
        recounts.append(args)

    with (
        patch.object(sensor_module, "async_energy_since", spy),
        patch.object(hass.config_entries, "async_reload") as reload,
    ):
        resp = await client.patch(f"/api/magnolia_energy/meters/{meter['id']}", json={"name": "Hydro", "object_id": "fridge_bill", "period": "monthly", "reset_day": 1})
        assert resp.status == 200
        await hass.async_block_till_done()
        assert hass.states.get("sensor.fridge_bill").attributes["friendly_name"].endswith("Hydro")

        resp = await client.patch(f"/api/magnolia_energy/meters/{meter['id']}", json={"name": "Hydro", "object_id": "fridge_hydro", "period": "monthly", "reset_day": 1})
        assert resp.status == 200
        assert (await resp.json())["meter"]["entity_id"] == "sensor.fridge_hydro"
        await hass.async_block_till_done()

        assert recounts == []
        reload.assert_not_called()
    assert hass.states.get("sensor.fridge_bill") is None
    assert float(hass.states.get("sensor.fridge_hydro").state) == 2.5
    assert er.async_get(hass).async_get("sensor.fridge_hydro").unique_id == f"meter_{meter['id']}"
