"""Find the meters above a solar and whether each counts it.

A solar feeds into an inner circuit (a shop). Every meter around that circuit
(the main panel, the house) sees the solar's energy only as less consumption,
unless it counts it some other way. This module finds those meters and says
what is known about each:

- What a meter is made of tells it for sure: one that reads the solar
  (`counted_solars`), at any level, counts it and is never reported.
- A device rule (a meter with import and export apart, a plug) or a gross
  meter of ours that does not read this solar tells that it misses it.
- For any other meter the last days tell it (`judge`): a meter that fed in for
  hours with the sun, or that is short of its devices by the solar, does not
  count it. One that is its devices plus the same rest with and without sun
  seems to: a load nobody listed that runs on the sun's surplus looks the same,
  so the list shows it, unticked.

Everything else is unclear, and the panel says so: nothing is guessed. The
same judgement feeds the hint `solar_above` (saved settings) and the list in
"Solar feeds in here" (the draft).
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable, Collection, Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from enum import StrEnum
from statistics import median
from typing import Any, Final

from homeassistant.core import HomeAssistant, valid_entity_id
from homeassistant.exceptions import ServiceValidationError
from homeassistant.util import dt as dt_util

from .created_helpers import CreatedHelpers
from .device_rules import Method, classify_meter, default_inverted, paired_power
from .hierarchy import (
    FROM,
    KEY_DEVICES,
    KEY_SOURCES,
    PARENT,
    RATE,
    STAT,
    Prefs,
    devices_above,
    used_stats,
)
from .solar_setup import (
    Choices,
    Plan,
    async_create,
    async_plan,
    holds_solar,
    is_gross_helper,
    power_now,
)
from .stats_probe import HOURLY, async_statistics
from .sum_meter import SolarHolds

# Days of hourly statistics a meter is judged by.
JUDGE_DAYS: Final = 3
# Days in which a power below 0 shows that it has a sign.
SIGN_DAYS: Final = 365
# An hour with sun has this much solar (W), one without at most NIGHT_W.
SUN_W: Final = 200.0
NIGHT_W: Final = 20.0
# Hours of each kind a comparison needs.
MIN_HOURS: Final = 3
MIN_DAYS: Final = 2
# Two meters of the same energy differ by up to this (W, or share of it).
METER_W: Final = 50.0
METER_SHARE: Final = 0.05
# What the solar must explain, and may leave open, as a share of it.
SOLAR_SHARE: Final = 0.25
# Most hours: enough of them to say it of all.
MOST: Final = 0.8
# Nearly all hours: the odd one is a report that came late.
FEW_ODD: Final = 0.9


class Verdict(StrEnum):
    """Whether the solar must be added to a meter."""

    NEEDS = "needs"
    COUNTS = "counts"
    UNCLEAR = "unclear"


class Why(StrEnum):
    """What the verdict rests on."""

    # It was below 0 for hours while the sun was shining.
    FED_IN = "fed_in"
    # Compared with the devices below it.
    CHILDREN = "children"
    # The device rule: it counts what passes it (an EM meter, a plug).
    DEVICE = "device"
    # A gross meter of ours, made for another solar.
    GROSS = "gross"
    # The numbers fit neither way: a wrong sign, a battery, a device too many.
    MISMATCH = "mismatch"
    # Too little sun in these days, or they could not be read: wait.
    DARK = "dark"
    # Nothing to compare: a power is missing.
    UNKNOWN = "unknown"


@dataclass(frozen=True)
class Hour:
    """One hour of a meter: its mean power, its devices and the solar (W).

    `children` is what the devices below really use, as far as known;
    `complete` is False when one of them has no value.
    """

    meter: float
    children: float | None
    solar: float | None
    complete: bool
    # The local day, to see the sun on more than one.
    day: int


def _tolerance(hour: Hour) -> float:
    return max(METER_W, METER_SHARE * abs(hour.children or 0.0))


def _fed_in(hours: Sequence[Hour]) -> bool:
    """Return True if the meter was below 0 for hours because of the sun.

    Hours, not moments: a computed value dips below 0 now and then. A circuit
    gives back at most what its solar produces, and most when that is much; a
    battery at night and a power that is turned around do neither.
    """
    out = [hour for hour in hours if hour.meter < -METER_W]
    if len(out) < MIN_HOURS:
        return False
    possible = [
        hour.solar
        for hour in out
        if hour.solar is not None
        and -hour.meter <= hour.solar + max(METER_W, METER_SHARE * hour.solar)
    ]
    if len(possible) < FEW_ODD * len(out):
        return False
    dark = [h.meter for h in hours if h.solar is not None and h.solar <= NIGHT_W]
    if len(dark) >= MIN_HOURS and median(dark) > METER_W:
        # Above 0 without sun: it is the right way around, whatever ran at noon.
        return True
    others = [
        hour.solar
        for hour in hours
        if hour.meter >= -METER_W and hour.solar is not None and hour.solar >= SUN_W
    ]
    return not others or median(possible) >= median(others)


def judge(hours: Sequence[Hour]) -> tuple[Verdict, Why]:
    """Return whether a meter counts the solar below it, from its last days.

    `base` is what the meter shows beyond its devices at night, when there is
    no solar to miss. With the sun a meter that counts the solar stays there;
    one that does not falls below it by the solar. The sun has to shine on two
    days, so that one odd day proves nothing.
    """
    fed_in = _fed_in(hours)
    lit = [hour for hour in hours if (hour.solar or 0.0) >= SUN_W]
    dark = len(lit) < MIN_HOURS or len({hour.day for hour in lit}) < MIN_DAYS
    known_solar = any(hour.solar is not None for hour in hours)
    unknown = (
        (Verdict.NEEDS, Why.FED_IN)
        if fed_in
        else (Verdict.UNCLEAR, Why.DARK if dark and known_solar else Why.UNKNOWN)
    )
    # (beyond the devices, solar, tolerance, complete) of the hours to compare.
    known = [
        (hour.meter - hour.children, hour.solar, _tolerance(hour), hour.complete)
        for hour in hours
        if hour.children is not None and hour.solar is not None
    ]
    sun = [row for row in known if row[1] >= max(SUN_W, 2 * row[2])]
    night = [row for row in known if row[1] <= NIGHT_W]
    if dark or len(sun) < MIN_HOURS or len(night) < MIN_HOURS:
        return unknown

    def share(rows: Sequence[tuple[float, float, float, bool]], test: Any) -> float:
        return sum(1 for row in rows if test(*row)) / len(rows)

    base = median(over for over, *_ in night)
    if (
        share(night, lambda over, _s, tol, _c: over < -tol) > SOLAR_SHARE
        or share(sun, lambda over, solar, tol, _c: over + solar < -tol) > SOLAR_SHARE
    ):
        # Below its devices even at night, or even with the solar added.
        return Verdict.UNCLEAR, Why.MISMATCH

    def near(value: float, solar: float, tol: float) -> bool:
        return abs(value - base) <= max(2 * tol, SOLAR_SHARE * solar)

    with_solar = share(sun, lambda over, solar, tol, _c: near(over + solar, solar, tol))
    without = share(sun, lambda over, solar, tol, _c: near(over, solar, tol))
    if with_solar >= MOST and without < MOST:
        if fed_in:
            return Verdict.NEEDS, Why.FED_IN
        # Short by the same all day: a load that only runs at night looks so too.
        steady = median(over for over, *_ in sun)
        same = share(
            sun,
            lambda over, solar, tol, _c: (
                abs(over - steady) <= max(2 * tol, SOLAR_SHARE * solar)
            ),
        )
        return unknown if same >= MOST else (Verdict.NEEDS, Why.CHILDREN)
    if fed_in:
        # Below 0, and yet its devices with the sun as at night: which is it?
        return (Verdict.UNCLEAR, Why.MISMATCH) if without >= MOST else unknown
    counts = (
        without >= MOST
        and with_solar < MOST
        and all(complete for *_, complete in (*sun, *night))
    )
    return (Verdict.COUNTS, Why.CHILDREN) if counts else unknown


# --- The settings ------------------------------------------------------------


@dataclass(frozen=True)
class Above:
    """A meter above a solar that is not made of it.

    `verdict` "counts" is only what the comparison says: it is listed, and
    never a hint.
    """

    stat: str
    # The solar sources (statistics) below it that this is about.
    solars: tuple[str, ...]
    # The device the first of them feeds in at.
    placed_at: str
    verdict: Verdict
    why: Why
    # What the meter is, whatever its hours say: a gross meter of ours, or an EM
    # meter or plug. Either way its power goes below 0 when it feeds in.
    kind: Why | None = None


def solar_sources(prefs: Prefs) -> list[Mapping[str, Any]]:
    """Return the solar sources that name an energy statistic."""
    return [
        source
        for source in prefs.get(KEY_SOURCES, [])
        if source.get("type") == "solar" and isinstance(source.get(FROM), str)
    ]


def counted_solars(
    hass: HomeAssistant, prefs: Prefs, holds: SolarHolds, meter: str
) -> set[str]:
    """Return the solar sources (by statistic) the meter `meter` counts.

    A meter counts a solar when what it counts (`SolarHolds.counted`: a meter
    that holds the solar, or a gross meter of ours) reaches the solar's
    statistic, its power (without one, its paired power) or what they are
    made of. A meter that is the solar, or made only of it, counts none.
    """
    if holds.is_solar(meter):
        return set()
    counted = holds.counted(meter)
    used = used_stats(prefs)
    found: set[str] = set()
    for source in solar_sources(prefs):
        solar = set(holds.sources.get(source[FROM], ()))
        if not source.get(RATE) and (power := paired_power(hass, source[FROM], used)):
            solar.add(power)
        if counted & solar:
            found.add(source[FROM])
    return found


@dataclass
class _Tree:
    """The electricity devices with their powers, and where each solar sits."""

    hass: HomeAssistant
    prefs: Prefs
    # Our rest devices: what a parent has beyond its other devices. As one of
    # its devices they would make every parent fit.
    rests: Collection[str]
    # Solar source -> the device it feeds in at.
    placed: Mapping[str, str]
    # Whether a meter counts a solar by what it is made of.
    counts: Callable[[str, str], bool]
    # The circuit being set up, and whether the user turned its power around.
    net: str | None = None
    invert: bool | None = None
    devices: list[dict[str, Any]] = field(init=False)
    powers: dict[str, str] = field(init=False)
    solar_powers: dict[str, str] = field(init=False)
    # Powers that are positive on export; read the right way around.
    turned: set[str] = field(init=False)
    # Per meter: the solars inside it that it is not known to count.
    _missing: dict[str, list[str]] = field(default_factory=dict)
    # Per meter and solar: does it count it? None: not known. By composition
    # first, then by `judge`, from the inside out.
    counted: dict[tuple[str, str], bool | None] = field(default_factory=dict)

    def __post_init__(self) -> None:
        self.devices = list(self.prefs.get(KEY_DEVICES, []))
        used = used_stats(self.prefs)

        def power_of(entry: Mapping[str, Any], energy: str) -> str | None:
            power = entry.get(RATE) or paired_power(self.hass, energy, used)
            return power if isinstance(power, str) and valid_entity_id(power) else None

        self.powers = {
            device[STAT]: power
            for device in self.devices
            if (power := power_of(device, device[STAT])) is not None
        }
        self.solar_powers = {
            source[FROM]: power
            for source in solar_sources(self.prefs)
            if (power := power_of(source, source[FROM])) is not None
        }

        self.turned = {
            power
            for power in self.powers.values()
            if default_inverted(self.hass, power)
        }
        circuit = self.powers.get(self.net or "")
        if circuit is not None and self.invert is not None:
            self.turned.discard(circuit)
            if self.invert:
                self.turned.add(circuit)

    def above(self, stat: str) -> list[str]:
        """Return the meters above `stat`, the nearest first, without our rests."""
        return [
            outer
            for outer in devices_above(self.devices, stat)
            if outer not in self.rests
        ]

    def children(self, stat: str) -> list[str]:
        return [
            device[STAT]
            for device in self.devices
            if device.get(PARENT) == stat and device[STAT] not in self.rests
        ]

    def inside(self, stat: str) -> list[str]:
        """Return the solars that feed in at `stat` or below it."""
        return [
            solar
            for solar, place in self.placed.items()
            if place == stat or stat in devices_above(self.devices, place)
        ]

    def missing(self, stat: str) -> list[str]:
        """Return the solars inside `stat` that it is not known to count."""
        if stat not in self._missing:
            self._missing[stat] = [
                solar for solar in self.inside(stat) if not self.counts(stat, solar)
            ]
        return self._missing[stat]

    def to_tell(self, stat: str) -> list[str]:
        """Return the solars of `missing` that `stat` is judged by.

        Those that feed in further inside. One placed at `stat` itself, the
        user said it counts; only without another is that checked.
        """
        missing = self.missing(stat)
        if stat == self.net:
            return missing
        inner = [solar for solar in missing if self.placed[solar] != stat]
        return inner or missing

    def to_judge(self) -> list[str]:
        """Return the meters at and above the solars, the innermost first."""
        stats = dict.fromkeys(
            stat
            for place in self.placed.values()
            for stat in (place, *self.above(place))
            if self.missing(stat)
        )
        return sorted(
            stats, key=lambda stat: len(devices_above(self.devices, stat)), reverse=True
        )

    def used_by(
        self, stat: str, value: Callable[[str], float | None]
    ) -> tuple[float | None, bool]:
        """Return what the devices of `stat` use (W), and whether that is all.

        `value` reads a power. A device that does not count a solar inside it
        gets it added; one that may count it counts as it is, not as all.
        """
        total: float | None = None
        complete = True
        for child in self.children(stat):
            power = self.powers.get(child)
            read = value(power) if power is not None else None
            if read is None:
                complete = False
                continue
            if power in self.turned:
                read = -read
            for solar in self.missing(child):
                known = self.counted.get((child, solar))
                added = (
                    value(self.solar_powers[solar])
                    if known is False and solar in self.solar_powers
                    else None
                )
                if known is not True and added is None:
                    complete = False
                read += added or 0.0
            total = (total or 0.0) + read
        return total, complete


def _hours(
    tree: _Tree, stat: str, solars: Iterable[str], rows: Mapping[str, list[Any]]
) -> list[Hour]:
    """Return the hours of the meter `stat` that has a power."""
    power = tree.powers.get(stat)
    if power is None:
        return []
    by_hour: dict[str, dict[float, float]] = {
        entity: {
            row["start"]: mean for row in found if (mean := row.get("mean")) is not None
        }
        for entity, found in rows.items()
    }
    suns = set(tree.solar_powers.values())
    first = {entity: min(by_hour[entity], default=0.0) for entity in suns & {*by_hour}}
    sign = -1 if power in tree.turned else 1
    powers = [tree.solar_powers.get(solar) for solar in solars]
    hours: list[Hour] = []
    for start, mean in by_hour.get(power, {}).items():

        def at(entity: str, start: float = start) -> float | None:
            read = by_hour.get(entity, {}).get(start)
            # An inverter that is offline at night has no hours there: no sun.
            if read is None and by_hour.get(entity) and entity in suns:
                return 0.0 if start >= first[entity] else None
            return read

        read = [at(entity) if entity is not None else None for entity in powers]
        used, complete = tree.used_by(stat, at)
        hours.append(
            Hour(
                sign * mean,
                used,
                None if None in read else sum(value or 0.0 for value in read),
                complete,
                dt_util.as_local(dt_util.utc_from_timestamp(start)).toordinal(),
            )
        )
    return hours


@dataclass(frozen=True)
class Judged:
    """The meters above the solars of some settings, and what is below them now."""

    above: list[Above]
    tree: _Tree

    def used_now(self, stat: str) -> tuple[float | None, bool]:
        """Return what the devices of `stat` use now (W), and whether that is all."""
        suns = set(self.tree.solar_powers.values())

        def now(power: str) -> float | None:
            read = power_now(self.tree.hass, power)
            return 0.0 if read is None and power in suns else read

        return self.tree.used_by(stat, now)


@dataclass(frozen=True)
class Solars:
    """The solars of some settings: who holds them, and where they feed in."""

    holds: SolarHolds
    # Solar source -> device (or the house connection, which is none).
    placed: Mapping[str, str]
    # A circuit known not to count its solar: the one being set up.
    net: str | None = None
    # The user's switch *Turn the circuit's power around* for it.
    invert: bool | None = None


async def async_judge(
    hass: HomeAssistant, prefs: Prefs, helpers: CreatedHelpers, given: Solars
) -> Judged:
    """Return the meters above the placed solars that are not made of them.

    One query of hourly statistics, and none when no meter is to be judged; a
    recorder that fails leaves them unclear.
    """
    stats = {device[STAT] for device in prefs.get(KEY_DEVICES, [])}
    solars = {source[FROM] for source in solar_sources(prefs)}
    used = used_stats(prefs)
    counted: dict[str, set[str]] = {}

    def counts(meter: str, solar: str) -> bool:
        if meter not in counted:
            # One that is the solar itself misses nothing.
            counted[meter] = (
                solars
                if given.holds.is_solar(meter)
                else counted_solars(hass, prefs, given.holds, meter)
                | {
                    source[FROM]
                    for source in solar_sources(prefs)
                    # As the setup looks: any level, also through a gross meter.
                    if holds_solar(
                        hass,
                        meter,
                        source[FROM],
                        source.get(RATE) or paired_power(hass, source[FROM], used),
                    )
                }
            )
        return solar in counted[meter]

    tree = _Tree(
        hass,
        prefs,
        helpers.rest_entities(),
        {s: at for s, at in given.placed.items() if s in solars and at in stats},
        counts,
        given.net,
        given.invert,
    )
    order = tree.to_judge()
    if not order or order == [given.net]:
        return Judged([], tree)
    ids = set(tree.solar_powers.values()) | {
        power
        for stat in order
        for device in (stat, *tree.children(stat))
        if (power := tree.powers.get(device)) is not None
    }
    rows = await async_statistics(hass, ids, JUDGE_DAYS, HOURLY, {"mean"})
    above: list[Above] = []
    for stat in order:
        solars_in = tree.to_tell(stat)
        if rows is None:
            verdict, why = Verdict.UNCLEAR, Why.DARK
        else:
            verdict, why = judge(_hours(tree, stat, solars_in, rows))
        kind: Why | None = None
        if is_gross_helper(hass, helpers, stat):
            kind = Why.GROSS
        elif classify_meter(hass, stat, None).method in (Method.EM, Method.PLUG):
            kind = Why.DEVICE
        if kind and verdict is not Verdict.NEEDS and why is not Why.MISMATCH:
            # What it is says more than hours that fit by chance.
            verdict, why = Verdict.NEEDS, kind
        known = {
            Verdict.NEEDS: False,
            Verdict.COUNTS: True,
            Verdict.UNCLEAR: None,
        }[verdict]
        here = all(tree.placed[solar] == stat for solar in solars_in)
        measured = verdict is Verdict.NEEDS and why in (Why.FED_IN, Why.CHILDREN)
        for solar in tree.missing(stat):
            if stat == given.net:
                tree.counted[stat, solar] = False
            elif tree.placed[solar] == stat:
                # The user said it counts this one; only a measurement differs.
                tree.counted[stat, solar] = not (here and measured)
            else:
                tree.counted[stat, solar] = known
        if stat != given.net and (measured or not here):
            at = tree.placed[solars_in[0]]
            above.append(Above(stat, tuple(solars_in), at, verdict, why, kind))
    return Judged(above, tree)


# --- The setup ---------------------------------------------------------------


@dataclass(frozen=True)
class Row:
    """A meter above the circuit being set up, and the plan to replace it."""

    above: Above
    # The other solars below it that it does not count either.
    also: tuple[str, ...]
    plan: Plan | None
    # What its devices use now (W), and whether every one has a value.
    used: tuple[float | None, bool]
    # Whether its power is known to go below 0 when it feeds in.
    signed: bool = False
    # Why it cannot be planned at all (an exception key), and about what.
    refused: tuple[str, str] | None = None

    @property
    def preselect(self) -> bool:
        """Return True if it surely misses the solar and there is a way to add it.

        "From power" needs a power with a sign: one that shows only how much
        flows would count the solar twice once the meter feeds in. The panel
        says so, and the user ticks it.
        """
        plan = self.plan
        if (
            self.above.verdict is not Verdict.NEEDS
            or plan is None
            or plan.blocked is not None
            or plan.method is None
        ):
            return False
        return plan.status(plan.method).verified or (
            plan.method is Method.POWER and self.signed
        )

    def as_dict(self, hass: HomeAssistant) -> dict[str, Any]:
        """Return the row of the panel's list."""
        plan = self.plan
        refused = self.refused or (None, None)
        return {
            "stat": self.above.stat,
            "verdict": self.above.verdict,
            "why": self.above.why,
            "also": list(self.also),
            "preselect": self.preselect,
            "signed": self.signed,
            "gross": self.above.kind is Why.GROSS,
            "used_w": None if self.used[0] is None else round(self.used[0], 1),
            "used_all": self.used[1],
            "plan": plan.as_dict(hass) if plan is not None else None,
            "blocked": plan.blocked if plan is not None else refused[0],
            "blocked_entity": plan.blocked_entity if plan is not None else refused[1],
        }


