<img src="custom_components/magnolia_energy/brand/icon.png" alt="" width="96" align="right">

# Magnolia Energy

A Home Assistant custom integration for energy meters. Pick a device (or an energy sensor), then add meters to it that count its energy per day, per month from the day your bill starts, or per cycle of your choice. Each meter is a sensor of its own, with a page that shows the total so far, how far the cycle is, and a graph.

<img src="docs/images/meter-page.png" alt="A monthly meter in the dark theme: the rooms, devices and meters in a tree on the left; the total this cycle, how far the cycle is, and a graph of the energy per day">

## Install

1. Copy `custom_components/magnolia_energy` into your Home Assistant `config/custom_components` folder (or add this repository to HACS as a custom integration).
2. Restart Home Assistant.
3. **Settings → Devices & services → Add integration → Magnolia Energy.**

**Magnolia Energy** then shows in the sidebar (for administrators).

## Add a device

Select **Add device** and pick either of these:

- **A device.** If it has one energy sensor, its meters count that sensor. If it has several, you pick one. If it has none, you pick any energy sensor in Home Assistant, for example the smart plug or circuit that powers it.
- **An energy sensor** on its own, without a device.

An energy sensor is any sensor with the energy device class or an energy unit (Wh, kWh, MWh, J, …) that counts up, like the ones the Energy dashboard uses.

<img src="docs/images/add-device-no-sensor.png" alt="Adding a water heater that has no energy sensor: pick the sensor of the circuit that powers it" width="600">

