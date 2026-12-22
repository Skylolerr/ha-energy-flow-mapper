"""Rest devices: a device's untracked consumption as a child device.

A rest device stands for what a meter counts beyond its children: the meter
minus the energy of the devices below it. Home Assistant's energy settings
have no such value, so it is a template helper, built from the terms of
`hierarchy.rest_inputs`. The templates read every input in kWh or W with the
solar setup's builder, so they convert units at render time with Home
Assistant's own factors and are `none` (unknown) while an input has no number
or an unknown unit.

`async_sync` keeps the recorded rest helpers in line with the energy settings
(it never writes them). The energy helper is a difference of lifetime
counters, so only its changes count: whenever its formula changes, the offset
is chosen so the state goes on from where it was.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import timedelta
from functools import partial
from typing import TYPE_CHECKING, Any

from homeassistant.components.recorder.statistics import (
    get_last_short_term_statistics,
    get_last_statistics,
)
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import (
    Event,
    EventStateChangedData,
    HomeAssistant,
    callback,
    valid_entity_id,
)
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.event import async_track_state_change_event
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
    rest_inputs,
    rest_parent,
)
from .solar_setup import (
    ENERGY_DECIMALS,
    POWER_DECIMALS,
    _template,
    _Term,
    _value,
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


def rest_energy_template(terms: list[Term], offset: float) -> str:
    """Return the template of a rest device's energy (kWh, 3 decimals).

    The signed sum of `terms` plus `offset` (kWh), which lifts the starting
    value; `none` while an input has no number or an unknown unit. A value
    that rounds to 0 reads 0.0, never -0.0.
    """
    return _template(_terms(terms), energy=True, offset=offset, plain_zero=True)


def rest_power_template(terms: list[Term]) -> str:
    """Return the template of a rest device's power (W, 1 decimal)."""
    return _template(_terms(terms), energy=False, plain_zero=True)


def rest_value(hass: HomeAssistant, terms: list[Term], *, energy: bool) -> float | None:
    """Return the value of the terms now (kWh or W), as the template reads it.

    None when an input has no number or a unit the template does not know.
    """
    total = 0.0
    for entity, sign in terms:
        value = _value(hass, entity, "energy" if energy else "power")
        if value is None:
            return None
        total += sign * value
    return round(total, ENERGY_DECIMALS if energy else POWER_DECIMALS)


def _refused(key: str) -> ServiceValidationError:
    return ServiceValidationError(translation_domain=DOMAIN, translation_key=key)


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
    offset is the negative of what the terms read now. Everything that can be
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
        raise _refused(f"rest_{inputs.energy_reason}")
    value = rest_value(hass, inputs.energy, energy=True)
    if value is None:
        raise _refused("rest_inputs_unavailable")
    offset = -value
    made: list[str] = []
    try:
        entry_id, entity_id = await async_create_template(
            hass, name, rest_energy_template(inputs.energy, offset), "energy"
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
# recorder's); the next formula goes on from it. `availability` keeps the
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
def async_cancel_rest_waits(runtime: EnergyFlowMapperData) -> None:
    """Stop waiting for the inputs of every rest device (on unload)."""
    for unsub in runtime.rest_waits.values():
        unsub()
    runtime.rest_waits.clear()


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


def _async_wait(
    hass: HomeAssistant, runtime: EnergyFlowMapperData, stat: str, terms: list[Term]
) -> None:
    """Sync again once every input of `terms` has a number."""

    @callback
    def _changed(event: Event[EventStateChangedData]) -> None:
        if rest_value(hass, terms, energy=True) is None:
            return
        _async_cancel_wait(runtime, stat)
        hass.async_create_task(
            async_resync(hass, runtime), f"{DOMAIN} rest device {stat}"
        )

    _async_cancel_wait(runtime, stat)
    runtime.rest_waits[stat] = async_track_state_change_event(
        hass, [entity for entity, _ in terms], _changed
    )


async def _async_switch_off(
    hass: HomeAssistant,
    helpers: CreatedHelpers,
    entry_id: str,
    record: Record,
    changes: dict[str, Any],
) -> None:
    """Switch a helper off (`none`, unavailable) and save `changes` with it.

    A helper that was on hands its state over as `last` (energy; None if it
    has no number, then the recorder's counts) and the user's availability.
    The record is saved first; a failed write is done again at the next sync,
    as the helper's options still show it on.
    """
    off = is_switched_off(hass, entry_id)
    if not off:
        changes = {**changes, "availability": own_availability(hass, entry_id)}
        if record.get("kind") == "rest_energy":
            changes["last"] = _number(hass, record["entity_id"])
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
) -> None:
    """Write the energy formula of `terms` so that the state goes on.

    While an input has no number the helper is switched off and waits for it.
    """
    helpers = runtime.helpers
    value = rest_value(hass, terms, energy=True)
    if value is None:
        changes = {"inputs": _lists(terms), "pending": True, "reason": None}
        await _async_switch_off(hass, helpers, entry_id, record, changes)
        _async_wait(hass, runtime, stat, terms)
        return
    off = is_switched_off(hass, entry_id)
    offset = round(await _async_base(hass, record, off=off) - value, ENERGY_DECIMALS)
    await async_update_template(
        hass,
        entry_id,
        rest_energy_template(terms, offset),
        availability=record.get("availability"),
    )
    await helpers.async_update_record(
        entry_id,
        {
            "inputs": _lists(terms),
            "offset": offset,
            "pending": False,
            "reason": None,
            "last": None,
            "availability": None,
        },
    )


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
        entry_id, {"inputs": _lists(terms), "availability": None}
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
    """Return True if the power helper counts `terms` (off without terms)."""
    return record.get("inputs") == _lists(terms) and is_switched_off(
        hass, entry_id
    ) == (not terms)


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
    record = helpers.record(energy_id) or {}
    power = helpers.record(power_id) if power_id is not None else None
    powered = power is not None and device.get(RATE) == power.get("entity_id")
    if not counting:
        if power_id is not None and power is not None:
            await _async_set_power(hass, helpers, power_id, power, None)
        await _async_park(hass, helpers, energy_id, record, None)
        return
    # The settings alone show most changes; only then are the inputs looked
    # up in the recorder (external statistics, daily resets).
    pure = rest_inputs(prefs, parent, helpers.rests())
    if _energy_in_line(hass, energy_id, record, pure.energy) and (
        power_id is None
        or power is None
        or _power_in_line(hass, power_id, power, pure.power if powered else None)
    ):
        return
    inputs = await async_rest_inputs(hass, helpers, prefs, parent)
    if power_id is not None and power is not None:
        terms = inputs.power if powered else None
        await _async_set_power(hass, helpers, power_id, power, terms)
    if inputs.energy is None:
        await _async_park(hass, helpers, energy_id, record, inputs.energy_reason)
        return
    if not _energy_in_line(hass, energy_id, record, inputs.energy):
        await _async_rebase(hass, runtime, stat, energy_id, record, inputs.energy)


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
    for stat in [stat for stat in runtime.rest_waits if stat not in rests]:
        _async_cancel_wait(runtime, stat)
    counting = counting_rests(prefs, rests)
    for stat in rests:
        _async_cancel_wait(runtime, stat)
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
