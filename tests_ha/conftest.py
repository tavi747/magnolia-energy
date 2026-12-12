"""Integration tests in a real Home Assistant (pytest-homeassistant-custom-component).

Run: pip install pytest-homeassistant-custom-component && python -m pytest tests_ha
"""

from pathlib import Path

import pytest

pytest_plugins = ["pytest_homeassistant_custom_component"]


@pytest.fixture(autouse=True, scope="session")
def _our_custom_components():
    """The plugin's own custom_components package is imported first: add ours to it."""
    import custom_components  # noqa: PLC0415

    ours = str(Path(__file__).resolve().parents[1] / "custom_components")
    if ours not in custom_components.__path__:
        custom_components.__path__.append(ours)
