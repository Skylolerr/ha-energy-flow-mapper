"""Tests for the meters above a solar (`solar_above`): the comparison itself."""

from __future__ import annotations

from dataclasses import replace

import pytest

from custom_components.energy_flow_mapper.solar_above import (
    Hour,
    Verdict,
    Why,
    judge,
)

# The solar of two days, hour by hour: 12 hours of night, 12 with sun.
SUN = [0.0] * 6 + [300, 700, 1200, 1800, 2200, 2400, 2300, 1900, 1400, 900, 500, 250]
SUN += [0.0] * 6
DAYS = SUN * 2


def hours(
    meter: str,
    *,
    rest: float = 0,
    used: float = 900,
    complete: bool = True,
    battery: float = 0,
) -> list[Hour]:
    """Return two days of a meter that counts "net", "gross", "unsigned" or "turned".

    The devices below use `used` W (with the solar in them), `rest` W more
    has no device. A `battery` below gives that much at night.
    """
    found = []
    for index, solar in enumerate(DAYS):
        load = used + 100 * (index % 3)
        true = load + rest - (battery if solar == 0 else 0)
        value = {
            "gross": true,
            "net": true - solar,
            "unsigned": abs(true - solar),
            "turned": solar - true,
        }[meter]
        found.append(Hour(value, load, solar, complete, index // 24))
    return found


@pytest.mark.parametrize("rest", [0, 150, 600])
def test_a_net_meter_that_fed_in_needs_the_solar(rest: float) -> None:
    assert judge(hours("net", rest=rest)) == (Verdict.NEEDS, Why.FED_IN)


@pytest.mark.parametrize("complete", [True, False])
@pytest.mark.parametrize(("used", "rest"), [(3000, 0), (3000, 150), (1000, 4000)])
def test_a_net_meter_that_never_fed_in_shows_by_its_devices(
    used: float, rest: float, complete: bool
) -> None:
    """Its devices use more than it shows, by the solar, only with the sun."""
    found = hours("net", used=used, rest=rest, complete=complete)
    assert judge(found) == (Verdict.NEEDS, Why.CHILDREN)


@pytest.mark.parametrize("rest", [0, 150, 600])
def test_a_meter_that_counts_the_solar(rest: float) -> None:
    """With and without sun it is its devices plus the same rest."""
    assert judge(hours("gross", rest=rest)) == (Verdict.COUNTS, Why.CHILDREN)


def test_a_device_without_power_keeps_a_counting_meter_unclear() -> None:
    """What a device without a power uses is not known: no guess."""
    found = hours("gross", rest=600, complete=False)
    assert judge(found) == (Verdict.UNCLEAR, Why.UNKNOWN)


def test_a_meter_with_the_wrong_sign_is_unclear() -> None:
    """Even with the solar added it stays below its devices."""
    assert judge(hours("turned")) == (Verdict.UNCLEAR, Why.MISMATCH)


def test_a_meter_without_a_sign_is_never_sure() -> None:
    verdict, _ = judge(hours("unsigned"))
    assert verdict is Verdict.UNCLEAR


def test_a_battery_that_feeds_in_at_night_is_no_solar() -> None:
    """The gross meter goes below 0 at night: not because of the solar."""
    verdict, _ = judge(hours("gross", battery=2500))
    assert verdict is Verdict.UNCLEAR


def test_noise_at_night_does_not_hide_the_feeding_in() -> None:
    found = [
        replace(h, meter=-25.0, children=0.0) if h.solar == 0 else h
        for h in hours("net")
    ]
    assert judge(found)[0] is Verdict.NEEDS


def test_a_dip_below_0_is_no_feeding_in() -> None:
    """A computed value dips below 0 now and then: the comparison stands."""
    found = hours("gross")
    for index in (10, 35):
        found[index] = replace(found[index], meter=-300.0)
    assert judge(found) == (Verdict.COUNTS, Why.CHILDREN)


def alone(found: list[Hour]) -> list[Hour]:
    """Return the hours of a meter whose devices have no power."""
    return [replace(h, children=None, complete=False) for h in found]


def test_fed_in_needs_no_devices() -> None:
    assert judge(alone(hours("net"))) == (Verdict.NEEDS, Why.FED_IN)


@pytest.mark.parametrize("used", [300, 900, 2500])
def test_a_power_turned_around_is_no_feeding_in(used: float) -> None:
    """It is below 0 at night and in the morning, not when the sun is strong."""
    verdict, _ = judge(alone(hours("turned", used=used)))
    assert verdict is Verdict.UNCLEAR


def test_a_power_that_is_always_negative_is_no_feeding_in() -> None:
    found = [replace(h, meter=-abs(h.meter)) for h in hours("gross")]
    assert judge(alone(found))[0] is Verdict.UNCLEAR
    assert judge(found) == (Verdict.UNCLEAR, Why.MISMATCH)


def test_below_0_and_yet_its_devices_fits_neither_way() -> None:
    """Three hours that look like feeding in, in a meter that counts the solar."""
    found = hours("gross")
    for index in (10, 11, 12):
        found[index] = replace(found[index], meter=-300.0)
    assert judge(found) == (Verdict.UNCLEAR, Why.MISMATCH)


def test_one_sunny_day_is_not_enough() -> None:
    found = hours("net", used=3000)
    found[24:] = [replace(h, solar=0.0, meter=h.children or 0) for h in found[24:]]
    assert judge(found) == (Verdict.UNCLEAR, Why.DARK)


def test_a_steady_weak_sun_proves_nothing() -> None:
    """A light that is on at night only looks like 250 W of missing solar."""
    found = [
        replace(
            h,
            solar=250.0 if h.solar else 0.0,
            meter=(h.children or 0) + (0 if h.solar else 250),
        )
        for h in hours("gross")
    ]
    assert judge(found)[0] is Verdict.UNCLEAR


def test_a_load_that_follows_the_sun_looks_like_counting() -> None:
    """Why the list shows a meter that counts it, unticked, and does not hide it."""
    found = [replace(h, meter=h.children or 0) for h in hours("net")]
    assert judge(found) == (Verdict.COUNTS, Why.CHILDREN)


@pytest.mark.parametrize(
    ("found", "why"),
    [
        ([], Why.UNKNOWN),
        # Two hours of sun are too few.
        ([h for h in hours("gross") if h.solar == 0] + hours("gross")[10:12], Why.DARK),
        # No night: nothing to compare the sun with.
        ([h for h in hours("gross") if h.solar], Why.UNKNOWN),
        # The solar has no power sensor.
        ([replace(h, solar=None) for h in hours("gross")], Why.UNKNOWN),
        # No device below has a power.
        (alone(hours("gross")), Why.UNKNOWN),
        # A dark week.
        ([Hour(500, 500, 40, complete=True, day=i // 24) for i in range(48)], Why.DARK),
    ],
)
def test_too_little_to_compare_is_unclear(found: list[Hour], why: Why) -> None:
    assert judge(found) == (Verdict.UNCLEAR, why)


def test_fed_in_without_the_solars_power_is_not_known() -> None:
    """Below 0, but nobody knows whether with the sun: it may be turned around."""
    found = [replace(h, solar=None) for h in hours("net")]
    assert judge(found) == (Verdict.UNCLEAR, Why.UNKNOWN)


@pytest.mark.parametrize("listed", [True, False])
def test_a_big_load_at_noon_does_not_hide_the_feeding_in(listed: bool) -> None:
    """It feeds in in the morning and evening; its nights show the right sign."""
    found = []
    for index, solar in enumerate(DAYS):
        load = 150 + (3000 if 10 <= index % 24 < 14 else 0)
        found.append(
            Hour(load - solar, load if listed else None, solar, listed, index // 24)
        )
    assert judge(found) == (Verdict.NEEDS, Why.FED_IN)


@pytest.mark.parametrize("night", [600, 700])
def test_a_capped_sun_and_a_load_at_night_prove_nothing(night: float) -> None:
    """A gross meter: a load that is off by day looks like 800 W of solar."""
    day = [0.0] * 6 + [300, 600, *[800] * 8, 600, 300] + [0.0] * 6
    found = [
        Hour(400 + (0 if solar else night), 400, solar, complete=True, day=index // 24)
        for index, solar in enumerate(day * 3)
    ]
    assert judge(found)[0] is Verdict.UNCLEAR
