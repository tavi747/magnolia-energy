"""A meter's running total, fed with the readings of a cumulative energy sensor.

Kept free of Home Assistant imports so the logic is easy to test.
"""

from __future__ import annotations

import math
from typing import Any

# How many kWh one unit is.
UNIT_KWH: dict[str, float] = {
    "mWh": 1e-6,
    "Wh": 1e-3,
    "kWh": 1.0,
    "MWh": 1e3,
    "GWh": 1e6,
    "TWh": 1e9,
    "J": 1 / 3.6e6,
    "kJ": 1 / 3.6e3,
    "MJ": 1 / 3.6,
    "GJ": 1e3 / 3.6,
}
ENERGY_UNITS = frozenset(UNIT_KWH)

# A reading below this share of the last one is a reset; a smaller drop is the
# source correcting itself. The same limit as Home Assistant's statistics.
RESET_BELOW = 0.9


def reading(value: Any) -> float | None:
    """A sensor state as a number, or None (unavailable, unknown, not a number)."""
    if value is None or isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def convert(value: float, from_unit: str | None, to_unit: str | None) -> float:
    """Convert an energy value; unknown or missing units are left as they are."""
    if from_unit == to_unit or from_unit not in UNIT_KWH or to_unit not in UNIT_KWH:
        return value
    return value * UNIT_KWH[from_unit] / UNIT_KWH[to_unit]


class Accumulator:
    """The energy used in the current cycle, in the meter's unit.

    Feed it every reading of the source sensor. Each increase is added. A
    large drop means the source started again from zero (a reset, or a new
    device), so the new reading is added whole. A small drop (rounding, or an
    older reading restored after a restart) is not a reset: it is skipped, and
    counting goes on once the source is past its highest reading again.

    With resets=False (a source that never starts again from zero), every
    drop is skipped that way, like Home Assistant's utility meter with
    "periodically resetting" off.
    """

    def __init__(self, unit: str | None, value: float = 0.0, last: float | None = None,
                 last_unit: str | None = None, resets: bool = True) -> None:
        self.unit = unit
        self.resets = resets
        self.value = value
        # The last source reading, in the source's unit then.
        self.last = last
        self.last_unit = last_unit

    def feed(self, value: Any, unit: str | None) -> bool:
        """Add a source reading; True when the total changed."""
        number = reading(value)
        if number is None:
            return False
        if self.unit is None:
            self.unit = unit
        last = self.last
        if last is not None and self.last_unit != unit:
            last = convert(last, self.last_unit, unit)
        if last is not None and number < last and (not self.resets or number >= RESET_BELOW * last):
            return False
        self.last, self.last_unit = number, unit
        if last is None:
            return False
        delta = number - last if number >= last else number
        if delta <= 0:
            return False
        self.value += convert(delta, unit, self.unit)
        return True

    def reset(self) -> float:
        """Start a new cycle at zero; returns the finished cycle's total."""
        finished, self.value = self.value, 0.0
        return finished
