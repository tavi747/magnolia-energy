"""Validation of the meters and sources saved in the entry options.

Kept free of Home Assistant imports so the logic is easy to test.
"""

from __future__ import annotations

from collections.abc import Callable
from datetime import date
import re
from typing import Any
import unicodedata

from .const import (
    MAX_CUSTOM_DAYS,
    MAX_CUSTOM_MONTHS,
    MAX_NAME_LENGTH,
    MAX_OBJECT_ID_LENGTH,
    MAX_RESET_DAY,
    MIN_CUSTOM_DAYS,
    MIN_CUSTOM_MONTHS,
    MIN_RESET_DAY,
    PERIOD_CUSTOM,
    PERIOD_DAILY,
    PERIOD_MONTHLY,
    PERIODS,
)

# Home Assistant's rule for the part after "sensor.": lowercase letters,
# digits and single underscores, not at the start or end.
OBJECT_ID_RE = re.compile(r"^(?!_)(?!.*__)[a-z0-9_]+(?<!_)$")
HEX_COLOR_RE = re.compile(r"^#[0-9a-f]{6}$")

# The panel's settings, and their values before anything is picked.
DEFAULT_SETTINGS: dict[str, Any] = {"accent_color": None, "reading_day": None, "weekend_bars": True}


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
    if len(object_id) > MAX_OBJECT_ID_LENGTH:
        raise FieldError("object_id", f"Use at most {MAX_OBJECT_ID_LENGTH} characters.")
    if not OBJECT_ID_RE.match(object_id):
        raise FieldError(
            "object_id",
            "Use lowercase letters, digits and single underscores, not at the start or end.",
        )
    return object_id


# Default entity IDs: sensor.me_{type}_{room}_{device}, "me" for Magnolia Energy.
DEFAULT_ID_PREFIX = "me"
DEFAULT_ID_TYPES: dict[str, str] = {
    PERIOD_DAILY: "energy_daily",
    PERIOD_MONTHLY: "energy_monthly",
    PERIOD_CUSTOM: "energy_custom",
}


def slugify(value: Any) -> str:
    """Lowercase letters and digits joined by single underscores ("Café Nord" -> "cafe_nord")."""
    text = unicodedata.normalize("NFKD", str(value or "")).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")


def _without_room(device: str, room: str) -> str:
    """The device's slug without the room's name at its start or end.

    Home Assistant device names often carry the room ("Bedroom North AC"), and
    the room is already in the ID.
    """
    if not room or device == room:
        return device
    if device.startswith(room + "_"):
        return device[len(room) + 1:]
    if device.endswith("_" + room):
        return device[: -len(room) - 1]
    return device


def default_object_id(
    period: str, room: str | None, device: str | None, taken: Callable[[str], bool] = lambda _: False
) -> str:
    """The default object ID of a meter: me_{type}_{room}_{device}.

    Parts are joined by underscores; an empty room or device is left out, and a
    device named like its room is given once. When the ID is taken, the first
    free one of _2, _3, ... is added.
    """
    room_slug = slugify(room)
    device_slug = _without_room(slugify(device), room_slug)
    if device_slug == room_slug:
        device_slug = ""
    parts = [DEFAULT_ID_PREFIX, DEFAULT_ID_TYPES.get(period, DEFAULT_ID_TYPES[PERIOD_MONTHLY]), room_slug, device_slug]
    # Room is left for a number.
    base = "_".join(part for part in parts if part)[: MAX_OBJECT_ID_LENGTH - 8].rstrip("_")
    object_id, number = base, 2
    while taken(object_id):
        object_id, number = f"{base}_{number}", number + 1
    return object_id


def plan_default_ids(
    items: list[tuple[str, str, str, str | None, str | None]],
    taken_by_others: Callable[[str], bool] = lambda _: False,
) -> dict[str, str]:
    """The default object ID of each meter, for resetting them all at once.

    items: (meter id, current object ID, period, room, device), in a stable order.
    taken_by_others: whether an entity that is not one of these meters has the ID.
    The meters' own IDs are free for each other, since they all move together.
    A meter that already has its default (or a numbered one of it that no other
    meter of the batch claims) keeps it, so a reset run twice changes nothing.
    Returns meter id -> new object ID, for every item.
    """
    assigned: set[str] = set()
    result: dict[str, str] = {}

    def base(period: str, room: str | None, device: str | None) -> str:
        return default_object_id(period, room, device, taken_by_others)

    # First the meters already on their unnumbered default: they keep it.
    for meter_id, current, period, room, device in items:
        if current == base(period, room, device) and current not in assigned:
            result[meter_id] = current
            assigned.add(current)
    for meter_id, current, period, room, device in items:
        if meter_id in result:
            continue
        new = default_object_id(period, room, device, lambda o: o in assigned or taken_by_others(o))
        # The unnumbered default is not free: a numbered one it already has is kept.
        stem = default_object_id(period, room, device)
        numbered = re.fullmatch(re.escape(stem) + r"_([2-9]|[1-9][0-9]+)", current or "")
        if new != stem and numbered and current not in assigned and not taken_by_others(current):
            new = current
        result[meter_id] = new
        assigned.add(new)
    return result


# How the meter's source counts, and what holds until it is changed:
# source_resets: it can start again from zero (a reset), as in Home Assistant's
#   utility meter "periodically resetting". Not used by net and delta meters.
# source_net: it goes down as well as up ("net consumption").
# source_delta: each reading is the energy since the one before ("delta values").
SOURCE_FLAGS: dict[str, bool] = {"source_resets": True, "source_net": False, "source_delta": False}


def clean_source_flags(data: dict[str, Any], current: dict[str, Any] | None = None) -> dict[str, bool]:
    """The source flags of a meter, with those given in `data` changed."""
    result = {}
    for key, default in SOURCE_FLAGS.items():
        value = data[key] if key in data else (current or {}).get(key, default)
        if not isinstance(value, bool):
            raise FieldError(key, "Pick on or off.")
        result[key] = value
    return result


def clean_period(data: dict[str, Any], today: date) -> dict[str, Any]:
    """The period settings of a meter: period, and reset_day, or start_date
    with every_days or every_months.

    every_unit ("days" or "months") says which of the two counts when both are
    given; it is not saved, since only one of them is.
    """
    period = data.get("period")
    if period not in PERIODS:
        raise FieldError("period", "Choose daily, monthly or custom.")
    result: dict[str, Any] = {"period": period}
    if period == PERIOD_MONTHLY:
        result["reset_day"] = _int(data, "reset_day", MIN_RESET_DAY, MAX_RESET_DAY, "The reset day")
    elif period == PERIOD_CUSTOM:
        unit = data.get("every_unit") or ("months" if data.get("every_months") is not None else "days")
        if unit == "months":
            result["every_months"] = _int(
                data, "every_months", MIN_CUSTOM_MONTHS, MAX_CUSTOM_MONTHS, "The number of months"
            )
        elif unit == "days":
            result["every_days"] = _int(data, "every_days", MIN_CUSTOM_DAYS, MAX_CUSTOM_DAYS, "The number of days")
        else:
            raise FieldError("every_unit", "Choose days or months.")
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
    weekend_bars: true to draw the bars of Saturdays and Sundays in another color.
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
    if "weekend_bars" in data:
        if not isinstance(data["weekend_bars"], bool):
            raise FieldError("weekend_bars", "Pick on or off.")
        result["weekend_bars"] = data["weekend_bars"]
    return result
