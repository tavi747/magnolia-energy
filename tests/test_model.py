"""Validation of meter settings."""

from datetime import date

import pytest

from custom_components.magnolia_energy.model import (
    FieldError,
    clean_name,
    clean_object_id,
    clean_period,
    clean_settings,
    clean_source_flags,
    default_object_id,
    plan_default_ids,
    slugify,
)

TODAY = date(2026, 12, 12)


@pytest.mark.parametrize("value", ["fridge_monthly", "sensor.fridge_monthly", "a1", "x"])
def test_valid_object_ids(value):
    assert clean_object_id(value) == value.removeprefix("sensor.")


@pytest.mark.parametrize("value", ["", "Fridge", "_x", "x_", "a__b", "a-b", "a b", "sensor.", None])
def test_invalid_object_ids(value):
    with pytest.raises(FieldError) as err:
        clean_object_id(value)
    assert err.value.field == "object_id"


def test_name_is_trimmed_and_required():
    assert clean_name("  Fridge  ") == "Fridge"
    with pytest.raises(FieldError):
        clean_name("   ")


def test_daily_has_no_other_settings():
    assert clean_period({"period": "daily", "reset_day": 5}, TODAY) == {"period": "daily"}


@pytest.mark.parametrize("day", [1, 15, 28, "28"])
def test_monthly_reset_day_up_to_28(day):
    assert clean_period({"period": "monthly", "reset_day": day}, TODAY) == {
        "period": "monthly",
        "reset_day": int(day),
    }


@pytest.mark.parametrize("day", [0, 29, 31, None, 1.5, True, "x"])
def test_monthly_reset_day_out_of_range(day):
    with pytest.raises(FieldError) as err:
        clean_period({"period": "monthly", "reset_day": day}, TODAY)
    assert err.value.field == "reset_day"


def test_custom_defaults_its_start_to_today():
    assert clean_period({"period": "custom", "every_days": 7}, TODAY) == {
        "period": "custom",
        "every_days": 7,
        "start_date": "2026-12-12",
    }


def test_custom_needs_valid_days_and_date():
    with pytest.raises(FieldError):
        clean_period({"period": "custom", "every_days": 0}, TODAY)
    with pytest.raises(FieldError) as err:
        clean_period({"period": "custom", "every_days": 3, "start_date": "soon"}, TODAY)
    assert err.value.field == "start_date"


def test_unknown_period():
    with pytest.raises(FieldError) as err:
        clean_period({"period": "weekly"}, TODAY)
    assert err.value.field == "period"


def test_settings_start_unset_and_change_one_field_at_a_time():
    assert clean_settings({}, {}) == {"accent_color": None, "reading_day": None, "weekend_bars": True}
    current = clean_settings({"accent_color": " #EF6C17 "}, {})
    assert current == {"accent_color": "#ef6c17", "reading_day": None, "weekend_bars": True}
    current = clean_settings({"reading_day": "18"}, current)
    assert current == {"accent_color": "#ef6c17", "reading_day": 18, "weekend_bars": True}
    current = clean_settings({"weekend_bars": False}, current)
    assert current == {"accent_color": "#ef6c17", "reading_day": 18, "weekend_bars": False}
    assert clean_settings({"accent_color": None, "reading_day": ""}, current) == {"accent_color": None, "reading_day": None, "weekend_bars": False}
    # Unknown keys are dropped.
    assert clean_settings({"x": 1}, {"x": 2, "reading_day": 3}) == {"accent_color": None, "reading_day": 3, "weekend_bars": True}


@pytest.mark.parametrize(
    ("data", "field"),
    [
        ({"accent_color": "red"}, "accent_color"),
        ({"accent_color": "#fff"}, "accent_color"),
        ({"accent_color": 5}, "accent_color"),
        ({"reading_day": 0}, "reading_day"),
        ({"reading_day": 29}, "reading_day"),
        ({"reading_day": True}, "reading_day"),
        ({"weekend_bars": "yes"}, "weekend_bars"),
        ({"weekend_bars": None}, "weekend_bars"),
    ],
)
def test_invalid_settings(data, field):
    with pytest.raises(FieldError) as err:
        clean_settings(data, {})
    assert err.value.field == field


@pytest.mark.parametrize(
    ("period", "room", "device", "expected"),
    [
        ("daily", "Bedroom North", "AC", "me_energy_daily_bedroom_north_ac"),
        ("monthly", "Kitchen", "Fridge", "me_energy_monthly_kitchen_fridge"),
        ("custom", "Garage", "EV charger", "me_energy_custom_garage_ev_charger"),
        # The device's name repeats the room: the room is given once.
        ("daily", "Bedroom North", "Bedroom North AC", "me_energy_daily_bedroom_north_ac"),
        ("daily", "Bedroom North", "AC Bedroom North", "me_energy_daily_bedroom_north_ac"),
        ("daily", "Kitchen", "Kitchen", "me_energy_daily_kitchen"),
        # No room: that part is left out.
        ("monthly", None, "Heat pump", "me_energy_monthly_heat_pump"),
        ("monthly", "", "", "me_energy_monthly"),
        # Accents and symbols.
        ("daily", "Salle à manger", "Lampe (été)", "me_energy_daily_salle_a_manger_lampe_ete"),
    ],
)
def test_default_object_id(period, room, device, expected):
    assert default_object_id(period, room, device) == expected


