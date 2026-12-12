"""The Energy meters sidebar panel."""

from __future__ import annotations

import hashlib
from pathlib import Path

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.core import HomeAssistant

from .api import async_register_api
from .const import DOMAIN, PANEL_ELEMENT, PANEL_ICON, PANEL_TITLE, PANEL_URL_PATH, STATIC_BASE_URL

FRONTEND_DIR = Path(__file__).parent / "frontend"


async def async_setup_panel(hass: HomeAssistant) -> None:
    """Serve the panel script, register the API and the sidebar entry."""
    data = hass.data.setdefault(DOMAIN, {})
    # Static paths and HTTP views cannot be unregistered: once per run.
    # Cached by the browser: the script's URL changes with its content (?v=).
    if not data.get("http_registered"):
        await hass.http.async_register_static_paths(
            [StaticPathConfig(STATIC_BASE_URL, str(FRONTEND_DIR), cache_headers=True)]
        )
        async_register_api(hass)
        data["http_registered"] = True

    script = FRONTEND_DIR / f"{PANEL_ELEMENT}.js"
    content = await hass.async_add_executor_job(script.read_bytes)
    version = hashlib.sha1(content).hexdigest()[:10]
    await panel_custom.async_register_panel(
        hass,
        webcomponent_name=PANEL_ELEMENT,
        frontend_url_path=PANEL_URL_PATH,
        sidebar_title=PANEL_TITLE,
        sidebar_icon=PANEL_ICON,
        module_url=f"{STATIC_BASE_URL}/{PANEL_ELEMENT}.js?v={version}",
        require_admin=True,
    )


def async_remove_panel(hass: HomeAssistant) -> None:
    frontend.async_remove_panel(hass, PANEL_URL_PATH)