@dataclass(frozen=True)
class Draft:
    """The settings a setup plans on: the draft's, and the saved ones."""

    prefs: Prefs
    saved: Prefs


async def _async_signed(hass: HomeAssistant, judged: Judged) -> set[str]:
    """Return the meters above whose power went below 0 in the last year.

    Read by month: in a dark winter the last days alone cannot show it.
    """
    powers = {
        above.stat: power
        for above in judged.above
        if above.why is Why.CHILDREN
        and above.kind is None
        and (power := judged.tree.powers.get(above.stat)) is not None
    }
    if not powers:
        return set()
    rows = await async_statistics(hass, {*powers.values()}, SIGN_DAYS, "month", {"min"})
    return {
        stat
        for stat, power in powers.items()
        if any(
            (row.get("min") or 0.0) < -METER_W for row in (rows or {}).get(power, ())
        )
    }


async def async_rows(
    hass: HomeAssistant,
    draft: Draft,
    helpers: CreatedHelpers,
    chosen: tuple[Choices, Mapping[str, Method]],
    placed: Mapping[str, str],
) -> list[Row]:
    """Return the meters above the circuit being set up that miss its solar.

    The nearest first, each with its own plan. `chosen` are the choices for
    the circuit and the user's method per meter above it (else the suggested
    one); `placed` is where each solar feeds in, this one included.
    """
    prefs = draft.prefs
    choices, methods = chosen
    outer = devices_above(prefs.get(KEY_DEVICES, []), choices.stat)
    if not outer:
        return []
    holds = SolarHolds(hass, prefs, helpers)
    judged = await async_judge(
        hass, prefs, helpers, Solars(holds, placed, choices.stat, choices.invert)
    )
    found = {above.stat: above for above in judged.above}
    signed = await _async_signed(hass, judged)

    async def row(above: Above) -> Row:
        also = tuple(solar for solar in above.solars if solar != choices.solar)
        used = judged.used_now(above.stat)
        mine = Choices(
            stat=above.stat, solar=choices.solar, method=methods.get(above.stat)
        )
        try:
            plan = await async_plan(hass, prefs, helpers, mine, draft.saved)
        except ServiceValidationError as err:
            # A power of the draft it cannot use: only this meter is left out.
            entity = (err.translation_placeholders or {}).get("entity_id", above.stat)
            refused = (err.translation_key or "not_offered", entity)
            return Row(above, also, None, used, refused=refused)
        signs = above.kind is not None or above.stat in signed
        return Row(above, also, plan, used, signs)

    return list(
        await asyncio.gather(
            *(
                row(found[stat])
                for stat in outer
                if stat in found and choices.solar in found[stat].solars
            )
        )
    )


@dataclass(frozen=True)
class Step:
    """One meter to set up: what the panel chose for it."""

    choices: Choices
    names: Mapping[str, str]
    offset: float


async def async_create_all(
    hass: HomeAssistant,
    helpers: CreatedHelpers,
    draft: Draft,
    steps: Sequence[Step],
) -> list[tuple[str, str | None]]:
    """Create the gross meters of `steps`, all or none.

    One after the other, each planned again right before: the second reuses
    the solar helpers of the first. When one fails or the request is
    cancelled, the helpers of the ones before go as well.
    """
    made: list[str] = []
    results: list[tuple[str, str | None]] = []
    try:
        for step in steps:
            plan = await async_plan(
                hass, draft.prefs, helpers, step.choices, draft.saved
            )
            meter, power, entries = await async_create(
                hass, helpers, plan, step.names, step.offset
            )
            made += entries
            results.append((meter, power))
    except Exception, asyncio.CancelledError:
        if made:
            await asyncio.shield(helpers.async_undo(hass, made))
        raise
    return results
