"""Validation of the meters and sources saved in the entry options.

Kept free of Home Assistant imports so the logic is easy to test.
"""

from __future__ import annotations

from datetime import date
import re
from typing import Any

from .const import (
    MAX_CUSTOM_DAYS,
    MAX_NAME_LENGTH,
    MAX_RESET_DAY,
    MIN_CUSTOM_DAYS,
    MIN_RESET_DAY,
    PERIOD_CUSTOM,
    PERIOD_MONTHLY,
    PERIODS,
)

# Home Assistant's rule for the part after "sensor.": lowercase letters,
# digits and single underscores, not at the start or end.
OBJECT_ID_RE = re.compile(r"^(?!_)(?!.*__)[a-z0-9_]+(?<!_)$")
HEX_COLOR_RE = re.compile(r"^#[0-9a-f]{6}$")

# The panel's settings, and their values before anything is picked.
DEFAULT_SETTINGS: dict[str, Any] = {"accent_color": None, "reading_day": None}


class FieldError(ValueError):
    """A field of a request is invalid."""

    def __init__(self, field: str, message: str) -> None:
        super().__init__(message)
        self.field = field
        self.message = message


def _int(data: dict[str, Any], key: str, low: int, high: int, label: str) -> int:
    value = data.get(key)
    if isinstance(value, bool):
        value = None
    if isinstance(value, str) and value.strip().lstrip("-").isdigit():
        value = int(value)
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    if not isinstance(value, int) or not low <= value <= high:
        raise FieldError(key, f"{label} must be a whole number from {low} to {high}.")
    return value


def clean_name(value: Any) -> str:
    """A meter name: required, trimmed."""
    name = value.strip() if isinstance(value, str) else ""
    if not name:
        raise FieldError("name", "Enter a name.")
    if len(name) > MAX_NAME_LENGTH:
        raise FieldError("name", f"Use at most {MAX_NAME_LENGTH} characters.")
    return name


def clean_object_id(value: Any) -> str:
    """The part of the entity ID after "sensor.", as the user typed it."""
    object_id = value.strip() if isinstance(value, str) else ""
    if object_id.startswith("sensor."):
        object_id = object_id[len("sensor."):]
    if not object_id:
        raise FieldError("object_id", "Enter an entity ID.")
    if not OBJECT_ID_RE.match(object_id):
        raise FieldError(
            "object_id",
            "Use lowercase letters, digits and single underscores, not at the start or end.",
        )
    return object_id


def clean_period(data: dict[str, Any], today: date) -> dict[str, Any]:
    """The period settings of a meter: period, and reset_day or every_days and start_date."""
    period = data.get("period")
    if period not in PERIODS:
        raise FieldError("period", "Choose daily, monthly or custom.")
    result: dict[str, Any] = {"period": period}
    if period == PERIOD_MONTHLY:
        result["reset_day"] = _int(data, "reset_day", MIN_RESET_DAY, MAX_RESET_DAY, "The reset day")
    elif period == PERIOD_CUSTOM:
        result["every_days"] = _int(data, "every_days", MIN_CUSTOM_DAYS, MAX_CUSTOM_DAYS, "The number of days")
        start = data.get("start_date") or today.isoformat()
        try:
            result["start_date"] = date.fromisoformat(str(start)).isoformat()
        except ValueError:
            raise FieldError("start_date", "Enter a date.") from None
    return result


def clean_settings(data: dict[str, Any], current: dict[str, Any]) -> dict[str, Any]:
    """The panel's settings with the fields given in `data` changed.

    accent_color: "#rrggbb", or null for the theme's color.
    reading_day: the day of the month the provider reads the meter (1 to 28),
    or null when not set yet. New monthly meters reset on it.
    """
    result = {**DEFAULT_SETTINGS, **{k: v for k, v in current.items() if k in DEFAULT_SETTINGS}}
    if "accent_color" in data:
        color = data["accent_color"]
        if color in (None, ""):
            result["accent_color"] = None
        else:
            color = color.strip().lower() if isinstance(color, str) else ""
            if not HEX_COLOR_RE.match(color):
                raise FieldError("accent_color", "Pick a color like #03a9f4.")
            result["accent_color"] = color
    if "reading_day" in data:
        if data["reading_day"] in (None, ""):
            result["reading_day"] = None
        else:
            result["reading_day"] = _int(data, "reading_day", MIN_RESET_DAY, MAX_RESET_DAY, "The meter reading day")
    return result
