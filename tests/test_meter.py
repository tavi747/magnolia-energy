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


def test_a_small_drop_is_not_a_reset():
    # Seen live: the AC's sensor went back by 0.0002 kWh and 320 kWh were added.
    acc = Accumulator("kWh", value=5.298336, last=320.476156, last_unit="kWh")
    assert acc.feed("320.475968", "kWh") is False
    assert acc.value == pytest.approx(5.298336)
    # Back up to the earlier reading is not new energy; past it is.
    assert acc.feed("320.476156", "kWh") is False
    acc.feed("320.576156", "kWh")
    assert acc.value == pytest.approx(5.398336)


def test_the_reset_limit_is_a_tenth_of_the_last_reading():
    acc = Accumulator("kWh", last=100, last_unit="kWh")
    acc.feed("90", "kWh")
    assert (acc.value, acc.last) == (0, 100)
    acc.feed("89.9", "kWh")
    assert (acc.value, acc.last) == (pytest.approx(89.9), 89.9)


def test_a_small_drop_with_a_unit_change_is_not_a_reset():
    acc = Accumulator("kWh", last=326289.543, last_unit="Wh")
    acc.feed("326.289", "kWh")
    assert acc.value == 0
    acc.feed("326.389543", "kWh")
    assert acc.value == pytest.approx(0.1)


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


def test_a_source_that_does_not_reset_skips_every_drop():
    acc = Accumulator("kWh", value=2.0, last=500, last_unit="kWh", resets=False)
    assert acc.feed("0.4", "kWh") is False
    assert acc.value == pytest.approx(2.0)
    # Counting goes on once the source is past its last reading again.
    assert acc.feed("499", "kWh") is False
    acc.feed("501", "kWh")
    assert acc.value == pytest.approx(3.0)


def test_a_net_source_takes_drops_off_the_total():
    acc = Accumulator("kWh", last=100, last_unit="kWh", net=True)
    acc.feed("101", "kWh")
    acc.feed("100.5", "kWh")
    assert acc.value == pytest.approx(0.5)
    # Below zero, and a drop of more than a tenth: still no reset.
    acc.feed("50", "kWh")
    assert acc.value == pytest.approx(-50)
    acc.feed("-1", "kWh")
    assert acc.value == pytest.approx(-101)


def test_a_net_source_is_reset_when_its_last_reset_changes():
    acc = Accumulator("kWh", net=True)
    acc.prime("8", "kWh", "monday")
    acc.feed("9", "kWh", "monday")
    assert acc.value == pytest.approx(1)
    acc.feed("-0.5", "kWh", "tuesday")
    assert acc.value == pytest.approx(0.5)


def test_a_delta_source_adds_every_reading():
    acc = Accumulator("kWh", delta=True)
    acc.prime("0.4", "kWh")
    assert acc.value == 0
    # The reading it started from again, as after a restart.
    assert acc.feed("0.4", "kWh") is False
    for value in ("0.3", "unavailable", "0", "0.3", "-0.2", "0.5"):
        acc.feed(value, "kWh")
    assert acc.value == pytest.approx(1.1)
    acc.feed("200", "Wh")
    assert acc.value == pytest.approx(1.3)


def test_a_delta_source_with_last_reset_counts_equal_readings():
    acc = Accumulator("kWh", delta=True)
    assert acc.feed("0.4", "kWh", "10:00") is True
    assert acc.feed("0.4", "kWh", "10:00") is False
    assert acc.feed("0.4", "kWh", "11:00") is True
    assert acc.value == pytest.approx(0.8)


def test_a_net_delta_source_adds_negative_readings():
    acc = Accumulator("kWh", delta=True, net=True)
    for value in ("0.4", "-1"):
        acc.feed(value, "kWh")
    assert acc.value == pytest.approx(-0.6)


def test_calories():
    import pytest

    from custom_components.magnolia_energy.meter import convert

    assert convert(1000, "kcal", "kWh") == pytest.approx(1.16222, abs=1e-5)
    assert convert(1, "Gcal", "kWh") == pytest.approx(1162.22, abs=0.01)
