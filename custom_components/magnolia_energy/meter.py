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
    "cal": 4.184 / 3.6e6,
    "kcal": 4.184 / 3.6e3,
    "Mcal": 4.184 / 3.6,
    "Gcal": 4.184e3 / 3.6,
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

    With net=True (a source that goes down as well as up), drops are taken off
    the total. Nothing tells a drop from a reset then, except the source's
    `last_reset` (`stamp`): when it changes, the new reading is added whole, as
    Home Assistant's statistics do.

    With delta=True, each reading is the energy since the one before, and is
    added as it is; one below zero only counts with net=True. A reading equal to
    the last one with the same `stamp` is the same one again (after a restart,
    or when only another attribute changed) and is skipped.
    """

    def __init__(self, unit: str | None, value: float = 0.0, last: float | None = None,
                 last_unit: str | None = None, resets: bool = True,
                 net: bool = False, delta: bool = False, last_stamp: str | None = None) -> None:
        self.unit = unit
        self.resets = resets
        self.net = net
        self.delta = delta
        self.value = value
        # The last source reading, in the source's unit then.
        self.last = last
        self.last_unit = last_unit
        # The source's last_reset with that reading, if it has one.
        self.last_stamp = last_stamp

    def _keep(self, number: float, unit: str | None, stamp: str | None) -> None:
        self.last, self.last_unit = number, unit
        if stamp is not None:
            self.last_stamp = stamp

    def prime(self, value: Any, unit: str | None, stamp: str | None = None) -> None:
        """Take a reading as the starting point, without adding it."""
        number = reading(value)
        if number is None:
            return
        if self.unit is None:
            self.unit = unit
        self._keep(number, unit, stamp)

    def forget(self) -> None:
        """Drop the last reading: the source, or how it counts, changed."""
        self.last = self.last_unit = self.last_stamp = None

    def feed(self, value: Any, unit: str | None, stamp: str | None = None) -> bool:
        """Add a source reading; True when the total changed."""
        number = reading(value)
        if number is None:
            return False
        if self.unit is None:
            self.unit = unit
        last = self.last
        if last is not None and self.last_unit != unit:
            last = convert(last, self.last_unit, unit)
        restamped = None not in (stamp, self.last_stamp) and stamp != self.last_stamp
        if self.delta:
            if number == last and not restamped:
                return False
            delta = number
        elif last is None:
            delta = 0.0
        elif self.net:
            delta = number if restamped else number - last
        elif number >= last:
            delta = number - last
        elif self.resets and number < RESET_BELOW * last:
            delta = number
        else:
            return False
        self._keep(number, unit, stamp)
        if delta == 0 or (delta < 0 and not self.net):
            return False
        self.value += convert(delta, unit, self.unit)
        return True

    def reset(self) -> float:
        """Start a new cycle at zero; returns the finished cycle's total."""
        finished, self.value = self.value, 0.0
        return finished
