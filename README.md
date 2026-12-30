<img src="custom_components/magnolia_energy/brand/icon.png" alt="" width="96" align="right">

# Magnolia Energy

Energy meters for Home Assistant that follow your bill. Pick a device or an energy sensor, then give it meters that count its energy per day, per month from the day your provider reads the meter, or per cycle of your choice. Everything is set up in a panel in the sidebar, with no YAML.

- **A page for each meter**: the total so far, how far the cycle is, what it is on pace for, the last cycle, and a graph.
- **Any energy sensor**: smart plugs, circuits, whole-home meters, sensors that reset, net sensors with solar export, and sensors that report deltas.
- **Starts with your history**: a new meter counts the current cycle from what Home Assistant already recorded.
- **Real sensors**: each meter works in the Energy dashboard, automations and long-term statistics.
- **Works on a phone** as well as on a desktop, in your theme and time format.

<img src="docs/images/meter-page.png" alt="A monthly meter in the dark theme: the rooms, devices and meters in a tree on the left; the total this cycle, how far the cycle is, and a graph of the energy per day">

**Contents:** [Install](#install) · [Quick start](#quick-start) · [Add a device](#add-a-device) · [Add a meter](#add-a-meter) · [The meter page](#the-meter-page) · [Settings](#settings) · [On a phone](#on-a-phone) · [In Home Assistant](#in-home-assistant) · [Development](#development)

## Install

Needs Home Assistant 2026.2 or newer.

**Home Assistant 2026.11 or newer (Marketplace)**

1. Go to **Settings → Marketplace** and select **Add from link**.
2. Enter `https://github.com/tavi747/magnolia-energy` and select **Add**. If it asks for the type, pick the one for integrations.
3. Open the repository's page and select **Install**.

**Older versions, with [HACS](https://hacs.xyz)**

1. In HACS, open the menu at the top right and select **Custom repositories**.
2. Add `https://github.com/tavi747/magnolia-energy` as an integration, then download it.

**By hand**: copy `custom_components/magnolia_energy` into your Home Assistant `config/custom_components` folder.

Then, whichever way you installed it:

1. Restart Home Assistant.
2. Go to **Settings → Devices & services → Add integration → Magnolia Energy**.

**Magnolia Energy** then shows in the sidebar (for administrators).

## Quick start

1. Select the gear and set your **provider meter reading day**, so monthly meters follow your bill.
2. Select **Add device** and pick what to measure.
3. Select **Add meter**, give it a name such as "This month", and save. Its page opens with the energy used since the cycle began.

## Add a device

Select **Add device** and pick either of these:

- **A device.** If it has one energy sensor, its meters count that sensor. If it has several, you pick one. If it has none, you pick any energy sensor in Home Assistant, for example the smart plug or circuit that powers it.
- **An energy sensor** on its own, without a device.

<img src="docs/images/add-device.png" alt="The Add device page: the devices in Home Assistant by area, each with its number of energy sensors">

An energy sensor is any sensor with the energy device class, or with an energy unit (Wh, kWh, MWh, J, cal, …) and no device class, like the ones the Energy dashboard uses. Most count up; for one that also goes down or reports deltas, see [Add a meter](#add-a-meter).

If a device has no energy sensor, search for the one that measures it:

<img src="docs/images/add-device-no-sensor.png" alt="Adding a water heater that has no energy sensor: pick the sensor of the circuit that powers it" width="600">

The list in the panel groups the devices by area, with each device's meters under it. The area is the device's area in Home Assistant (for an energy sensor alone, the sensor's area). Select an area's name, or the arrow next to a device, to fold it; the panel remembers what you folded.

A device's page shows the sensor it counts and all its meters, each with its total and how far its cycle is. **Change** picks another energy sensor: the meters keep their totals and count the new one from then on. This also works when the device was replaced or removed from Home Assistant. When you rename the energy sensor in Home Assistant, its meters follow it.

<img src="docs/images/device-page.png" alt="The page of a fridge with three meters: today, this month and this season, each with its total and a progress bar">

## Add a meter

On a device's page, select **Add meter**. A name is all you must enter (and the reset day, until you set your provider meter reading day); the rest has defaults you can keep.

<img src="docs/images/meter-form.png" alt="The meter form: name, entity ID, reset period and day, the current cycle, and how the sensor counts" width="700">

### When it resets

- **Daily**: at midnight.
- **Monthly**: at midnight on the day of the month you pick, from the 1st to the 28th, so every month has that day (February too). A new meter starts on your provider's meter reading day (see [Settings](#settings)); until you set it, the list's first choice, **Set provider meter reading day…**, takes you there and back.
- **Custom**: every *N* days (1 to 366) or months (1 to 12), counted from a date you pick, for example every 14 days or every 3 months. Counted in months from the 29th to the 31st, a shorter month uses its last day.

The form shows the current cycle and the next reset as you choose:

<img src="docs/images/meter-form-custom.png" alt="A custom meter that resets every 3 months, counted from June 1" width="700">

### How the sensor counts

Most sensors need no change here.

| Option | Default | Turn it on for |
|---|---|---|
| **Net consumption** | Off | A sensor that goes down as well as up, such as grid use minus solar export. A drop is taken off the total, which can go below zero. |
| **Delta values** | Off | A sensor that gives the energy since its last reading instead of a running total. Each reading is added. |
| **The energy sensor can reset** | On | A sensor that starts again from 0, after a reboot or each day, like most smart plugs. A drop to a much lower reading counts as a new start, and the new reading is added. |
| **Count from the start of the current cycle** | On | Starting with the energy the sensor recorded since the cycle began, from Home Assistant's statistics. Turned off, the meter starts at 0. |

- With **The energy sensor can reset** turned off, every drop is ignored and counting goes on once the sensor is past its last reading again, which protects against a sensor that briefly reports a low value. It is the same as "periodically resetting" in Home Assistant's utility meter. It is not shown for net consumption and delta values.
- A meter of delta values always starts at 0, unless its sensor has a `last_reset` attribute: without it, Home Assistant's statistics can't add up the sensor's readings.

The exact rules are under [How a meter counts](#how-a-meter-counts).

### Name and entity ID

The meter shows as "*device* *name*" in Home Assistant. Its default entity ID is `sensor.me_{type}_{room}_{device}`, for example `sensor.me_energy_daily_bedroom_north_ac`:

- `me` for Magnolia Energy;
- the type, from how it resets: `energy_daily`, `energy_monthly` or `energy_custom`;
- the room (the device's area), left out when it has none;
- the device's name, without the room when the name already has it ("Bedroom North AC" in Bedroom North gives `ac`).

Names in other alphabets are turned into Latin letters.

When another entity has that ID, `_2`, `_3`, … is added. You can type your own ID instead; one that another entity uses is refused. The two buttons on the right of the field reset it to the default and copy it.

### Change or delete a meter

You can change a meter later with **Edit** on its page (name, entity ID, period, how its sensor counts), and the next reset follows the new settings. Its total so far is kept, except when the current cycle now starts at another time, or you turn net consumption or delta values on or off: the cycle is then counted again from Home Assistant's statistics, when it has them. The **last cycle** is cleared when the type or length of the cycle changes. Changing the period or name never renames the entity. If you change its ID, Home Assistant moves its history to the new ID; dashboards and automations that use the old one need updating.

Deleting a meter removes its entity; its recorded history stays in Home Assistant.

## The meter page

- **Total this cycle**, and since when: the start of the cycle, or later in the first cycle of a meter that started at 0. The average and the pace use the same start.
- **How far the cycle is**: day *X* of *Y* (hours for a daily meter), and when it resets next.
- **Average per day** (per hour for a daily meter), **on pace for** the cycle at the current rate, and the **last cycle**'s total.
- **A graph** of the energy per hour (daily meters), per day (cycles up to 62 days) or per week, from the cycle's first day (longer cycles), from the energy sensor's recorded statistics (for delta values without a `last_reset`, from the meter's own). The part of the cycle still to come is shaded.

A daily meter shows the energy per hour:

<img src="docs/images/meter-bars.png" alt="A daily meter: the energy per hour so far today as bars, and when it resets next, at 00:00">

Switch between **Graph** (a curve; hover a point for its value), **Bars** and **Table** (the same numbers as a list); the panel remembers your choice. In bars per day, weekends have their own shade:

<img src="docs/images/meter-weekend.png" alt="The energy per day of a monthly meter as bars, with Saturdays and Sundays in another shade" width="700">

<img src="docs/images/meter-table.png" alt="The energy per day of a two-week meter as a table" width="700">

With net consumption, a day that gave back more than it used hangs below the zero line:

<img src="docs/images/meter-net.png" alt="A net meter of a home with solar panels: bars above zero on some days and below zero on others">

## Settings

Select the gear next to the panel's name:

- **Accent color**: your theme's color, one of a few presets, or any color you pick. Buttons, bars and the graph use it.
- **Provider meter reading day**: the day of the month your provider reads the meter (1st to 28th). New monthly meters reset on it; meters you already have keep their own day.
- **Color weekend bars differently** (on by default): in a graph of energy per day, Saturdays and Sundays get their own shade.
- **Reset all entity IDs**: gives every meter its default entity ID.

They are kept by the integration, so every browser shows the same.

<img src="docs/images/settings.png" alt="The settings, with a green accent color picked: accent color, provider meter reading day, weekend bars and entity IDs">

**Reset all entity IDs** lists each rename first, and changes nothing until you confirm. Meters already on their default are left out.

<img src="docs/images/reset-entity-ids.png" alt="The list of renames, old and new entity ID of each meter, with Cancel and Rename 2 meters" width="700">

## On a phone

The list and the pages take turns, with a back button.

<img src="docs/images/phone-list.png" alt="The list of devices and meters on a phone" width="320"> <img src="docs/images/phone-meter.png" alt="A monthly meter on a phone" width="320">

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
| `counted_from` | Since when the total counts: the start of the cycle, or later in the first cycle of a meter that started at 0 |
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
node scripts/readme_screenshots.mjs                     # takes this README's screenshots again
```

Versioning and releases: see [CLAUDE.md](CLAUDE.md).
