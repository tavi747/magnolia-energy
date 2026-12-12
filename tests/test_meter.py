"""The meter's running total."""

import pytest

from custom_components.magnolia_energy.meter import Accumulator, convert


def test_first_reading_is_the_baseline():
    acc = Accumulator("kWh")
    assert acc.feed("100.0", "kWh") is False
    assert acc.value == 0
    assert acc.feed("101.5", "kWh") is True
    assert acc.value == pytest.approx(1.5)


def test_unavailable_and_unknown_are_skipped():
    acc = Accumulator("kWh", last=10, last_unit="kWh")
    for state in ("unavailable", "unknown", None, "nan"):
        assert acc.feed(state, "kWh") is False
    acc.feed("12", "kWh")
    assert acc.value == pytest.approx(2)


def test_a_source_reset_adds_the_new_reading():
    acc = Accumulator("kWh", last=500, last_unit="kWh")
    acc.feed("0.4", "kWh")
    assert acc.value == pytest.approx(0.4)
    acc.feed("1.0", "kWh")
    assert acc.value == pytest.approx(1.0)


def test_units_are_converted_to_the_meters_unit():
    acc = Accumulator("kWh", last=1000, last_unit="Wh")
    acc.feed("2500", "Wh")
    assert acc.value == pytest.approx(1.5)
    # The source switched to kWh: its last reading is converted first.
    acc.feed("3.0", "kWh")
    assert acc.value == pytest.approx(2.0)


def test_the_meter_takes_the_sources_unit_when_it_has_none():
    acc = Accumulator(None)
    acc.feed("5", "Wh")
    acc.feed("7", "Wh")
    assert (acc.unit, acc.value) == ("Wh", 2)


def test_reset_returns_the_finished_cycle():
    acc = Accumulator("kWh", value=3.25, last=10, last_unit="kWh")
    assert acc.reset() == 3.25
    assert acc.value == 0
    acc.feed("11", "kWh")
    assert acc.value == 1


def test_convert_leaves_unknown_units_alone():
    assert convert(5, "kWh", "Wh") == 5000
    assert convert(5, "kWh", "kWh") == 5
    assert convert(5, "furlongs", "kWh") == 5