def test_default_object_id_taken_gets_a_number():
    taken = {"me_energy_daily_bedroom_ac", "me_energy_daily_bedroom_ac_2"}
    assert default_object_id("daily", "Bedroom", "AC", taken.__contains__) == "me_energy_daily_bedroom_ac_3"


def test_slugify():
    assert slugify("  Bedroom -- North!! ") == "bedroom_north"
    assert slugify(None) == ""


def test_plan_default_ids():
    items = [
        ("a", "fridge_bill", "monthly", "Kitchen", "Fridge"),
        ("b", "me_energy_daily_kitchen_fridge", "daily", "Kitchen", "Fridge"),
        ("c", "old_one", "daily", "Kitchen", "Fridge"),
        ("d", "x", "custom", None, "Grid"),
    ]
    # Another entity holds the custom default: numbered.
    plan = plan_default_ids(items, {"me_energy_custom_grid"}.__contains__)
    assert plan == {
        "a": "me_energy_monthly_kitchen_fridge",
        "b": "me_energy_daily_kitchen_fridge",  # already on its default: kept
        "c": "me_energy_daily_kitchen_fridge_2",
        "d": "me_energy_custom_grid_2",
    }
    # Run again on the result: nothing changes.
    again = [(m, plan[m], p, r, d) for m, _, p, r, d in items]
    assert plan_default_ids(again, {"me_energy_custom_grid"}.__contains__) == plan


def test_plan_default_ids_swaps_between_meters():
    # Each meter holds the other's default: both move, none gets a number.
    items = [
        ("a", "me_energy_daily_kitchen_fridge", "monthly", "Kitchen", "Fridge"),
        ("b", "me_energy_monthly_kitchen_fridge", "daily", "Kitchen", "Fridge"),
    ]
    assert plan_default_ids(items) == {
        "a": "me_energy_monthly_kitchen_fridge",
        "b": "me_energy_daily_kitchen_fridge",
    }


def test_plan_default_ids_keeps_a_numbered_default():
    items = [
        ("a", "me_energy_daily_kitchen_fridge_2", "daily", "Kitchen", "Fridge"),
        ("b", "me_energy_daily_kitchen_fridge", "daily", "Kitchen", "Fridge"),
    ]
    assert plan_default_ids(items) == {
        "a": "me_energy_daily_kitchen_fridge_2",
        "b": "me_energy_daily_kitchen_fridge",
    }


def test_plan_default_ids_drops_a_number_that_is_not_needed():
    items = [("a", "me_energy_daily_kitchen_fridge_3", "daily", "Kitchen", "Fridge")]
    assert plan_default_ids(items) == {"a": "me_energy_daily_kitchen_fridge"}


def test_source_flags_keep_their_value_unless_given():
    defaults = {"source_resets": True, "source_net": False, "source_delta": False}
    assert clean_source_flags({}) == defaults
    # A meter saved before the net and delta flags existed.
    assert clean_source_flags({"source_net": True}, {"source_resets": False}) == {
        "source_resets": False, "source_net": True, "source_delta": False}
    for key in defaults:
        with pytest.raises(FieldError) as err:
            clean_source_flags({key: "no"})
        assert err.value.field == key


def test_custom_months():
    today = date(2026, 12, 30)
    months = {"period": "custom", "every_months": 3, "start_date": "2026-12-01"}
    assert clean_period(months, today) == months
    # A change from months to days, on top of the saved meter; and back.
    days = clean_period({**months, "every_unit": "days", "every_days": 10}, today)
    assert days == {"period": "custom", "every_days": 10, "start_date": "2026-12-01"}
    assert clean_period({**days, "every_unit": "months", "every_months": "3"}, today) == months
    for bad, field in (({"every_months": 13}, "every_months"), ({"every_months": 0}, "every_months"), ({"every_unit": "weeks"}, "every_unit")):
        with pytest.raises(FieldError) as err:
            clean_period({**months, **bad}, today)
        assert err.value.field == field


def test_long_object_ids():
    import pytest

    from custom_components.magnolia_energy.model import FieldError, clean_object_id, default_object_id

    assert clean_object_id("a" * 248) == "a" * 248
    with pytest.raises(FieldError):
        clean_object_id("a" * 249)
    assert len(default_object_id("daily", "r" * 200, "d" * 200, lambda o: not o.endswith("_12"))) <= 248
