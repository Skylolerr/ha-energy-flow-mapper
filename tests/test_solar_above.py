"""Tests for the meters above a solar (`solar_above`): the comparison itself."""

from __future__ import annotations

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
        found.append(Hour(value, value, load, solar, complete))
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
        Hour(-25, -30, 0, 0, complete=True) if h.solar == 0 else h for h in hours("net")
    ]
    assert judge(found)[0] is Verdict.NEEDS


@pytest.mark.parametrize(
    "found",
    [
        [],
        # Two hours of sun are too few.
        [h for h in hours("gross") if h.solar == 0] + hours("gross")[10:12],
        # No night: nothing to compare the sun with.
        [h for h in hours("gross") if h.solar],
        # The solar has no power sensor.
        [Hour(h.meter, h.low, h.children, None, complete=True) for h in hours("gross")],
        # No device below has a power.
        [Hour(h.meter, h.low, None, h.solar, complete=False) for h in hours("gross")],
        # A dark week.
        [Hour(500, 500, 500, 40, complete=True)] * 48,
    ],
)
def test_too_little_to_compare_is_unclear(found: list[Hour]) -> None:
    assert judge(found) == (Verdict.UNCLEAR, Why.UNKNOWN)


def test_fed_in_without_the_solars_power() -> None:
    """Without the solar's power a meter below 0 is still a net meter."""
    found = [
        Hour(h.meter, h.low, h.children, None, complete=True) for h in hours("net")
    ]
    assert judge(found) == (Verdict.NEEDS, Why.FED_IN)