The list in the panel groups the devices by area, with each device's meters under it. The area is the device's area in Home Assistant (for an energy sensor alone, the sensor's area). Select an area's name, or the arrow next to a device, to fold it; the panel remembers what you folded.

## Add a meter

On a device's page, select **Add meter**:

- **Name**, shown as "*device* *name*" in Home Assistant.
- **Entity ID**: `sensor.` and the ID you choose. A new meter gets the default `sensor.me_{type}_{room}_{device}`, for example `sensor.me_energy_daily_bedroom_north_ac`:
  - `me` for Magnolia Energy;
  - the type, from how it resets: `energy_daily`, `energy_monthly` or `energy_custom`;
  - the room (the device's area), left out when it has none;
  - the device's name, without the room when the name already has it ("Bedroom North AC" in Bedroom North gives `ac`).

  When another entity has that ID, `_2`, `_3`, … is added. The two buttons on the right of the field reset it to the default and copy it. An ID that another entity uses is refused.
  Meters you already have keep their entity IDs: changing the period or name never renames them. Reset to default fills in the default ID, and Save renames the entity (Home Assistant moves its history to the new ID; dashboards and automations that use the old one need updating).
  To do it for every meter at once, use **Settings → Entity IDs → Reset all entity IDs**: it lists each rename (old → new ID) and changes nothing until you confirm. Meters already on their default are left out.
- **Resets**:
  - **Daily**: at midnight.
  - **Monthly**: at midnight on the day of the month you pick, from the 1st to the 28th, so every month has that day (February too). A new meter starts on your provider's meter reading day (see [Settings](#settings)); until you set it, the list's first choice, **Set provider meter reading day…**, takes you there and back.
  - **Custom**: every *N* days (1 to 366) or months (1 to 12), counted from a date you pick. Counted in months from the 29th to the 31st, a shorter month uses its last day.
- **Net consumption** (off by default): for a sensor that goes down as well as up, such as grid use minus solar export. A drop is taken off the total, which can go below zero.
- **Delta values** (off by default): for a sensor that gives the energy since its last reading instead of a running total. Each reading is added.
- **The energy sensor can reset** (on by default): for a sensor that starts again from 0, after a reboot or each day, like most smart plugs. A drop to a much lower reading counts as a new start, and the new reading is added. Turned off, every drop is ignored and counting goes on once the sensor is past its last reading again, which protects against a sensor that briefly reports a low value. It is the same as "periodically resetting" in Home Assistant's utility meter. Not shown for net consumption and delta values.
- **Count from the start of the current cycle** (on by default): the meter starts with the energy the sensor recorded since the cycle began, from Home Assistant's statistics. Turned off, the meter starts at 0. A meter of delta values always starts at 0, unless its sensor has a `last_reset` attribute: without it, Home Assistant's statistics can't add up the sensor's readings.

<img src="docs/images/meter-form.png" alt="The meter form: name, entity ID, reset period and day, and the current cycle" width="600">

You can change a meter later (name, entity ID, period, how its sensor counts), and the next reset follows the new settings. Its total so far is kept, except when the current cycle now starts at another time, or you turn net consumption or delta values on or off: the cycle is then counted again from Home Assistant's statistics, when it has them. Deleting a meter removes its entity; its recorded history stays in Home Assistant.

## Settings

Select the gear next to the panel's name:

- **Accent color**: your theme's color, one of a few presets, or any color you pick. Buttons, bars and the graph use it.
- **Provider meter reading day**: the day of the month your provider reads the meter (1st to 28th). New monthly meters reset on it; meters you already have keep their own day.

Both are kept by the integration, so every browser shows the same.

## The meter page

- **Total this cycle**, and since when.
- **How far the cycle is**: day *X* of *Y* (hours for a daily meter), and when it resets next.
- **Average per day** (per hour for a daily meter), **on pace for** the cycle at the current rate, and the **last cycle**'s total.
- **A graph** of the energy per hour (daily meters), per day (cycles up to 62 days) or per week (longer cycles), from the energy sensor's recorded statistics (for delta values without a `last_reset`, from the meter's own). The part of the cycle still to come is shaded. Switch between **Graph** (a curve; hover a point for its value), **Bars** and **Table** (the same numbers as a list); the panel remembers your choice.

<img src="docs/images/meter-bars.png" alt="A daily meter: the energy per hour so far today as bars, and when it resets next, at 00:00">

## In Home Assistant

Each device with at least one meter shows up under **Magnolia Energy** as a device, with its meters as its sensors. The device starts in the area of the device or sensor it counts (change it in Home Assistant if you like). A device whose last meter is deleted is removed.

Each meter is a `sensor` with the energy device class and the `total_increasing` state class (`total` for net consumption), so it works in the Energy dashboard and in long-term statistics. Its attributes:

| Attribute | Meaning |
|---|---|
| `source_entity` | The energy sensor it counts |
| `period` | `daily`, `monthly` or `custom` |
| `reset_day` | Monthly meters: the day of the month it resets |
| `every_days` or `every_months`, `start_date` | Custom meters: the cycle length and the date it counts from |
| `cycle_start`, `next_reset` | The current cycle |
| `last_cycle` | The total of the cycle before |

### How a meter counts

Every increase of the energy sensor is added. If the sensor drops by more than 10% (it was reset, or replaced), its new reading is added in full. A smaller drop (a rounding correction, or an older reading after a restart) is not a reset: the meter waits until the sensor is past its earlier reading. Home Assistant's statistics use the same limit. `unavailable` and `unknown` readings are skipped. Units are converted when the sensor's unit changes. The meter keeps its total across restarts. If a reset came due while Home Assistant was stopped, it happens at start.

With **net consumption**, every drop is taken off the total, however large. The only reset it recognizes is a change of the sensor's `last_reset` attribute, as Home Assistant's statistics do; the new reading is then added in full.

With **delta values**, every new reading is added; one below zero counts only when net consumption is on too. The same reading twice in a row counts once, unless the sensor's `last_reset` changed: nothing else tells a new reading from a repeated one.

## Development

```sh
python -m pytest tests                                  # the cycle, meter and validation logic
pip install pytest-homeassistant-custom-component
python -m pytest -c tests_ha/pytest.ini tests_ha        # the integration in a real Home Assistant
node --test "tests/frontend/*.test.mjs"                 # the panel (needs Playwright with Chromium)
```

Versioning and releases: see [CLAUDE.md](CLAUDE.md).
