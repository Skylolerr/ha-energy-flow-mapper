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


def _terms(terms: list[Term]) -> list[_Term]:
    """Return the template inputs of `terms`, named i0, i1, ..."""
    return [_Term(f"i{n}", entity, sign) for n, (entity, sign) in enumerate(terms)]


def rest_energy_template(terms: list[Term], offset: float) -> str:
    """Return the template of a rest device's energy (kWh, 3 decimals).

    The signed sum of `terms` plus `offset` (kWh), which lifts the starting
    value; `none` while an input has no number or an unknown unit.
    """
    return _template(_terms(terms), energy=True, offset=offset)


def rest_power_template(terms: list[Term]) -> str:
    """Return the template of a rest device's power (W, 1 decimal)."""
    return _template(_terms(terms), energy=False)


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
    external = await async_external_statistics(hass, [stat for stat, _ in first.energy])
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
    panel then sets `stat_rate` of the device in its draft.
    """
    if not name.strip():
        raise _refused("rest_name_empty")
    made = helpers.rest_helpers(stat)
    if "rest_energy" not in made:
        raise _refused("rest_unknown")
    if "rest_power" in made:
        raise _refused("rest_power_exists")
    device = next((d for d in prefs.get(KEY_DEVICES) or [] if d[STAT] == stat), None)
    if device is None:
        raise _refused("rest_unknown")
    inputs = await async_rest_inputs(hass, helpers, prefs, rest_parent(device))
    if inputs.power is None:
        raise _refused(f"rest_{inputs.power_reason}")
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
            },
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


async def _async_sync_rest(  # noqa: PLR0913
    hass: HomeAssistant,
    runtime: EnergyFlowMapperData,
    prefs: Prefs,
    device: dict[str, Any],
    *,
    counting: bool,
    delete: bool,
) -> None:
    """Bring the helpers of the rest device `device` (in `prefs`) in line.

    Its energy record is marked `saved` (seen in the settings) and a removal
    remembered for it is forgotten (it is back with helpers). A power helper
    counts only while the device's `stat_rate` is it; else it is deleted
    (`delete`) or switched off.
    """
    helpers = runtime.helpers
    stat = device[STAT]
    parent = rest_parent(device)
    made = helpers.rest_helpers(stat)
    energy_id = made["rest_energy"]
    record = helpers.record(energy_id) or {}
    if not record.get("saved"):
        await helpers.async_update_record(energy_id, {"saved": True})
        record["saved"] = True
    # Remembered from an earlier removal, it would count as one begun.
    await helpers.async_pop_removed(stat)
    power_id = made.get("rest_power")
    power = helpers.record(power_id) if power_id is not None else None
    stale_power = power is not None and device.get(RATE) != power.get("entity_id")
    if power_id is not None and stale_power and delete:
        await _async_remove_helper(hass, helpers, power_id)
        power_id = power = None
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
    # A power helper deleted by an earlier, failed attempt is still known.
    earlier = next((i for i in helpers.removed_rests() if i["stat"] == stat), None)
    if earlier is not None and item["power_entity"] is None:
        item["power_name"] = earlier["power_name"]
        item["power_entity"] = earlier["power_entity"]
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
    back while the device's `stat_rate` is it. If anything fails, the helpers
    made so far are removed again and the device stays on the list.
    """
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
                },
            )
        ]
        if (
            item["power_entity"] is not None
            and device.get(RATE) == item["power_entity"]
        ):
            power_name = item["power_name"] or f"{item['name']} power"
            power_id, power_entity = await async_create_template(
                hass, power_name, NONE_TEMPLATE, "power", available=False
            )
            made.append(power_id)
            records.append(
                (
                    power_id,
                    {
                        "kind": "rest_power",
                        "stat": item["stat"],
                        "entity_id": _async_rename(
                            hass, power_entity, item["power_entity"]
                        ),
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


async def async_sync(
    hass: HomeAssistant,
    runtime: EnergyFlowMapperData,
    prefs: Prefs,
    *,
    delete: bool,
    before: Prefs | None = None,
) -> list[str]:
    """Bring every recorded rest helper in line with `prefs`; never writes them.

    The caller holds `runtime.lock`. For each rest device: in `prefs`, it is
    marked saved; not the counting rest of its parent, it is unavailable;
    else its formulas follow the settings, the energy without a step. A power
    helper that is not the device's `stat_rate` is deleted (`delete`) or
    unavailable. Gone from `prefs`, its helpers are deleted and it is
    remembered for undo only with `delete` and only if this write removed it
    (in `before`, the settings before a panel write; None for a retry), it
    was never saved (made for a draft that was discarded) or its removal was
    begun; else they are left alone and the panel hints. With `delete` the
    remembered rest devices back in `prefs` are made again. Remembered ones
    no backup and no setting refers to are forgotten.

    A rest that fails is logged and its stat returned; the others go on.
    """
    helpers = runtime.helpers
    devices = {d[STAT]: d for d in reversed(_devices(prefs))}
    prefs = {**prefs, KEY_DEVICES: _devices(prefs)}
    removed_now = _stats(_devices(before)) if before is not None else set()
    removing = {item["stat"] for item in helpers.removed_rests()}
    backed_up: set[str] = set()
    for backup_devices in _backup_devices(runtime):
        backed_up |= _stats(backup_devices)
    failed: list[str] = []
    if delete:
        recorded = set(helpers.rests())
        for item in helpers.removed_rests():
            if (device := devices.get(item["stat"])) is not None and (
                item["stat"] not in recorded
            ):
                try:
                    await _async_recreate(hass, helpers, item, device)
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
                await _async_sync_rest(
                    hass,
                    runtime,
                    prefs,
                    device,
                    counting=counting.get(rest_parent(device)) == stat,
                    delete=delete,
                )
            elif delete and (
                stat in removed_now
                or stat in removing
                or not _was_saved(runtime, stat, backed_up)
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


async def async_delete_removed_rest(
    hass: HomeAssistant, runtime: EnergyFlowMapperData, prefs: Prefs, stat: str
) -> None:
    """Delete the helpers of the rest device `stat`, removed outside the panel.

    Only for a recorded rest device that is not in `prefs`; it is remembered
    for undo like one a save removed. The caller holds `runtime.lock`.
    """
    if stat not in runtime.helpers.rests() or stat in {
        device[STAT] for device in _devices(prefs)
    }:
        raise _refused("rest_not_removed")
    _async_cancel_wait(runtime, stat)
    await _async_remove_rest(hass, runtime, stat)


def rest_parents(runtime: EnergyFlowMapperData, prefs: Prefs) -> dict[str, str]:
    """Return the counting rest devices of `prefs`: stat -> parent (or `HOME`)."""
    prefs = {**prefs, KEY_DEVICES: _devices(prefs)}
    counting = counting_rests(prefs, runtime.helpers.rests())
    return {stat: parent for parent, stat in counting.items()}


def rest_status(runtime: EnergyFlowMapperData, prefs: Prefs) -> dict[str, Any]:
    """Return what the panel shows about the recorded rest devices.

    Stat -> `{"parent", "power", "problem"}` for those in `prefs`: `power` is
    the power helper's entity or None; `problem` None, `not_counting`,
    `pending` or the reason the energy cannot be counted. And
    `"removed_outside"`: the recorded rest devices not in `prefs`.
    """
    helpers = runtime.helpers
    rests = helpers.rests()
    devices = {d[STAT]: d for d in reversed(_devices(prefs))}
    prefs = {**prefs, KEY_DEVICES: _devices(prefs)}
    counting = counting_rests(prefs, rests)
    status: dict[str, Any] = {}
    removed: list[str] = []
    for stat in rests:
        device = devices.get(stat)
        if device is None:
            removed.append(stat)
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
            "problem": problem,
        }
    status["removed_outside"] = removed
    return status
