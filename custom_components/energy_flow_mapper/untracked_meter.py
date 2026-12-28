"""Rest devices: a device's untracked consumption as a child device.

A rest device stands for what a meter counts beyond its children: the meter
minus the energy of the devices below it. Home Assistant's energy settings
have no such value, so it is a template helper, built from the terms of
`hierarchy.rest_inputs`. The templates read every input in kWh or W with the
solar setup's builder, so they convert units at render time with Home
Assistant's own factors.

Devices are unavailable now and then (unplugged, out of reach) and come back.
A child without a number must not stop the rest: its power counts as 0, as in
the panel, and its energy is held at its last known count (`held`) once it is
gone for `GAP_GRACE`. Back with a number, the live count takes over; what it
counted meanwhile is booked exactly, and one that lost its count (started
again below its count before) makes no step. Without the parent's own meter (or
a source of Home) the templates are `none` (unknown): nothing can be said.

`async_sync` keeps the recorded rest helpers in line with the energy settings
(it never writes them). The energy helper is a difference of lifetime
counters, so only its changes count: whenever its formula changes, the offset
is chosen so the state goes on from where it was.
"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field, replace
from datetime import datetime, timedelta
from functools import partial
from typing import TYPE_CHECKING, Any

from homeassistant.components.recorder.statistics import (
    get_last_short_term_statistics,
    get_last_statistics,
    get_metadata,
)
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import (
    CALLBACK_TYPE,
    Event,
    EventStateChangedData,
    HomeAssistant,
    State,
    callback,
    valid_entity_id,
)
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.event import (
    async_call_later,
    async_track_state_change_event,
)
from homeassistant.helpers.recorder import get_instance
from homeassistant.util import dt as dt_util

from . import energy_access
from .candidates import async_external_statistics
from .const import DOMAIN
from .created_helpers import CreatedHelpers, Record, RemovedRest
from .daily_reset import async_daily_resetting
from .hierarchy import (
    HOME,
    KEY_DEVICES,
    RATE,
    STAT,
    Prefs,
    RestInputs,
    Term,
    counting_rests,
    rest_child_stats,
    rest_inputs,
    rest_parent,
)
from .models import RestGap
from .solar_setup import (
    ENERGY_DECIMALS,
    POWER_DECIMALS,
    _is_number,
    _template,
    _Term,
    _value,
    unit_factor,
)
from .template_meter import (
    async_create_template,
    async_update_template,
    is_switched_off,
    own_availability,
)

if TYPE_CHECKING:
    from .models import EnergyFlowMapperData

_LOGGER = logging.getLogger(__name__)

# The formula of a rest helper that counts nothing; the helper is switched off
# with it (unavailable, nothing booked).
NONE_TEMPLATE = "{{ none }}"
# How long a rest helper no saved setting has used yet may still belong to a
# draft (of another browser too) before a save deletes it.
UNSAVED_GRACE = timedelta(hours=24)
# How long a child may be without a number before its last count is written
# into the energy formula: a short dropout or a restart rewrites no helper. Also
# how long one must stay below its last count to have started again: some
# integrations report 0 for a moment after a reconnect.
GAP_GRACE = timedelta(minutes=2)
# A child is back with less than before only below this difference (kWh): the
# recorder's counts are rounded.
COUNT_TOLERANCE = 0.001
# A meter that may count down started again with less than this share left.
RESTART_SHARE = 0.1
# How much older than the rest device's own statistics a child's may be.
STALE = timedelta(hours=1)
# When a sync is tried again that failed or did not find a child's last count
# (a new meter has statistics after some minutes).
RETRY = timedelta(minutes=10)


def _now() -> str:
    """Return the time a record is made, as it stores it (`created`)."""
    return dt_util.utcnow().isoformat()


def _young(record: Record) -> bool:
    """Return True if the helper was made less than `UNSAVED_GRACE` ago.

    A record without `created` (made before it was kept) counts as old.
    """
    created = record.get("created")
    when = dt_util.parse_datetime(created) if isinstance(created, str) else None
    return when is not None and dt_util.utcnow() - when < UNSAVED_GRACE


def _terms(terms: list[Term]) -> list[_Term]:
    """Return the template inputs of `terms`, named i0, i1, ..."""
    return [_Term(f"i{n}", entity, sign) for n, (entity, sign) in enumerate(terms)]


def rest_energy_template(
    terms: list[Term], offset: float, held: Mapping[str, float] | None = None
) -> str:
    """Return the template of a rest device's energy (kWh, 3 decimals).

    The signed sum of `terms` plus `offset` (kWh), which lifts the starting
    value. An input in `held` (statistic -> kWh) counts as that value without
    a number and never as less with one; `none` while another input has no
    number, or any an unknown unit. A value that rounds to 0 reads 0.0, never
    -0.0.
    """
    inputs = [
        replace(term, held=(held or {}).get(term.entity)) for term in _terms(terms)
    ]
    return _template(inputs, energy=True, offset=offset, plain_zero=True)


def rest_power_template(terms: list[Term]) -> str:
    """Return the template of a rest device's power (W, 1 decimal).

    The first term is the parent's power (or Home's): `none` without it. A
    child without a number counts as 0, as in the panel.
    """
    parent, *children = _terms(terms)
    inputs = [parent, *(replace(child, zero=True) for child in children)]
    return _template(inputs, energy=False, plain_zero=True)


def _has_number(hass: HomeAssistant, entity_id: str) -> bool:
    """Return True if the entity has a numeric state now."""
    state = hass.states.get(entity_id)
    return state is not None and _is_number(state.state)


def rest_value(
    hass: HomeAssistant,
    terms: list[Term],
    *,
    energy: bool,
    held: Mapping[str, float] | None = None,
) -> float | None:
    """Return the value of the terms now (kWh or W), as the template reads it.

    None when an input that is not `held` has no number, or one has a unit the
    template does not know.
    """
    total = 0.0
    for entity, sign in terms:
        value = _value(hass, entity, "energy" if energy else "power")
        if held is not None and entity in held:
            if not _has_number(hass, entity):
                value = held[entity]
            elif value is not None:
                value = max(value, held[entity])
        if value is None:
            return None
        total += sign * value
    return round(total, ENERGY_DECIMALS if energy else POWER_DECIMALS)


def _refused(key: str, **placeholders: str) -> ServiceValidationError:
    return ServiceValidationError(
        translation_domain=DOMAIN,
        translation_key=key,
        translation_placeholders=placeholders or None,
    )


def _entity_name(hass: HomeAssistant, entity_id: str) -> str:
    """Return the name a message calls an entity by."""
    state = hass.states.get(entity_id)
    name = state.attributes.get("friendly_name") if state is not None else None
    if not name and (entry := er.async_get(hass).async_get(entity_id)) is not None:
        name = entry.name or entry.original_name
    return str(name or entity_id)


def _read_last_row(
    hass: HomeAssistant, entity_id: str
) -> tuple[float, datetime] | None:
    """Return the last state in the statistics and until when it was read.

    Not converted: the unit it would be converted to is the entity's, which an
    unavailable entity may not tell. Runs in the executor.
    """
    for read, period in (
        (get_last_short_term_statistics, timedelta(minutes=5)),
        (get_last_statistics, timedelta(hours=1)),
    ):
        rows = read(hass, 1, entity_id, False, {"state"}).get(entity_id)  # noqa: FBT003
        if rows and isinstance(state := rows[0].get("state"), int | float):
            return float(state), dt_util.utc_from_timestamp(rows[0]["start"]) + period
    return None


def _read_last_energy(
    hass: HomeAssistant, entity_id: str, after: datetime | None
) -> float | None:
    """Return the last count (kWh) of a meter in the statistics (in the executor)."""
    metadata = get_metadata(hass, statistic_ids={entity_id}).get(entity_id)
    if metadata is None:
        return None
    factor = unit_factor(metadata[1]["unit_of_measurement"], "energy")
    row = _read_last_row(hass, entity_id)
    if factor is None or row is None or (after is not None and row[1] <= after):
        return None
    return round(row[0] * factor, ENERGY_DECIMALS + 1)


async def _async_last_energy(
    hass: HomeAssistant, entity_id: str, after: datetime | None = None
) -> float | None:
    """Return the last recorded count (kWh) of a meter, or None.

    It may be some minutes behind; one that was not read `after` that time is
    too old.
    """
    if "recorder" not in hass.config.components:
        return None
    return await get_instance(hass).async_add_executor_job(
        _read_last_energy, hass, entity_id, after
    )


async def _async_recorded_until(hass: HomeAssistant, entity_id: str) -> datetime | None:
    """Return until when the statistics have a state of `entity_id`, or None."""
    if "recorder" not in hass.config.components:
        return None
    row = await get_instance(hass).async_add_executor_job(
        _read_last_row, hass, entity_id
    )
    return row[1] if row is not None else None


def _without_number(hass: HomeAssistant, entities: Iterable[str]) -> set[str]:
    return {entity for entity in entities if not _has_number(hass, entity)}


async def async_rest_inputs(
    hass: HomeAssistant, helpers: CreatedHelpers, prefs: Prefs, parent: str
) -> RestInputs:
    """Return the formula terms of the rest device of `parent`, as saved.

    External statistics and inputs that reset every day (the parent, a
    source or a child: each night's drop would be booked) are looked up
    first, so the answer is the one a formula can rely on.
    """
    rests = helpers.rests()
    first = rest_inputs(prefs, parent, rests)
    if first.energy is None:
        return first
    # The terms end up in a template: anything that is no entity ID is not
    # countable (like an external statistic), a power sensor of that kind is
    # no power sensor.
    if not all(valid_entity_id(stat) for stat, _ in first.energy):
        return RestInputs(None, None, "external", "external")
    # Only what is no entity can be an external statistic (as the other
    # callers look them up); here that is nothing, so no lookup is needed.
    external = await async_external_statistics(
        hass, [stat for stat, _ in first.energy if not valid_entity_id(stat)]
    )
    daily = await async_daily_resetting(hass, [stat for stat, _ in first.energy])
    final = rest_inputs(prefs, parent, rests, external=set(external), daily=daily)
    if final.power is not None and not all(valid_entity_id(r) for r, _ in final.power):
        return RestInputs(final.energy, None, None, "no_power")
    return final


async def async_create_rest(  # noqa: PLR0913, PLR0917
    hass: HomeAssistant,
    helpers: CreatedHelpers,
    prefs: Prefs,
    parent: str,
    name: str,
    power_name: str,
) -> dict[str, str | None]:
    """Create the helpers of the rest device of `parent` (a statistic or `HOME`).

    Return `{"entity_id", "stat_rate"}`; `stat_rate` is None when a power
    sensor of the parent or a child is missing. The energy starts at 0: the
    offset is the negative of what the terms read now. A child without a
    number is held at its last count; without one, or without the parent's
    number, it is refused, naming the meters. Everything that can be
    refused is checked before a helper is made. If anything fails, a
    cancelled request too, the helpers made so far are removed again
    (shielded from a further cancel) and the error is raised.
    """
    if not name.strip() or not power_name.strip():
        raise _refused("rest_name_empty")
    if parent in counting_rests(prefs, helpers.rests()):
        raise _refused("rest_exists")
    inputs = await async_rest_inputs(hass, helpers, prefs, parent)
    if inputs.energy is None:
        if inputs.daily:
            meters = ", ".join(_entity_name(hass, entity) for entity in inputs.daily)
            raise _refused("rest_daily", meters=meters)
        raise _refused(f"rest_{inputs.energy_reason}")
    children = rest_child_stats(prefs, parent, helpers.rests())
    held = {
        entity: count
        for entity in sorted(_without_number(hass, children))
        if (count := await _async_last_energy(hass, entity)) is not None
    }
    value = rest_value(hass, inputs.energy, energy=True, held=held)
    if value is None:
        without = [
            _entity_name(hass, entity)
            for entity, _ in inputs.energy
            if entity not in held and _value(hass, entity, "energy") is None
        ]
        raise _refused("rest_inputs_unavailable", meters=", ".join(without))
    offset = -value
    made: list[str] = []
    try:
        entry_id, entity_id = await async_create_template(
            hass, name, rest_energy_template(inputs.energy, offset, held), "energy"
        )
        made.append(entry_id)
        # The device is the parent's rest by its energy entity; the record
        # carries what the formula was built from.
        await helpers.async_add(
            entry_id,
            {
                "kind": "rest_energy",
                "stat": entity_id,
                "entity_id": entity_id,
                "offset": offset,
                "inputs": [list(term) for term in inputs.energy],
                "held": held or None,
                "held_new": sorted(held) or None,
                "pending": False,
                "created": _now(),
            },
        )
        stat_rate = None
        if inputs.power is not None:
            power_entry_id, stat_rate = await async_create_template(
                hass, power_name, rest_power_template(inputs.power), "power"
            )
            made.append(power_entry_id)
            await helpers.async_add(
                power_entry_id,
                {
                    "kind": "rest_power",
                    "stat": entity_id,
                    "entity_id": stat_rate,
                    "inputs": [list(term) for term in inputs.power],
                    "gaps": True,
                    "pending": False,
                    "created": _now(),
                },
            )
    except Exception, asyncio.CancelledError:
        await asyncio.shield(helpers.async_undo(hass, made))
        raise
    return {"entity_id": entity_id, "stat_rate": stat_rate}


async def async_add_rest_power(
    hass: HomeAssistant,
    helpers: CreatedHelpers,
    prefs: Prefs,
    stat: str,
    name: str,
) -> str:
    """Create the power helper of the recorded rest device `stat`; return its ID.

    For a rest whose parent or children have power sensors only now. The
    panel then sets `stat_rate` of the device in its draft. A power helper
    remembered from before is forgotten: this one takes its place. A power
    helper that is kept but is not the device's `stat_rate` (added in a draft
    that was undone, or cleared on Home Assistant's energy page) is taken
    back instead of a new one: its formula is written, it is switched on, and
    an unsaved one counts as made now. Refused while `stat_rate` is it.
    """
    if not name.strip():
        raise _refused("rest_name_empty")
    helpers.async_refresh_rests()
    made = helpers.rest_helpers(stat)
    if "rest_energy" not in made:
        raise _refused("rest_unknown")
    device = next((d for d in prefs.get(KEY_DEVICES) or [] if d[STAT] == stat), None)
    power_id = made.get("rest_power")
    power = helpers.record(power_id) if power_id is not None else None
    if power is not None and (
        device is None or device.get(RATE) == power.get("entity_id")
    ):
        raise _refused("rest_power_exists")
    if device is None:
        raise _refused("rest_unknown")
    inputs = await async_rest_inputs(hass, helpers, prefs, rest_parent(device))
    if inputs.power is None:
        raise _refused(f"rest_{inputs.power_reason}")
    if power_id is not None and power is not None:
        return await _async_reuse_power(
            hass, helpers, made["rest_energy"], power_id, power, inputs.power
        )
    entry_id, entity_id = await async_create_template(
        hass, name, rest_power_template(inputs.power), "power"
    )
    try:
        await helpers.async_add(
            entry_id,
            {
                "kind": "rest_power",
                "stat": stat,
                "entity_id": entity_id,
                "inputs": [list(term) for term in inputs.power],
                "gaps": True,
                "pending": False,
                "created": _now(),
            },
        )
        if (helpers.record(made["rest_energy"]) or {}).get("removed_power"):
            await helpers.async_update_record(
                made["rest_energy"], {"removed_power": None}
            )
    except Exception, asyncio.CancelledError:
        await asyncio.shield(helpers.async_undo(hass, [entry_id]))
        raise
    return entity_id


# --- Keeping rest helpers in line ---------------------------------------------
# The energy record says what the template counts: `inputs` are its terms, or
# [] while it is parked (not counting, or `reason` why the energy cannot be
# counted). `pending` marks a formula waiting for its inputs to have numbers.
# A parked or pending helper is switched off (`none`, unavailable); whether it
# is, the helper's own options tell, not the record, so a failed write is done
# again. `last` is the state it had when it was switched off (None: the
# recorder's); the next formula goes on from it. `held` ({stat: kWh}) are the
# children written into the energy formula with their last count, as they had
# no number (or less than that), `held_new` those of them the formula never
# counted live; `resets` ({stat: time}) is when a child was found to have
# started again, so older statistics say nothing about it;
# `gaps` marks a power formula in which such a child counts as 0
# (0.14.0 wrote them without). `availability` keeps the
# user's own availability template while the helper is switched off.
# `saved` marks a helper a saved setting has used (the energy helper as a
# device, the power helper as its `stat_rate`), `created` when it was made.
# `removed_power` ({name, entity_id}) is the power helper a write deleted;
# it is made again with that entity ID once `stat_rate` is it again (undo).


def _lists(terms: list[Term] | None) -> list[list[Any]]:
    """Return terms as the record stores them."""
    return [list(term) for term in terms or []]


def _number(hass: HomeAssistant, entity_id: str) -> float | None:
    """Return the numeric state of an entity, None without a number."""
    state = hass.states.get(entity_id)
    if state is None:
        return None
    try:
        return float(state.state)
    except ValueError:
        return None


def _devices(prefs: Prefs) -> list[dict[str, Any]]:
    """Return the electricity devices of `prefs` that have a statistic."""
    return [
        device
        for device in prefs.get(KEY_DEVICES) or []
        if isinstance(device, dict) and isinstance(device.get(STAT), str)
    ]


async def _async_recorded_value(hass: HomeAssistant, entity_id: str) -> float | None:
    """Return the last state the recorder's statistics hold for `entity_id`.

    The short-term statistics first: Home Assistant books the next change of
    a `total` sensor against the state of the last one, so going on from it
    books no jump. Then the hourly statistics (kept longer). None without a
    recorder or data.
    """
    if "recorder" not in hass.config.components:
        return None
    for read in (get_last_short_term_statistics, get_last_statistics):
        rows = await get_instance(hass).async_add_executor_job(
            partial(read, convert_units=True, types={"state"}), hass, 1, entity_id
        )
        last = rows.get(entity_id)
        if last and isinstance(state := last[0].get("state"), int | float):
            return float(state)
    return None


async def _async_base(hass: HomeAssistant, record: Record, *, off: bool) -> float:
    """Return the state a rewritten energy formula goes on from.

    Counting, the helper's state; switched off, the `last` state before. Else
    (no number, or none kept) what the recorder holds, else 0.
    """
    entity_id = record["entity_id"]
    known = record.get("last") if off else _number(hass, entity_id)
    if isinstance(known, int | float):
        return float(known)
    recorded = await _async_recorded_value(hass, entity_id)
    return recorded if recorded is not None else 0.0


def _async_cancel_wait(runtime: EnergyFlowMapperData, stat: str) -> None:
    if (unsub := runtime.rest_waits.pop(stat, None)) is not None:
        unsub()


@callback
def _async_cancel_retry(runtime: EnergyFlowMapperData, stat: str) -> None:
    if (stop := runtime.rest_retries.pop(stat, None)) is not None:
        stop()


@callback
def _async_unwatch(runtime: EnergyFlowMapperData, stat: str) -> None:
    """Watch and remember nothing of the rest device `stat` any more."""
    _async_cancel_wait(runtime, stat)
    runtime.rest_gaps.pop(stat, None)


@callback
def _async_unwatch_gone(runtime: EnergyFlowMapperData, stats: set[str]) -> None:
    """Watch only the rest devices `stats`."""
    for stat in {*runtime.rest_waits, *runtime.rest_retries} - stats:
        _async_cancel_retry(runtime, stat)
        _async_unwatch(runtime, stat)


@callback
def async_cancel_rest_waits(runtime: EnergyFlowMapperData) -> None:
    """Stop waiting for the inputs of every rest device (on unload)."""
    for unsub in [*runtime.rest_waits.values(), *runtime.rest_retries.values()]:
        unsub()
    runtime.rest_waits.clear()
    runtime.rest_retries.clear()
    runtime.rest_gaps.clear()


def _loaded(hass: HomeAssistant, runtime: EnergyFlowMapperData) -> bool:
    """Return True while the entry of `runtime` is loaded."""
    return any(
        entry.state is ConfigEntryState.LOADED
        and getattr(entry, "runtime_data", None) is runtime
        for entry in hass.config_entries.async_entries(DOMAIN)
    )


async def async_resync(hass: HomeAssistant, runtime: EnergyFlowMapperData) -> None:
    """Sync all rest helpers with the saved settings; never deletes.

    For the waits, the setup and changes of the energy settings; it takes the
    lock itself. Nothing happens once the entry is unloaded.
    """
    try:
        async with runtime.lock:
            if not _loaded(hass, runtime):
                return
            prefs = await energy_access.async_get_prefs(hass)
            await async_sync(hass, runtime, prefs, delete=False)
    except Exception:
        _LOGGER.exception("Updating the rest devices failed")


def _async_retry(
    hass: HomeAssistant, runtime: EnergyFlowMapperData, stat: str
) -> CALLBACK_TYPE:
    """Sync again after `RETRY`; return what stops that."""

    @callback
    def _due(_now: datetime) -> None:
        _async_resync_soon(hass, runtime, stat)

    return async_call_later(hass, RETRY, _due)


@callback
def _async_resync_soon(
    hass: HomeAssistant, runtime: EnergyFlowMapperData, stat: str
) -> None:
    hass.async_create_task(async_resync(hass, runtime), f"{DOMAIN} rest device {stat}")


@callback
def _async_forget_gaps(runtime: EnergyFlowMapperData) -> None:
    """Forget the gaps of rest devices nothing watches any more."""
    for stat in set(runtime.rest_gaps) - set(runtime.rest_waits):
        del runtime.rest_gaps[stat]


@callback
def _async_retry_failed(
    hass: HomeAssistant,
    runtime: EnergyFlowMapperData,
    stat: str,
    device: dict[str, Any] | None,
) -> None:
    """Sync a rest device of the settings that failed again after `RETRY`.

    What was watched until then still is. Nothing to try without its helper.
    """
    if device is None or not _loaded(hass, runtime):
        return
    entry_id = runtime.helpers.rest_helpers(stat).get("rest_energy")
    if entry_id is None or hass.config_entries.async_get_entry(entry_id) is None:
        return
    runtime.rest_retries[stat] = _async_retry(hass, runtime, stat)


def _async_wait(  # noqa: PLR0913, PLR0917
    hass: HomeAssistant,
    runtime: EnergyFlowMapperData,
    stat: str,
    terms: list[Term],
    children: set[str],
    unknown: set[str],
) -> None:
    """Sync again once every input of `terms` that is really needed has a number.

    A child may miss, as the sync holds it at its last count; not one whose
    last count was not known (`unknown`): the sync tries again after `RETRY`.
    """
    _async_unwatch(runtime, stat)
    if not _loaded(hass, runtime):
        return

    @callback
    def _changed(event: Event[EventStateChangedData]) -> None:
        missing = _without_number(hass, children)
        if missing & unknown:
            return
        if rest_value(hass, terms, energy=True, held=dict.fromkeys(missing, 0)) is None:
            return
        _async_cancel_wait(runtime, stat)
        _async_resync_soon(hass, runtime, stat)

    unsub = async_track_state_change_event(
        hass, [entity for entity, _ in terms], _changed
    )
    stop_retry = _async_retry(hass, runtime, stat) if unknown else None

    @callback
    def _stop() -> None:
        unsub()
        if stop_retry is not None:
            stop_retry()

    runtime.rest_waits[stat] = _stop


def _state_energy(state: State | None) -> float | None:
    """Return a state in kWh, None without a number or a known unit."""
    if state is None or not _is_number(state.state):
        return None
    factor = unit_factor(state.attributes.get("unit_of_measurement"), "energy")
    return float(state.state) * factor if factor is not None else None


def _restarted(state: State | None, count: float | None) -> bool:
    """Return True if a meter seems to have started again, at `count` before.

    One that only counts up has once it reads less (more than rounding). A
    `total` may count down (a circuit with solar): only if nearly nothing is
    left of its count.
    """
    value = _state_energy(state)
    if state is None or value is None or count is None:
        return False
    if state.attributes.get("state_class") == "total":
        return abs(value) < RESTART_SHARE * count - COUNT_TOLERANCE
    return value < count - COUNT_TOLERANCE


def _last_count(held: float | None, gap: RestGap | None) -> float | None:
    """Return the last count of a child: seen before its gap, else the held one."""
    return gap.before if gap is not None and gap.before is not None else held


def _missing_since(hass: HomeAssistant, entity_id: str) -> datetime:
    """Return since when an entity has no number, as far as its state tells."""
    state = hass.states.get(entity_id)
    return state.last_changed if state is not None else dt_util.utcnow()


class _ChildWatch:
    """Syncs when the formula no longer fits what the children report.

    `GAP_GRACE` after one lost its number (it is then held); at once when a
    held one is back, or one is back with less than before (it is held until
    it reads the old count again, or for `GAP_GRACE`: then it started again).
    While the last count of a missing one is not known (`unknown`), after
    `RETRY`.
    """

    def __init__(  # noqa: PLR0913, PLR0917
        self,
        hass: HomeAssistant,
        runtime: EnergyFlowMapperData,
        stat: str,
        children: set[str],
        held: Mapping[str, float],
        unknown: set[str],
    ) -> None:
        """Take over the gaps the watch before has seen, and start."""
        self._hass = hass
        self._runtime = runtime
        self._stat = stat
        self._held = held
        self._unknown = unknown
        self._retry = dt_util.utcnow() + RETRY
        self._timer: CALLBACK_TYPE | None = None
        # What came back while the sync ran is still in here: seen by `_plan`.
        self._gaps = {
            entity: gap
            for entity, gap in runtime.rest_gaps.get(stat, {}).items()
            if entity in children
        }
        for entity in _without_number(hass, children) - set(self._gaps):
            self._gaps[entity] = RestGap(_missing_since(hass, entity), None)
        runtime.rest_gaps[stat] = self._gaps
        self._unsub = async_track_state_change_event(hass, children, self._changed)
        self._plan()

    @callback
    def stop(self) -> None:
        """Listen to nothing any more."""
        self._unsub()
        self._stop_timer()

    @callback
    def _stop_timer(self) -> None:
        if self._timer is not None:
            self._timer()
            self._timer = None

    def _count(self, entity: str) -> float | None:
        return _last_count(self._held.get(entity), self._gaps.get(entity))

    def _when(self, entity: str, now: datetime) -> datetime | None:
        """Return when the formula must change for a child; None if it fits."""
        gap = self._gaps.get(entity)
        count = self._count(entity)
        held = entity in self._held
        if not _has_number(self._hass, entity):
            if held:
                return now if count != self._held[entity] else None
            if gap is None or entity in self._unknown:
                return self._retry
            return gap.since + GAP_GRACE
        if held and _restarted(self._hass.states.get(entity), count):
            if gap is None or gap.low is None:
                self._gaps[entity] = RestGap(now, count, now)
                return now + GAP_GRACE
            return gap.low + GAP_GRACE
        return now

    @callback
    def _plan(self) -> None:
        self._stop_timer()
        now = dt_util.utcnow()
        due = [self._when(entity, now) for entity in {*self._held, *self._gaps}]
        times = [time for time in due if time is not None]
        if times and min(times) <= now:
            _async_resync_soon(self._hass, self._runtime, self._stat)
        elif times:
            self._timer = async_call_later(self._hass, min(times) - now, self._due)

    @callback
    def _due(self, _now: datetime) -> None:
        self._timer = None
        _async_resync_soon(self._hass, self._runtime, self._stat)

    @callback
    def _changed(self, event: Event[EventStateChangedData]) -> None:
        entity = event.data["entity_id"]
        old, new = event.data["old_state"], event.data["new_state"]
        had = old is not None and _is_number(old.state)
        has = new is not None and _is_number(new.state)
        gap = self._gaps.get(entity)
        count = self._count(entity)
        if had and has:
            if gap is None or gap.low is None or _restarted(new, count):
                return
            self._gaps[entity] = replace(gap, low=None)
        elif has:
            self._back(entity, new, gap)
        elif had:
            # A 0 for a moment is not its count.
            seen = None if _restarted(old, count) else _state_energy(old)
            before = seen if seen is not None else count
            since = gap.since if gap is not None else dt_util.utcnow()
            self._gaps[entity] = RestGap(since, before)
        else:
            return
        self._plan()

    @callback
    def _back(self, entity: str, state: State | None, gap: RestGap | None) -> None:
        """Note that a child has a number again."""
        self._unknown.discard(entity)
        count = self._count(entity)
        low = _restarted(state, count)
        if low or entity in self._held:
            now = dt_util.utcnow()
            since = gap.since if gap is not None else now
            self._gaps[entity] = RestGap(since, count, now if low else None)
        else:
            self._gaps.pop(entity, None)


def _async_watch(  # noqa: PLR0913, PLR0917
    hass: HomeAssistant,
    runtime: EnergyFlowMapperData,
    stat: str,
    children: set[str],
    held: Mapping[str, float],
    unknown: set[str],
) -> None:
    """Watch the children of a rest device; the watch before listened until now."""
    _async_cancel_wait(runtime, stat)
    if _loaded(hass, runtime):
        watch = _ChildWatch(hass, runtime, stat, children, held, unknown)
        runtime.rest_waits[stat] = watch.stop


async def _async_switch_off(  # noqa: PLR0913
    hass: HomeAssistant,
    helpers: CreatedHelpers,
    entry_id: str,
    record: Record,
    changes: dict[str, Any],
    *,
    step: float = 0.0,
) -> None:
    """Switch a helper off (`none`, unavailable) and save `changes` with it.

    A helper that was on hands its state over as `last` (energy; None if it
    has no number, then the recorder's counts), without a `step` in it that
    is no consumption, and the user's availability.
    The record is saved first; a failed write is done again at the next sync,
    as the helper's options still show it on.
    """
    off = is_switched_off(hass, entry_id)
    if not off:
        changes = {**changes, "availability": own_availability(hass, entry_id)}
        if record.get("kind") == "rest_energy":
            changes["held"] = None
            changes["held_new"] = None
            last = _number(hass, record["entity_id"])
            changes["last"] = last - step if last is not None else None
    if any(record.get(key) != value for key, value in changes.items()):
        await helpers.async_update_record(entry_id, changes)
    if not off:
        await async_update_template(hass, entry_id, NONE_TEMPLATE, available=False)


async def _async_rebase(  # noqa: PLR0913, PLR0917
    hass: HomeAssistant,
    runtime: EnergyFlowMapperData,
    stat: str,
    entry_id: str,
    record: Record,
    terms: list[Term],
    children: set[str],
) -> None:
    """Write the energy formula of `terms` so that the state goes on.

    A child without a number is held at its last count. While another input
    has no number the helper is switched off and waits for it.
    """
    helpers = runtime.helpers
    off = is_switched_off(hass, entry_id)
    # Not counted before (a new child, or the helper was off): what one of
    # these used until it is back cannot be told from what it used earlier.
    counted = set() if off else {entity for entity, _ in record.get("inputs") or []}
    found = await _async_counts(
        hass, runtime, stat, record, children, counted=counted, at_once=True
    )
    value = rest_value(hass, terms, energy=True, held=found.held)
    if value is None:
        changes = {"inputs": _lists(terms), "pending": True, "reason": None}
        await _async_switch_off(
            hass, helpers, entry_id, record, changes, step=found.step
        )
        _async_wait(hass, runtime, stat, terms, children, found.unknown)
        return
    now = None if off else _number(hass, record["entity_id"])
    base = (
        now - found.step
        if now is not None
        else await _async_base(hass, record, off=off)
    )
    offset = round(base - value, ENERGY_DECIMALS)
    await async_update_template(
        hass,
        entry_id,
        rest_energy_template(terms, offset, found.held),
        availability=record.get("availability"),
    )
    _forget_done(runtime, stat, found)
    await helpers.async_update_record(
        entry_id,
        {
            "inputs": _lists(terms),
            **found.record(),
            "offset": offset,
            "pending": False,
            "reason": None,
            "last": None,
            "availability": None,
        },
    )
    _async_watch(hass, runtime, stat, children, found.held, found.unknown)


def _held(record: Record) -> dict[str, float]:
    """Return the held children of an energy record: statistic -> kWh."""
    held = record.get("held")
    return dict(held) if isinstance(held, dict) else {}


def _held_new(record: Record) -> set[str]:
    """Return the held children the formula never counted live."""
    return set(record.get("held_new") or [])


@dataclass
class _Counts:
    """What a new energy formula counts for the children that need a look."""

    # Children to write with their last count, and those of them whose
    # consumption until they are back is not to be booked.
    held: dict[str, float] = field(default_factory=dict)
    new: set[str] = field(default_factory=set)
    # Children without a number whose last count is not known.
    unknown: set[str] = field(default_factory=set)
    resets: dict[str, str] = field(default_factory=dict)
    # The live count of those found now to have started again.
    restarted: dict[str, float] = field(default_factory=dict)
    # What the offset takes up when only these children change (kWh).
    shift: float = 0.0
    # What the helper's state has too much now, as it is no consumption (kWh).
    step: float = 0.0
    # The gaps the new formula has dealt with.
    done: dict[str, RestGap] = field(default_factory=dict)

    def record(self) -> dict[str, Any]:
        """Return the fields of the energy record."""
        return {
            "held": self.held or None,
            "held_new": sorted(self.new) or None,
            "resets": self.resets or None,
        }


async def _async_find_counts(  # noqa: PLR0913
    hass: HomeAssistant,
    runtime: EnergyFlowMapperData,
    stat: str,
    record: Record,
    children: set[str],
    *,
    counted: set[str],
) -> dict[str, RestGap]:
    """Return the gaps of `stat`, with the last counts the recorder knows.

    It is asked for a child without a number whose count before was not seen
    and, at the first sync after a start, for every child the formula counts:
    one may have started again meanwhile.
    """
    known = _held(record)
    resets = record.get("resets") or {}
    first = stat not in runtime.rest_gaps
    gaps = runtime.rest_gaps.setdefault(stat, {})
    # What the formula counts was recorded about as long as the rest itself;
    # a much older count says nothing about it.
    until = (
        await _async_recorded_until(hass, record["entity_id"])
        if first or gaps or _without_number(hass, children)
        else None
    )
    for entity in sorted(children - set(known)):
        if (gap := gaps.get(entity)) is not None:
            ask = gap.before is None
        else:
            compare = first and entity in counted and until is not None
            ask = compare or not _has_number(hass, entity)
        count = None
        if ask:
            limits = [
                dt_util.parse_datetime(resets[entity]) if entity in resets else None,
                until - STALE if until is not None and entity in counted else None,
            ]
            after = max((time for time in limits if time is not None), default=None)
            count = await _async_last_energy(hass, entity, after)
        # Read after the lookup; a watch may have seen more meanwhile.
        gap = gaps.get(entity)
        if gap is not None:
            if gap.before is None and count is not None:
                gaps[entity] = replace(gap, before=count)
        elif not _has_number(hass, entity):
            gaps[entity] = RestGap(_missing_since(hass, entity), count)
        elif _restarted(hass.states.get(entity), count):
            gaps[entity] = RestGap(dt_util.utcnow(), count)
    return gaps


def _started_again(gap: RestGap, now: datetime) -> bool:
    """Return True if a child reads less than before for long enough."""
    return gap.low is not None and now - gap.low >= GAP_GRACE


def _never_live(record: Record, entity: str, gap: RestGap | None) -> bool:
    """Return True for a held child no formula counted live, not back since."""
    count = _last_count(None, gap)
    return entity in _held_new(record) and (
        count is None or count <= _held(record).get(entity, 0.0)
    )


def _add_amounts(  # noqa: PLR0913
    found: _Counts,
    record: Record,
    entity: str,
    *,
    count: float,
    value: float | None,
    reset: bool,
) -> None:
    """Add what one counted child moves; `value` is None without a number."""
    before = _held(record).get(entity)
    live = value if value is not None else count
    following = found.held.get(entity, live)
    # What it really counted, as far as it is to be booked.
    if before is not None and entity in _held_new(record):
        real = before
    else:
        real = count if reset else following
    # What the helper's state has for it now.
    shown = max((c for c in (value, before) if c is not None), default=count)
    found.shift += following - real
    found.step += real - shown


async def _async_counts(  # noqa: PLR0913
    hass: HomeAssistant,
    runtime: EnergyFlowMapperData,
    stat: str,
    record: Record,
    children: set[str],
    *,
    counted: set[str],
    at_once: bool,
) -> _Counts:
    """Return what the next formula counts for children with a gap.

    `counted` are the children the formula counts now. A missing child is
    held after `GAP_GRACE` (`at_once`: now), one that is held stays so. Back,
    its live count is used again; what it counted meanwhile is booked, except
    for one the formula never counted live (`held_new`). One that is back
    with less than before is held too; only after `GAP_GRACE` it counts as
    started again, and the offset takes up the difference.
    """
    gaps = await _async_find_counts(
        hass, runtime, stat, record, children, counted=counted
    )
    # Nothing is awaited from here on.
    now = dt_util.utcnow()
    known = _held(record)
    found = _Counts(
        resets={e: t for e, t in (record.get("resets") or {}).items() if e in children}
    )
    for entity in sorted(children & {*known, *gaps}):
        gap = gaps.get(entity) or RestGap(now, known.get(entity))
        count = _last_count(known.get(entity), gap)
        missing = not _has_number(hass, entity)
        value = _value(hass, entity, "energy")
        reset = False
        if missing:
            if count is None:
                found.unknown.add(entity)
                continue
            if not (at_once or entity in known or now - gap.since >= GAP_GRACE):
                continue
            hold = True
        elif hold := _restarted(hass.states.get(entity), count):
            gap = gaps[entity] = RestGap(gap.since, count, gap.low or now)
            reset = _started_again(gap, now)
            hold = not reset
        if not hold:
            found.done[entity] = gap
        if reset and value is not None:
            found.resets[entity] = now.isoformat()
            found.restarted[entity] = value
        if count is None or (value is None and not missing):
            continue  # Nothing known to go on from, or an unknown unit.
        if hold:
            found.held[entity] = count
            if entity not in counted or _never_live(record, entity, gap):
                found.new.add(entity)
        if entity in counted:
            _add_amounts(found, record, entity, count=count, value=value, reset=reset)
    return found


@callback
def _forget_done(runtime: EnergyFlowMapperData, stat: str, found: _Counts) -> None:
    """Forget the gaps a written formula has dealt with.

    One that went on meanwhile stays; if its meter started again, with the
    count the formula goes on from now.
    """
    gaps = runtime.rest_gaps.get(stat, {})
    for entity, gap in found.done.items():
        if (seen := gaps.get(entity)) is gap:
            del gaps[entity]
        elif seen is not None and entity in found.restarted:
            gaps[entity] = RestGap(seen.since, found.restarted[entity])


async def _async_bridge_gaps(  # noqa: PLR0913, PLR0917
    hass: HomeAssistant,
    runtime: EnergyFlowMapperData,
    stat: str,
    entry_id: str,
    record: Record,
    terms: list[Term],
    children: set[str],
) -> None:
    """Hold children that went missing, let go of those that are back.

    The offset stays, so everything the other meters counted since is booked
    as if nothing had happened; it only takes up what is no consumption
    (`_async_counts`), so a child's return makes no step.
    """
    found = await _async_counts(
        hass, runtime, stat, record, children, counted=children, at_once=False
    )
    before = float(record.get("offset") or 0.0)
    offset = round(before + found.shift, ENERGY_DECIMALS + 1)
    if found.held != _held(record) or offset != before:
        await async_update_template(
            hass, entry_id, rest_energy_template(terms, offset, found.held)
        )
        _forget_done(runtime, stat, found)
        await runtime.helpers.async_update_record(
            entry_id, {**found.record(), "offset": offset}
        )
    else:
        _forget_done(runtime, stat, found)
    _async_watch(hass, runtime, stat, children, found.held, found.unknown)


async def _async_set_power(
    hass: HomeAssistant,
    helpers: CreatedHelpers,
    entry_id: str,
    record: Record,
    terms: list[Term] | None,
) -> None:
    """Write the power formula of `terms`; switched off without terms."""
    if _power_in_line(hass, entry_id, record, terms):
        return
    if not terms:
        await _async_switch_off(hass, helpers, entry_id, record, {"inputs": []})
        return
    await async_update_template(
        hass,
        entry_id,
        rest_power_template(terms),
        availability=record.get("availability"),
    )
    await helpers.async_update_record(
        entry_id, {"inputs": _lists(terms), "gaps": True, "availability": None}
    )


async def _async_reuse_power(  # noqa: PLR0913, PLR0917
    hass: HomeAssistant,
    helpers: CreatedHelpers,
    energy_id: str,
    power_id: str,
    power: Record,
    terms: list[Term],
) -> str:
    """Switch a kept power helper on with the formula of `terms`; return its entity.

    One no save used yet counts as made now, so a draft may hold it for
    `UNSAVED_GRACE` again.
    """
    await _async_set_power(hass, helpers, power_id, power, terms)
    if not power.get("saved"):
        await helpers.async_update_record(power_id, {"created": _now()})
    if (helpers.record(energy_id) or {}).get("removed_power"):
        await helpers.async_update_record(energy_id, {"removed_power": None})
    return str(power["entity_id"])


def _power_in_line(
    hass: HomeAssistant, entry_id: str, record: Record, terms: list[Term] | None
) -> bool:
    """Return True if the power helper counts `terms` (off without terms).

    One 0.14.0 wrote (without `gaps`) is not: a child without a number still
    stops it.
    """
    return (
        record.get("inputs") == _lists(terms)
        and (not terms or bool(record.get("gaps")))
        and is_switched_off(hass, entry_id) == (not terms)
    )


def _energy_in_line(
    hass: HomeAssistant, entry_id: str, record: Record, terms: list[Term] | None
) -> bool:
    """Return True if the energy helper counts `terms`, switched on."""
    return (
        terms is not None
        and not record.get("pending")
        and record.get("inputs") == _lists(terms)
        and not is_switched_off(hass, entry_id)
    )


async def _async_remove_helper(
    hass: HomeAssistant, helpers: CreatedHelpers, entry_id: str
) -> None:
    """Delete one of our helpers (if it still exists) and forget it."""
    if hass.config_entries.async_get_entry(entry_id) is not None:
        await hass.config_entries.async_remove(entry_id)
    await helpers.async_discard(entry_id)


def _taken(hass: HomeAssistant, entity_id: str) -> bool:
    """Return True if another entity has the entity ID `entity_id` now."""
    return (
        er.async_get(hass).async_get(entity_id) is not None
        or hass.states.get(entity_id) is not None
    )


class _IdTakenError(Exception):
    """The entity ID a removed rest device is made again with is taken."""


async def _async_forget_power(
    hass: HomeAssistant, helpers: CreatedHelpers, energy_id: str, power_id: str
) -> None:
    """Delete the power helper of a rest device; remember it for undo.

    It is remembered first, so a failure in between leaves the helper,
    which the next sync deletes again.
    """
    power = helpers.record(power_id) or {}
    if isinstance(entity := power.get("entity_id"), str):
        removed = {"name": _title(hass, power_id), "entity_id": entity}
        await helpers.async_update_record(energy_id, {"removed_power": removed})
    await _async_remove_helper(hass, helpers, power_id)


async def _async_recreate_power(
    hass: HomeAssistant,
    helpers: CreatedHelpers,
    stat: str,
    energy_id: str,
    removed: dict[str, Any],
) -> str | None:
    """Make the remembered power helper again with its entity ID; return its entry.

    It starts switched off; the sync then writes its formula. None while
    another entity has that ID (it is tried again at the next sync). If
    anything fails, the helper is removed again.
    """
    wanted = str(removed["entity_id"])
    if _taken(hass, wanted):
        return None
    name = str(removed.get("name") or wanted)
    entry_id, entity_id = await async_create_template(
        hass, name, NONE_TEMPLATE, "power", available=False
    )
    try:
        await helpers.async_add(
            entry_id,
            {
                "kind": "rest_power",
                "stat": stat,
                "entity_id": _async_rename(hass, entity_id, wanted),
                "inputs": [],
                "pending": False,
                "saved": True,
            },
        )
        await helpers.async_update_record(energy_id, {"removed_power": None})
    except Exception, asyncio.CancelledError:
        await asyncio.shield(helpers.async_undo(hass, [entry_id]))
        raise
    return entry_id


async def _async_sync_power(  # noqa: PLR0913
    hass: HomeAssistant,
    helpers: CreatedHelpers,
    stat: str,
    energy_id: str,
    device: dict[str, Any],
    *,
    delete: bool,
    moved: bool,
) -> str | None:
    """Bring the power helper of the rest device in line; return its entry ID.

    It is marked `saved` while it is the device's `stat_rate`. One that is
    not is deleted (`delete`) only if this write moved `stat_rate` away from
    it (`moved`) or it was never saved and is old; else it stays (switched
    off by the caller) and the panel hints. With `delete`, a remembered power
    helper is made again once `stat_rate` names it again.
    """
    rate = device.get(RATE)
    power_id = helpers.rest_helpers(stat).get("rest_power")
    power = helpers.record(power_id) if power_id is not None else None
    if power_id is not None and power is not None:
        if rate == power.get("entity_id"):
            if not power.get("saved"):
                await helpers.async_update_record(power_id, {"saved": True})
            return power_id
        stale = moved or (not power.get("saved") and not _young(power))
        if not (delete and stale):
            return power_id
        await _async_forget_power(hass, helpers, energy_id, power_id)
    removed = (helpers.record(energy_id) or {}).get("removed_power")
    if (
        delete
        and isinstance(removed, dict)
        and isinstance(rate, str)
        and removed.get("entity_id") == rate
    ):
        return await _async_recreate_power(hass, helpers, stat, energy_id, removed)
    return None


async def _async_sync_rest(  # noqa: PLR0913
    hass: HomeAssistant,
    runtime: EnergyFlowMapperData,
    prefs: Prefs,
    device: dict[str, Any],
    *,
    counting: bool,
    delete: bool,
    moved: bool = False,
) -> None:
    """Bring the helpers of the rest device `device` (in `prefs`) in line.

    Its energy record is marked `saved` (seen in the settings) and a removal
    remembered for it is forgotten (it is back with helpers; a power helper
    that removal deleted is remembered with the device). A power helper
    counts only while the device's `stat_rate` is it (`_async_sync_power`;
    `moved`: this write moved `stat_rate` away from it).
    """
    helpers = runtime.helpers
    stat = device[STAT]
    parent = rest_parent(device)
    made = helpers.rest_helpers(stat)
    energy_id = made["rest_energy"]
    record = helpers.record(energy_id) or {}
    if not record.get("saved"):
        await helpers.async_update_record(energy_id, {"saved": True})
    # Remembered from an earlier removal, it would count as one begun.
    earlier = await helpers.async_pop_removed(stat)
    if (
        earlier is not None
        and earlier["power_entity"] is not None
        and "rest_power" not in made
        and not record.get("removed_power")
    ):
        removed = {"name": earlier["power_name"], "entity_id": earlier["power_entity"]}
        await helpers.async_update_record(energy_id, {"removed_power": removed})
    power_id = await _async_sync_power(
        hass, helpers, stat, energy_id, device, delete=delete, moved=moved
    )
    if power_id is not None and hass.config_entries.async_get_entry(power_id) is None:
        power_id = None  # Deleted by hand: nothing to write.
    record = helpers.record(energy_id) or {}
    power = helpers.record(power_id) if power_id is not None else None
    powered = power is not None and device.get(RATE) == power.get("entity_id")
    if not counting:
        _async_unwatch(runtime, stat)
        if power_id is not None and power is not None:
            await _async_set_power(hass, helpers, power_id, power, None)
        await _async_park(hass, helpers, energy_id, record, None)
        return
    # The settings alone show most changes; only then are the inputs looked
    # up in the recorder (external statistics, daily resets).
    pure = rest_inputs(prefs, parent, helpers.rests())
    children = rest_child_stats(prefs, parent, helpers.rests())
    if (
        pure.energy is not None
        and _energy_in_line(hass, energy_id, record, pure.energy)
        and (
            power_id is None
            or power is None
            or _power_in_line(hass, power_id, power, pure.power if powered else None)
        )
    ):
        await _async_bridge_gaps(
            hass, runtime, stat, energy_id, record, pure.energy, children
        )
        return
    inputs = await async_rest_inputs(hass, helpers, prefs, parent)
    # A failure of the power must not stop the energy.
    failure: Exception | None = None
    if power_id is not None and power is not None:
        terms = inputs.power if powered else None
        try:
            await _async_set_power(hass, helpers, power_id, power, terms)
        except Exception as err:  # noqa: BLE001
            failure = err
    if inputs.energy is None:
        _async_unwatch(runtime, stat)
        await _async_park(hass, helpers, energy_id, record, inputs.energy_reason)
    else:
        update = (
            _async_bridge_gaps
            if _energy_in_line(hass, energy_id, record, inputs.energy)
            else _async_rebase
        )
        await update(hass, runtime, stat, energy_id, record, inputs.energy, children)
    if failure is not None:
        raise failure


async def _async_park(
    hass: HomeAssistant,
    helpers: CreatedHelpers,
    entry_id: str,
    record: Record,
    reason: str | None,
) -> None:
    """Park the energy helper: switched off, nothing booked, nothing waited for."""
    changes = {"inputs": [], "pending": False, "reason": reason}
    await _async_switch_off(hass, helpers, entry_id, record, changes)


def _title(hass: HomeAssistant, entry_id: str | None) -> str:
    entry = hass.config_entries.async_get_entry(entry_id) if entry_id else None
    return entry.title if entry is not None else ""


def _backup_devices(runtime: EnergyFlowMapperData) -> list[list[Any]]:
    """Return the device lists of the stored backups, newest first."""
    backups = runtime.backups
    lists: list[list[Any]] = []
    for entry in backups.entries():
        backup = backups.get(entry["id"])
        if backup is not None and isinstance(
            devices := backup["data"].get(KEY_DEVICES), list
        ):
            lists.append(devices)
    return lists


def _stats(devices: list[Any]) -> set[str]:
    """Return the statistics of the devices in `devices`."""
    return {
        device[STAT]
        for device in devices
        if isinstance(device, dict) and isinstance(device.get(STAT), str)
    }


def _was_saved(runtime: EnergyFlowMapperData, stat: str, backed_up: set[str]) -> bool:
    """Return True if the rest device `stat` was in the settings once.

    Marked `saved` by a sync; a record from before that mark counts as saved
    while a backup (`backed_up`: their statistics) holds the device.
    """
    helpers = runtime.helpers
    record = helpers.record(helpers.rest_helpers(stat)["rest_energy"]) or {}
    return bool(record.get("saved")) or stat in backed_up


def _removed_parent(runtime: EnergyFlowMapperData, stat: str) -> str:
    """Return the parent of `stat` in the newest backup that has it (else Home)."""
    for devices in _backup_devices(runtime):
        for device in devices:
            if isinstance(device, dict) and device.get(STAT) == stat:
                return rest_parent(device)
    return HOME


async def _async_remove_rest(
    hass: HomeAssistant, runtime: EnergyFlowMapperData, stat: str
) -> None:
    """Delete the helpers of the rest device `stat`; remember it for undo.

    It is remembered first and the energy helper goes last, so a failure in
    between is finished by the next sync.
    """
    helpers = runtime.helpers
    made = helpers.rest_helpers(stat)
    energy = helpers.record(made["rest_energy"]) or {}
    power_id = made.get("rest_power")
    power = helpers.record(power_id) if power_id is not None else None
    item = RemovedRest(
        stat=stat,
        name=_title(hass, made["rest_energy"]),
        power_name=_title(hass, power_id),
        energy_entity=energy["entity_id"],
        power_entity=power["entity_id"] if power is not None else None,
        parent=_removed_parent(runtime, stat),
    )
    # A power helper deleted by an earlier, failed attempt is still known, as
    # is one a write deleted before (`removed_power`).
    earlier = next((i for i in helpers.removed_rests() if i["stat"] == stat), None)
    removed = energy.get("removed_power")
    if earlier is not None and item["power_entity"] is None:
        item["power_name"] = earlier["power_name"]
        item["power_entity"] = earlier["power_entity"]
    if item["power_entity"] is None and isinstance(removed, dict):
        item["power_name"] = str(removed.get("name") or "")
        item["power_entity"] = removed.get("entity_id")
    await helpers.async_add_removed(item)
    if power_id is not None:
        await _async_remove_helper(hass, helpers, power_id)
    await _async_remove_helper(hass, helpers, made["rest_energy"])


def _async_rename(hass: HomeAssistant, entity_id: str, wanted: str) -> str:
    """Give a recreated helper its old entity ID back."""
    if entity_id != wanted:
        er.async_get(hass).async_update_entity(entity_id, new_entity_id=wanted)
    return wanted


async def _async_recreate(
    hass: HomeAssistant,
    helpers: CreatedHelpers,
    item: RemovedRest,
    device: dict[str, Any],
) -> None:
    """Make the helpers of a removed rest device again, with its entity IDs.

    They start switched off and pending; the sync then writes the formula
    that goes on from the recorder's last value. The power helper only comes
    back while the device's `stat_rate` is it and its entity ID is free; else
    the energy record remembers it (`removed_power`). If anything fails, the
    helpers made so far are removed again and the device stays on the list.
    Raises `_IdTakenError` (nothing made) while another entity has the energy
    helper's entity ID.
    """
    if _taken(hass, item["energy_entity"]):
        raise _IdTakenError(item["energy_entity"])
    power_entity = item["power_entity"]
    with_power = (
        power_entity is not None
        and device.get(RATE) == power_entity
        and not _taken(hass, power_entity)
    )
    made: list[str] = []
    try:
        entry_id, entity_id = await async_create_template(
            hass, item["name"], NONE_TEMPLATE, "energy", available=False
        )
        made.append(entry_id)
        records = [
            (
                entry_id,
                {
                    "kind": "rest_energy",
                    "stat": item["stat"],
                    "entity_id": _async_rename(hass, entity_id, item["energy_entity"]),
                    "offset": 0.0,
                    "inputs": [],
                    "pending": True,
                    **(
                        {
                            "removed_power": {
                                "name": item["power_name"],
                                "entity_id": power_entity,
                            }
                        }
                        if power_entity is not None and not with_power
                        else {}
                    ),
                },
            )
        ]
        if with_power and power_entity is not None:
            power_name = item["power_name"] or f"{item['name']} power"
            power_id, made_power = await async_create_template(
                hass, power_name, NONE_TEMPLATE, "power", available=False
            )
            made.append(power_id)
            records.append(
                (
                    power_id,
                    {
                        "kind": "rest_power",
                        "stat": item["stat"],
                        "entity_id": _async_rename(hass, made_power, power_entity),
                        "inputs": [],
                        "pending": False,
                    },
                )
            )
        for made_id, record in records:
            await helpers.async_add(made_id, record)
    except Exception, asyncio.CancelledError:
        await asyncio.shield(helpers.async_undo(hass, made))
        raise
    await helpers.async_pop_removed(item["stat"])


def _first(devices: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """Return stat -> the first device with that statistic."""
    return {d[STAT]: d for d in reversed(devices)}


def _rate_moved(
    before: dict[str, Any] | None, sent: dict[str, Any] | None, power: Record | None
) -> bool:
    """Return True if a write moved `stat_rate` away from the power helper.

    `before` and `sent` are the device in the settings before the write and
    in what it sent (None: not there).
    """
    entity = power.get("entity_id") if power is not None else None
    return (
        entity is not None
        and before is not None
        and before.get(RATE) == entity
        and (sent.get(RATE) if sent is not None else None) != entity
    )


async def async_sync(  # noqa: PLR0913
    hass: HomeAssistant,
    runtime: EnergyFlowMapperData,
    prefs: Prefs,
    *,
    delete: bool,
    before: Prefs | None = None,
    written: Prefs | None = None,
) -> list[str]:
    """Bring every recorded rest helper in line with `prefs`; never writes them.

    The caller holds `runtime.lock`. First the records take the entity IDs
    the registry has now (renamed helpers). For each rest device: in
    `prefs`, it is marked saved; not the counting rest of its parent, it is
    unavailable; else its formulas follow the settings, the energy without a
    step. A power helper that is not the device's `stat_rate` is unavailable;
    it is deleted only with `delete` when this write moved `stat_rate` away
    from it or it was never saved and is old. Gone from `prefs`, its helpers
    are deleted and it is remembered for undo only with `delete` and only if
    this write removed it (in `before`, the settings before a panel write,
    and not in `written`, what the write sent, default `prefs`; None for a
    retry), it was never saved and is old (made for a draft that was
    discarded: a draft may still hold a young one) or its removal was begun;
    else they are left alone and the panel hints. With `delete` the
    remembered rest devices back in `prefs` are made again, unless another
    entity has their entity ID (`runtime.rest_taken`, a problem the panel
    shows). Remembered ones no backup and no setting refers to are forgotten.

    A rest that fails is logged and its stat returned; the others go on.
    """
    helpers = runtime.helpers
    helpers.async_refresh_rests()
    devices = _first(_devices(prefs))
    prefs = {**prefs, KEY_DEVICES: _devices(prefs)}
    old = _first(_devices(before)) if before is not None else {}
    sent = _first(_devices(written)) if written is not None else devices
    removed_now = set(old) - set(sent)
    removing = {item["stat"] for item in helpers.removed_rests()}
    backed_up: set[str] = set()
    for backup_devices in _backup_devices(runtime):
        backed_up |= _stats(backup_devices)
    failed: list[str] = []
    if delete:
        runtime.rest_taken.clear()
        recorded = set(helpers.rests())
        for item in helpers.removed_rests():
            if (device := devices.get(item["stat"])) is not None and (
                item["stat"] not in recorded
            ):
                try:
                    await _async_recreate(hass, helpers, item, device)
                except _IdTakenError:
                    runtime.rest_taken[item["stat"]] = rest_parent(device)
                except Exception:
                    _LOGGER.exception("Rest device %s could not be made", item["stat"])
                    failed.append(item["stat"])
    rests = helpers.rests()
    _async_unwatch_gone(runtime, set(rests) & set(devices))
    counting = counting_rests(prefs, rests)
    for stat in rests:
        _async_cancel_retry(runtime, stat)
        device = devices.get(stat)
        try:
            if device is not None:
                power_id = helpers.rest_helpers(stat).get("rest_power")
                await _async_sync_rest(
                    hass,
                    runtime,
                    prefs,
                    device,
                    counting=counting.get(rest_parent(device)) == stat,
                    delete=delete,
                    moved=_rate_moved(
                        old.get(stat),
                        sent.get(stat),
                        helpers.record(power_id) if power_id is not None else None,
                    ),
                )
            elif delete and (
                stat in removed_now
                or stat in removing
                or not (
                    _was_saved(runtime, stat, backed_up) or _young_rest(runtime, stat)
                )
            ):
                await _async_remove_rest(hass, runtime, stat)
        except Exception:
            _LOGGER.exception("Rest device %s could not be updated", stat)
            failed.append(stat)
            _async_retry_failed(hass, runtime, stat, device)
    _async_forget_gaps(runtime)
    try:
        await helpers.async_prune_removed(set(devices) | backed_up)
    except Exception:
        _LOGGER.exception("Forgetting removed rest devices failed")
    return failed


def _young_rest(runtime: EnergyFlowMapperData, stat: str) -> bool:
    """Return True if the energy helper of the rest device `stat` is young."""
    helpers = runtime.helpers
    return _young(helpers.record(helpers.rest_helpers(stat)["rest_energy"]) or {})


async def async_delete_removed_rest(
    hass: HomeAssistant, runtime: EnergyFlowMapperData, prefs: Prefs, stat: str
) -> None:
    """Delete the helpers of the rest device `stat`, removed outside the panel.

    Only for a recorded rest device that is not in `prefs`; it is remembered
    for undo like one a save removed. The caller holds `runtime.lock`.
    """
    runtime.helpers.async_refresh_rests()
    if stat not in runtime.helpers.rests() or stat in {
        device[STAT] for device in _devices(prefs)
    }:
        raise _refused("rest_not_removed")
    _async_cancel_wait(runtime, stat)
    await _async_remove_rest(hass, runtime, stat)


async def async_delete_unused_power(
    hass: HomeAssistant, runtime: EnergyFlowMapperData, prefs: Prefs, stat: str
) -> None:
    """Delete the power helper of the rest device `stat` its `stat_rate` no longer is.

    Only for a recorded rest device in `prefs` (`stat_rate` changed or
    cleared outside the panel); it is remembered with the device for undo.
    The caller holds `runtime.lock`.
    """
    helpers = runtime.helpers
    helpers.async_refresh_rests()
    device = _first(_devices(prefs)).get(stat)
    made = helpers.rest_helpers(stat)
    power_id = made.get("rest_power")
    power = helpers.record(power_id) if power_id is not None else None
    if (
        device is None
        or power_id is None
        or power is None
        or device.get(RATE) == power.get("entity_id")
    ):
        raise _refused("rest_power_in_use")
    await _async_forget_power(hass, helpers, made["rest_energy"], power_id)


def rest_parents(runtime: EnergyFlowMapperData, prefs: Prefs) -> dict[str, str]:
    """Return the counting rest devices of `prefs`: stat -> parent (or `HOME`)."""
    runtime.helpers.async_refresh_rests()
    prefs = {**prefs, KEY_DEVICES: _devices(prefs)}
    counting = counting_rests(prefs, runtime.helpers.rests())
    return {stat: parent for parent, stat in counting.items()}


def rest_status(runtime: EnergyFlowMapperData, prefs: Prefs) -> dict[str, Any]:
    """Return what the panel shows about the recorded rest devices.

    Stat -> `{"parent", "power", "power_unused", "problem"}` for those in
    `prefs`: `power` is the power helper's entity or None, `power_unused`
    True when a saved power helper is not the device's `stat_rate` any more
    (changed outside the panel; it is switched off); `problem` None,
    `not_counting`, `pending`, `id_taken` (a removed rest device back in the
    settings cannot be made again: another entity has its entity ID) or the
    reason the energy cannot be counted. `"removed_outside"`: the recorded
    rest devices not in `prefs`, and `"unsaved"` those of them no saved
    setting has held yet (a draft's, no hint).
    """
    helpers = runtime.helpers
    helpers.async_refresh_rests()
    rests = helpers.rests()
    devices = _first(_devices(prefs))
    prefs = {**prefs, KEY_DEVICES: _devices(prefs)}
    counting = counting_rests(prefs, rests)
    backed_up: set[str] = set()
    for backup_devices in _backup_devices(runtime):
        backed_up |= _stats(backup_devices)
    status: dict[str, Any] = {}
    removed: list[str] = []
    unsaved: list[str] = []
    for stat in rests:
        device = devices.get(stat)
        if device is None:
            removed.append(stat)
            if not _was_saved(runtime, stat, backed_up):
                unsaved.append(stat)
            continue
        parent = rest_parent(device)
        made = helpers.rest_helpers(stat)
        record = helpers.record(made["rest_energy"]) or {}
        power = helpers.record(made["rest_power"]) if "rest_power" in made else None
        problem: str | None
        if counting.get(parent) != stat:
            problem = "not_counting"
        elif record.get("pending"):
            problem = "pending"
        else:
            problem = rest_inputs(prefs, parent, rests).energy_reason or record.get(
                "reason"
            )
        status[stat] = {
            "parent": parent,
            "power": power["entity_id"] if power is not None else None,
            "power_unused": power is not None
            and bool(power.get("saved"))
            and device.get(RATE) != power.get("entity_id"),
            "problem": problem,
        }
    for stat, parent in runtime.rest_taken.items():
        if stat in devices and stat not in status:
            status[stat] = {
                "parent": parent,
                "power": None,
                "power_unused": False,
                "problem": "id_taken",
            }
    status["removed_outside"] = removed
    status["unsaved"] = unsaved
    return status
