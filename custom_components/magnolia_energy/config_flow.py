"""Config flow for Magnolia Energy: one entry, everything else is set up in its panel."""

from __future__ import annotations

from typing import Any

from homeassistant.config_entries import ConfigFlow, ConfigFlowResult

from .const import CONF_METERS, CONF_SOURCES, DOMAIN, TITLE


class MagnoliaEnergyConfigFlow(ConfigFlow, domain=DOMAIN):
    """Add the integration. Devices and meters are added in the Energy meters panel."""

    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is None:
            return self.async_show_form(step_id="user")
        return self.async_create_entry(
            title=TITLE, data={}, options={CONF_SOURCES: [], CONF_METERS: []}
        )
