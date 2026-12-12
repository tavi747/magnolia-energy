"""Validation of meter settings."""

from datetime import date

import pytest

from custom_components.magnolia_energy.model import (
    FieldError,
    clean_name,
    clean_object_id,
    clean_period,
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
