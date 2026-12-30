"""Constants for the Magnolia Energy integration.

Kept free of Home Assistant imports, so the pure logic modules and their tests
can use them.
"""

from __future__ import annotations

from typing import Final

DOMAIN: Final = "magnolia_energy"
TITLE: Final = "Magnolia Energy"
MANUFACTURER: Final = "Magnolia Energy"
MODEL: Final = "Energy meters"

# Sidebar panel.
PANEL_URL_PATH: Final = "magnolia-energy"
PANEL_TITLE: Final = "Magnolia Energy"
PANEL_ICON: Final = "mdi:meter-electric"
PANEL_ELEMENT: Final = "magnolia-energy-panel"
STATIC_BASE_URL: Final = "/magnolia_energy_static"
API_BASE: Final = "/api/magnolia_energy"

# Entry options: the picked devices (or energy sensors), and their meters.
CONF_SOURCES: Final = "sources"
CONF_METERS: Final = "meters"
# Entry option: the panel's settings (accent color, provider meter reading day, weekend bars).
CONF_SETTINGS: Final = "settings"

# Meter periods.
PERIOD_DAILY: Final = "daily"
PERIOD_MONTHLY: Final = "monthly"
PERIOD_CUSTOM: Final = "custom"
PERIODS: Final = (PERIOD_DAILY, PERIOD_MONTHLY, PERIOD_CUSTOM)

# A monthly meter resets on this day of the month at the latest, so every
# month, February included, has the reset day.
MIN_RESET_DAY: Final = 1
MAX_RESET_DAY: Final = 28
# A custom meter resets every N days,
MIN_CUSTOM_DAYS: Final = 1
MAX_CUSTOM_DAYS: Final = 366
# or every N months.
MIN_CUSTOM_MONTHS: Final = 1
MAX_CUSTOM_MONTHS: Final = 12

MAX_NAME_LENGTH: Final = 100
# Home Assistant's limit for an entity ID (255), without "sensor.".
MAX_OBJECT_ID_LENGTH: Final = 248

# Sent after the sources or meters changed: the sensor platform adds, updates
# and removes its meter entities to match.
SIGNAL_SYNC: Final = f"{DOMAIN}_sync"
# Sent with the old and the new entity ID when a source's sensor is renamed.
SIGNAL_SOURCE_RENAMED: Final = f"{DOMAIN}_source_renamed"
