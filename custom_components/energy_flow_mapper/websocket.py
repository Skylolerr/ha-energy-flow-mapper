"""WebSocket commands of the panel and the dashboard card.

All of them require an admin, except `card`: it only reads what the energy
dashboard shows every user anyway.
"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Callable, Mapping
from datetime import datetime
from time import monotonic
from typing import Any

import probatio as vol
from homeassistant.components.websocket_api import async_register_command
from homeassistant.components.websocket_api.connection import ActiveConnection
from homeassistant.components.websocket_api.decorators import (
    async_response,
    require_admin,
    websocket_command,
)
from homeassistant.core import HomeAssistant, callback, valid_entity_id
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers import config_validation as cv
from homeassistant.util import dt as dt_util
from homeassistant.util.unit_conversion import VolumeConverter

from . import energy_access
from .candidates import (
    DEVICE_UNITS,
    ENERGY_UNITS,
    async_candidates,
    async_child_pairs,
    async_external_candidates,
    async_external_statistics,
    async_mark_created,
    async_power_candidates,
    async_stat_info,
    async_stat_units,
    async_stats_info,
    entity_part_when_distinct,
    mark_daily_reset,
)
from .const import (
    DOMAIN,
    PLAUSIBILITY_MIN_GAS_M3,
    PLAUSIBILITY_MIN_KWH,
    PLAUSIBILITY_MIN_LITERS,
)
from .daily_reset import async_daily_resetting
from .device_rules import Method
from .energy_stats import (
    PERIODS,
    async_energy,
    async_last_ends,
    gas_unit,
    period_range,
    stale_stat,
    water_unit,
)
from .groups import (
    Groups,
    apply_all,
    clean_groups,
    diff_groups,
    groups_of,
    state_hash,
)
from .hierarchy import (
    BATTERY_DIRECTION_ROLES,
    DEVICE_KEYS,
    HOME,
    KEY_DEVICES,
    KEY_DEVICES_GAS,
    KEY_DEVICES_WATER,
    KEY_SOURCES,
    NAME,
    PARENT,
    RATE,
    SOURCE_ROLE_NAMES,
    STAT,
    AssignRole,
    ChangeError,
    ChangeType,
    DeviceKind,
    Issue,
    Prefs,
    Severity,
    ambiguous_devices,
    build_tree,
    card_ha_issues,
    counted_twice,
    devices_above,
    diff,
    ha_issues,
    has_errors,
    home_consumption,
    home_plausibility,
    home_stats,
    home_untracked,
    issue_dicts,
    mixed_unit_parents,
    new_errors,
    plausibility,
    prefs_hash,
    role_keys,
    source_energy_stats,
    source_kind,
    summarize,
    untracked,
    validate,
)
from .hints import (
    Readings,
    async_hints,
    async_returned,
    async_sum_members,
    async_watch,
    meter_powers,
    meter_stats,
)
from .integral import async_create_integral
from .meter_inputs import Cache, counted_inputs, hold_nothing
from .models import EnergyFlowMapperData
from .solar_above import (
    Draft,
    Solars,
    Step,
    async_create_all,
    async_judge,
    async_rows,
    counted_solars,
)
from .solar_setup import Choices, Role, async_plan
from .stats_probe import async_probe
from .suggestions import event_day, event_hour
from .sum_meter import (
    SolarHolds,
    async_create_sums,
    check_no_rest,
    check_no_solar,
    check_rate_members,
    check_sum_members,
)
from .transfer import InvalidImportError, build_export, parse_import
from .untracked_meter import (
    async_add_rest_power,
    async_create_rest,
    async_delete_removed_rest,
    async_delete_unused_power,
    async_sync,
    rest_parents,
    rest_status,
)

_LOGGER = logging.getLogger(__name__)

ATTR_BASE_HASH = "base_hash"
ATTR_CHANGES = "changes"
ATTR_BACKUP_ID = "backup_id"
ATTR_POWER_ENTITY_ID = "power_entity_id"
ATTR_NAME = "name"
ATTR_PERIOD = "period"
ATTR_DOCUMENT = "document"
ATTR_KIND = "kind"

# Keys the panel may change.
EDITABLE_KEYS = (KEY_SOURCES, KEY_DEVICES, KEY_DEVICES_WATER, KEY_DEVICES_GAS)

_OPTIONAL_TEXT = vol.Any(str, None)
# Device changes name their list; without `kind` they change electricity.
_KIND = vol.Optional("kind")
# The kinds with devices; gas devices only from Home Assistant 2026.12 on
# (`_refuse_gas` checks that).
_KINDS = vol.In([kind.value for kind in DEVICE_KEYS])
# Hints are on sources too, so their tab may be gas.
_TABS = vol.In([kind.value for kind in DeviceKind])


def _event(parse: Callable[[str], object | None]) -> Callable[[str], str]:
    """Return a validator that keeps a safety-net event `parse` can read."""

    def validate(value: str) -> str:
        if parse(value) is None:
            raise vol.Invalid("not a valid event time")
        return value

    return validate


# Every card asks every minute; HA's check of the energy dashboard runs at most
# once a minute for all of them.
CARD_VALIDATION_SECONDS = 60


def _change(
    change_type: str, fields: dict[Any, Any], *, kind: bool = True
) -> vol.Schema:
    """Return the schema of one draft change: its type, its fields and the list kind."""
    return vol.Schema(
        {vol.Required("type"): change_type, **fields}
        | ({_KIND: _KINDS} if kind else {})
    )


CHANGE_SCHEMA = cv.key_value_schemas(
    "type",
    {
        ChangeType.ADD.value: _change(
            ChangeType.ADD.value,
            {
                vol.Required("stat"): str,
                vol.Optional("parent"): _OPTIONAL_TEXT,
                vol.Optional("name"): _OPTIONAL_TEXT,
                vol.Optional("stat_rate"): _OPTIONAL_TEXT,
            },
        ),
        ChangeType.MOVE.value: _change(
            ChangeType.MOVE.value,
            {vol.Required("stat"): str, vol.Required("parent"): _OPTIONAL_TEXT},
        ),
        ChangeType.RENAME.value: _change(
            ChangeType.RENAME.value,
            {vol.Required("stat"): str, vol.Required("name"): _OPTIONAL_TEXT},
        ),
        ChangeType.SET_RATE.value: _change(
            ChangeType.SET_RATE.value,
            {vol.Required("stat"): str, vol.Required("stat_rate"): _OPTIONAL_TEXT},
        ),
        ChangeType.REMOVE.value: _change(
            ChangeType.REMOVE.value, {vol.Required("stat"): str}
        ),
        ChangeType.ASSIGN_SOURCE.value: _change(
            ChangeType.ASSIGN_SOURCE.value,
            {
                vol.Required("role"): vol.In([role.value for role in AssignRole]),
                vol.Required("stat"): str,
                vol.Optional("stat_to"): str,
                vol.Optional("replace"): _OPTIONAL_TEXT,
            },
            kind=False,
        ),
        ChangeType.UNASSIGN_SOURCE.value: _change(
            ChangeType.UNASSIGN_SOURCE.value,
            {
                vol.Required("stat"): str,
                # The role the panel removes; a home meter may share the grid
                # import's statistic. Without it, a non-home source is preferred.
                vol.Optional("role"): vol.In(list(SOURCE_ROLE_NAMES)),
            },
            kind=False,
        ),
        ChangeType.SET_SOURCE_RATE.value: _change(
            ChangeType.SET_SOURCE_RATE.value,
            {
                vol.Required("stat"): str,
                vol.Required("role"): vol.In(list(SOURCE_ROLE_NAMES)),
                vol.Optional("stat_rate"): _OPTIONAL_TEXT,
                # Grid and battery: exactly one of the shapes HA accepts.
                vol.Optional("power_config"): vol.Any(
                    None,
                    {vol.Required("stat_rate"): str},
                    {vol.Required("stat_rate_inverted"): str},
                    {
                        vol.Required("stat_rate_from"): str,
                        vol.Required("stat_rate_to"): str,
                    },
                ),
            },
            kind=False,
        ),
        ChangeType.USE_AS_HOME_METER.value: _change(
            ChangeType.USE_AS_HOME_METER.value, {vol.Required("stat"): str}, kind=False
        ),
        "create_group": _change(
            "create_group",
            {
                vol.Required("id"): str,
                vol.Required("name"): str,
                vol.Required("parent"): _OPTIONAL_TEXT,
                vol.Optional("group"): _OPTIONAL_TEXT,
                vol.Required("members"): [str],
                vol.Required("groups"): [str],
            },
        ),
        "rename_group": _change(
            "rename_group", {vol.Required("id"): str, vol.Required("name"): str}
        ),
        # Exactly one of `stat` and `group_id`; `apply_all` checks that.
        "set_group": _change(
            "set_group",
            {
                vol.Optional("stat"): str,
                vol.Optional("group_id"): str,
                vol.Required("group"): _OPTIONAL_TEXT,
            },
        ),
        "dissolve_group": _change("dissolve_group", {vol.Required("id"): str}),
        "move_group": _change(
            "move_group",
            {
                vol.Required("id"): str,
                vol.Required("parent"): _OPTIONAL_TEXT,
                vol.Optional("group"): _OPTIONAL_TEXT,
            },
        ),
    },
)


@callback
def async_setup_websocket(hass: HomeAssistant) -> None:
    """Register the WebSocket commands."""
    async_register_command(hass, websocket_get)
    async_register_command(hass, websocket_validate)
    async_register_command(hass, websocket_save)
    async_register_command(hass, websocket_backups)
    async_register_command(hass, websocket_restore)
    async_register_command(hass, websocket_create_integral)
    async_register_command(hass, websocket_create_sum_meter)
    async_register_command(hass, websocket_create_rest_device)
    async_register_command(hass, websocket_add_rest_power)
    async_register_command(hass, websocket_delete_rest_helpers)
    async_register_command(hass, websocket_retry_rest_sync)
    async_register_command(hass, websocket_solar_setup_preview)
    async_register_command(hass, websocket_create_solar_setup)
    async_register_command(hass, websocket_daily_check)
    async_register_command(hass, websocket_energy)
    async_register_command(hass, websocket_export)
    async_register_command(hass, websocket_import_check)
    async_register_command(hass, websocket_import)
    async_register_command(hass, websocket_card)
    async_register_command(hass, websocket_ignore_suggestion)
    async_register_command(hass, websocket_clear_suggestions)
    async_register_command(hass, websocket_dismiss_hint)
    async_register_command(hass, websocket_place_solar)


def _error(key: str, **placeholders: str) -> HomeAssistantError:
    return HomeAssistantError(
        translation_domain=DOMAIN,
        translation_key=key,
        translation_placeholders=placeholders or None,
    )


def _runtime(hass: HomeAssistant) -> EnergyFlowMapperData:
    """Return the runtime data, or raise if the integration cannot work."""
    entries = hass.config_entries.async_loaded_entries(DOMAIN)
    if not entries:
        raise _error("not_loaded")
    runtime: EnergyFlowMapperData = entries[0].runtime_data
    if not runtime.supported:
        raise energy_access.unsupported_error()
    return runtime


def _issues(hass: HomeAssistant, prefs: Prefs) -> list[Any]:
    """Return the issues that decide whether saving is allowed."""
    return validate(prefs, async_stat_units(hass, prefs), DEVICE_UNITS)


def _cache(runtime: EnergyFlowMapperData) -> Cache:
    """Return a `meter_inputs` cache for one request: rest helpers hold nothing.

    A rest helper reads its parent with a plus sign, but it is what the parent
    counts beyond its children: the parent is not counted twice by it.
    """
    return hold_nothing({}, runtime.helpers.rest_entities())


def _checked_issues(hass: HomeAssistant, prefs: Prefs, cache: Cache) -> list[Issue]:
    """Return `_issues` plus the devices counted twice, for a check.

    `counted_twice` is a warning only; saving never computes it, so it can
    never block a save.
    """
    issues: list[Issue] = _issues(hass, prefs)
    for kind, key in DEVICE_KEYS.items():
        devices = prefs.get(key, [])
        inputs = counted_inputs(hass, [device[STAT] for device in devices], cache)
        issues.extend(counted_twice(build_tree(devices), inputs, kind))
    return issues


async def _async_current(
    hass: HomeAssistant, runtime: EnergyFlowMapperData, base_hash: str
) -> tuple[dict[str, Any], Groups]:
    """Return the current preferences and cleaned groups, or raise on a change.

    The hash covers both: a draft is stale when either changed meanwhile.
    """
    prefs = await energy_access.async_get_prefs(hass)
    groups = clean_groups(runtime.groups.groups(), prefs)
    if state_hash(prefs, groups) != base_hash:
        raise _error("conflict")
    return prefs, groups


def _refuse_home_without_support(update: dict[str, Any]) -> None:
    """Refuse what restored or imported lists hold that HA does not know.

    A home meter needs 2026.11, gas devices 2026.12: an older release would
    drop them without a word. An empty gas list (a file exported on 2026.12)
    is left out of `update` there: there is nothing in it to lose.
    """
    if not energy_access.home_supported() and any(
        source.get("type") == "home" for source in update.get(KEY_SOURCES, [])
    ):
        raise _error("home_not_supported")
    if update.get(KEY_DEVICES_GAS):
        _refuse_gas(DeviceKind.GAS)
    if not energy_access.gas_devices_supported():
        update.pop(KEY_DEVICES_GAS, None)


def _refuse_gas(kind: str | None) -> None:
    """Refuse a gas device list or change before Home Assistant 2026.12."""
    if kind == DeviceKind.GAS and not energy_access.gas_devices_supported():
        raise _error("gas_devices_not_supported")


def _apply(
    prefs: Prefs, groups: Groups, changes: list[dict[str, Any]]
) -> tuple[dict[str, Any], Groups]:
    """Apply a draft; the home meter only where Home Assistant knows it."""
    if not energy_access.home_supported() and any(
        change["type"] == ChangeType.USE_AS_HOME_METER
        or (
            change["type"] == ChangeType.ASSIGN_SOURCE
            and change.get("role") == AssignRole.HOME
        )
        for change in changes
    ):
        raise _error("home_not_supported")
    for change in changes:
        _refuse_gas(change.get("kind"))
    try:
        return apply_all(prefs, groups, changes)
    except ChangeError as err:
        raise _error(err.code, stat=err.stat) from err


def _refuse_errors(issues: list[Any], key: str = "invalid_changes") -> None:
    """Refuse a result with errors (translation `key`), naming every error."""
    if has_errors(issues):
        raise _error(
            key,
            issues=", ".join(
                f"{issue.code.value} ({issue.stat})"
                for issue in issues
                if issue.severity is Severity.ERROR
            ),
        )


def _changed_keys(old: Prefs, new: Prefs) -> list[str]:
    return [key for key in EDITABLE_KEYS if old.get(key) != new.get(key)]


@websocket_command({vol.Required("type"): f"{DOMAIN}/get"})
@require_admin
@async_response
async def websocket_get(
    hass: HomeAssistant, connection: ActiveConnection, msg: dict[str, Any]
) -> None:
    """Return the preferences with metadata, issues and unused sensors.

    `candidates` are unused energy meters and external statistics,
    `water_candidates` and `gas_candidates` the same for water and gas,
    `power_candidates` power sensors
    without an energy meter and `flow_candidates` flow sensors without a water
    meter. `stats` and the meter candidates carry `daily_reset`: the meter
    falls back to 0 every day (read for the meters of devices and sources and
    the members of their sum helpers only; false for the others). The meter
    candidates carry `contained_in`, the meter of the settings that holds
    them already. `inputs` maps a meter (of devices, sources and electricity
    and water candidates) to what it counts with a plus sign, for the
    panel's `countedTwice`. `solar_holds` names the meters among them that
    are the solar ("solar") or hold it ("holder"), as `create_sum_meter`
    judges them. `solar_places` are where the user placed each solar (solar
    statistic -> meter), `solar_counted` the solar sources each of those
    meters counts (`solar_above.counted_solars`; only meters that count one).
    `hints` are the hints of devices and sources (see `hints`). `rest` is
    what the recorded rest devices are doing (`untracked_meter.rest_status`).
    """
    runtime = _runtime(hass)
    prefs = await energy_access.async_get_prefs(hass)
    groups = clean_groups(runtime.groups.groups(), prefs)
    external = await async_external_statistics(hass)
    stats = async_stats_info(hass, prefs, external)
    # What each helper holds is read once for the whole answer; our rest
    # helpers hold nothing.
    cache = _cache(runtime)
    candidates, water, gas = (
        async_candidates(hass, prefs, kind, cache)
        + async_external_candidates(hass, prefs, external, kind)
        for kind in (DeviceKind.ELECTRICITY, DeviceKind.WATER, DeviceKind.GAS)
    )
    meters = [*stats.values(), *candidates, *water, *gas]
    async_mark_created(hass, meters, runtime.helpers.entries())
    # Daily resets are read only for the meters of devices and sources and the
    # members of their sum helpers: the hints and the sum dialog need no more,
    # so free meters, power sensors and cost statistics keep `daily_reset`
    # false. The recorder queries (daily resets, returned energy counted or
    # fed in lately, the safety net of the gross meters, the meters above the
    # placed solars) run at once: a busy recorder makes the panel wait for one
    # timeout, not four. One
    # `SolarHolds` judges the meters for the returned-energy hint and for
    # `solar_holds`.
    holds = SolarHolds(hass, prefs, runtime.helpers, cache)
    places = runtime.solar_places.places_in(_electricity_stats(prefs))
    daily, returned, watched, judged = await asyncio.gather(
        async_daily_resetting(
            hass,
            sorted(meter_stats(prefs) | async_sum_members(hass, prefs)),
            power_of=meter_powers(prefs),
        ),
        async_returned(hass, prefs, holds, places),
        async_watch(hass, prefs, runtime.helpers.records(), runtime.watch_cache),
        async_judge(hass, prefs, runtime.helpers, Solars(holds, places)),
    )
    mark_daily_reset(meters, daily)
    issues = _checked_issues(hass, prefs, cache)
    validation = await energy_access.async_validation(hass)
    # The meters the draft may use: of devices and sources, and free ones.
    in_answer = sorted(
        meter_stats(prefs) | {c["stat"] for c in [*candidates, *water, *gas]}
    )
    gas_devices = energy_access.gas_devices_supported()
    connection.send_result(
        msg["id"],
        {
            "prefs": prefs,
            "groups": groups,
            "hash": state_hash(prefs, groups),
            "stats": stats,
            "candidates": candidates,
            "water_candidates": water,
            "gas_candidates": gas,
            "power_candidates": async_power_candidates(hass, prefs),
            "flow_candidates": async_power_candidates(hass, prefs, DeviceKind.WATER),
            "gas_flow_candidates": (
                async_power_candidates(hass, prefs, DeviceKind.GAS)
                if gas_devices
                else []
            ),
            "issues": [issue.as_dict() for issue in issues],
            "home_supported": energy_access.home_supported(),
            "gas_devices_supported": gas_devices,
            # Home Assistant 2026.12: the entity part only where it tells
            # devices with the same name apart (`ambiguousDevices`).
            "entity_part_when_distinct": entity_part_when_distinct(),
            "ha_issues": ha_issues(prefs, validation or {}, issues),
            "child_pairs": async_child_pairs(
                hass,
                prefs,
                {
                    DeviceKind.ELECTRICITY: [c["stat"] for c in candidates],
                    DeviceKind.WATER: [c["stat"] for c in water],
                    DeviceKind.GAS: [c["stat"] for c in gas],
                },
            ),
            "ignored_suggestions": runtime.suggestions.ignored(),
            "dismissed_hints": runtime.suggestions.dismissed(),
            "hints": await async_hints(
                hass,
                prefs,
                stats,
                daily,
                Readings(returned, watched, judged.above),
            ),
            "inputs": counted_inputs(hass, in_answer, cache),
            "solar_holds": holds.holds(in_answer),
            "solar_places": places,
            "solar_counted": {
                meter: sorted(solars)
                for meter in in_answer
                if (solars := counted_solars(hass, prefs, holds, meter))
            },
            "rest": rest_status(runtime, prefs),
            "used": bool(runtime.backups.entries()),
        },
    )


@websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/validate",
        vol.Required(ATTR_BASE_HASH): str,
        vol.Required(ATTR_CHANGES): [CHANGE_SCHEMA],
    }
)
@require_admin
@async_response
async def websocket_validate(
    hass: HomeAssistant, connection: ActiveConnection, msg: dict[str, Any]
) -> None:
    """Check a draft without saving it.

    Besides the hierarchy checks, the changed lists go through Home
    Assistant's own schemas; `rejected` holds its (English) message.
    """
    runtime = _runtime(hass)
    prefs, groups = await _async_current(hass, runtime, msg[ATTR_BASE_HASH])
    new, new_groups = _apply(prefs, groups, msg[ATTR_CHANGES])
    cache = _cache(runtime)
    before = _checked_issues(hass, prefs, cache)
    issues = _checked_issues(hass, new, cache)
    rejected = energy_access.schema_error(
        {key: new[key] for key in _changed_keys(prefs, new)}
    )
    connection.send_result(
        msg["id"],
        {
            "valid": not new_errors(before, issues) and rejected is None,
            "issues": issue_dicts(before, issues),
            "rejected": rejected,
            "diff": [*diff(prefs, new), *diff_groups(groups, new_groups)],
        },
    )


def _send_unchanged(connection: ActiveConnection, msg: dict[str, Any]) -> None:
    """Answer a write that changes nothing: the same hash and no backup."""
    connection.send_result(
        msg["id"], {"hash": msg[ATTR_BASE_HASH], ATTR_BACKUP_ID: None}
    )


async def _async_write_with_backup(
    connection: ActiveConnection,
    old: Prefs,
    update: dict[str, list[Any]],
    *,
    new_groups: Groups | None,
    summary: dict[str, int],
) -> dict[str, Any]:
    """Back up the old content of what changes, then write it.

    `old` are the current preferences, `update` the changed lists of the
    energy settings and `new_groups` the groups to store, or None when the
    stored groups stay as they are (then the backup holds no groups). The
    lists are checked before the backup is stored. Storing the backup waits for
    the disk, so the preferences are compared with `old` again right before the
    write; a change made elsewhere meanwhile is a conflict. Once the write has
    started, the backup is kept even if it fails, because Home Assistant may
    already use the new settings. The groups are stored last, so a write that
    Home Assistant refuses leaves them as they were. The result's hash covers
    the preferences and the stored groups as they are afterwards. Then the
    rest helpers follow the new settings (those of rest devices that `old`
    has and this write did not send are deleted, as are power helpers whose
    `stat_rate` it moved away); `rest_failed` names the rest devices that
    could not, the write stands anyway. The caller holds the runtime's lock.
    """
    runtime = _runtime(connection.hass)
    energy_access.validate(update)
    backup_id = await runtime.backups.async_add(
        {key: old[key] for key in update},
        connection.user.id,
        connection.user.name,
        summary,
        runtime.groups.groups() if new_groups is not None else None,
    )
    if update:
        try:
            await energy_access.async_write(
                connection.hass, update, expected_hash=prefs_hash(old)
            )
        except energy_access.PrefsChangedError as err:
            await runtime.backups.async_discard(backup_id)
            raise _error("conflict") from err
    if new_groups is not None:
        await runtime.groups.async_save(new_groups)
    prefs = await energy_access.async_get_prefs(connection.hass)
    return {
        "hash": state_hash(prefs, clean_groups(runtime.groups.groups(), prefs)),
        ATTR_BACKUP_ID: backup_id,
        "rest_failed": await _async_sync_rests(
            connection.hass, runtime, prefs, before=old, written={**old, **update}
        ),
    }


async def _async_sync_rests(
    hass: HomeAssistant,
    runtime: EnergyFlowMapperData,
    prefs: Prefs,
    *,
    before: Prefs | None = None,
    written: Prefs | None = None,
) -> list[str]:
    """Bring the rest helpers in line with `prefs`, deleting what a write removed.

    `before` are the settings before the write (None for a retry) and
    `written` what the write sent: a rest device in `before` and not in
    `written` is deleted, as is an old one never saved; one removed outside
    the panel stays for the panel's hint. Return the rest devices that
    failed; never raises: a sync that fails as a whole names every recorded
    rest device. The caller holds the lock.
    """
    try:
        return await async_sync(
            hass, runtime, prefs, delete=True, before=before, written=written
        )
    except Exception:
        _LOGGER.exception("Updating the rest devices failed")
        return runtime.helpers.rests()


@websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/save",
        vol.Required(ATTR_BASE_HASH): str,
        vol.Required(ATTR_CHANGES): [CHANGE_SCHEMA],
    }
)
@require_admin
@async_response
async def websocket_save(
    hass: HomeAssistant, connection: ActiveConnection, msg: dict[str, Any]
) -> None:
    """Validate, back up and write a draft in one step."""
    runtime = _runtime(hass)
    async with runtime.lock:
        prefs, groups = await _async_current(hass, runtime, msg[ATTR_BASE_HASH])
        new, new_groups = _apply(prefs, groups, msg[ATTR_CHANGES])
        _refuse_errors(new_errors(_issues(hass, prefs), _issues(hass, new)))
        keys = _changed_keys(prefs, new)
        if not keys and new_groups == groups:
            _send_unchanged(connection, msg)
            return
        result = await _async_write_with_backup(
            connection,
            prefs,
            {key: new[key] for key in keys},
            # Also when only the stored groups differ, so groups of devices
            # removed outside the mapper do not come back with the device.
            new_groups=new_groups
            if new_groups != groups or new_groups != runtime.groups.groups()
            else None,
            summary=summarize([*diff(prefs, new), *diff_groups(groups, new_groups)]),
        )
        await runtime.solar_places.async_follow(_electricity_stats(new))
    connection.send_result(msg["id"], result)


@websocket_command({vol.Required("type"): f"{DOMAIN}/backups"})
@require_admin
@callback
def websocket_backups(
    hass: HomeAssistant, connection: ActiveConnection, msg: dict[str, Any]
) -> None:
    """List the backups, newest first."""
    runtime = _runtime(hass)
    connection.send_result(msg["id"], {"backups": runtime.backups.entries()})


@websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/restore",
        vol.Required(ATTR_BACKUP_ID): str,
        vol.Required(ATTR_BASE_HASH): str,
    }
)
@require_admin
@async_response
async def websocket_restore(
    hass: HomeAssistant, connection: ActiveConnection, msg: dict[str, Any]
) -> None:
    """Restore a backup; the current content is backed up first."""
    runtime = _runtime(hass)
    async with runtime.lock:
        backup = runtime.backups.get(msg[ATTR_BACKUP_ID])
        if backup is None:
            raise _error("backup_not_found", backup_id=msg[ATTR_BACKUP_ID])
        prefs, groups = await _async_current(hass, runtime, msg[ATTR_BASE_HASH])
        update = {
            key: value
            for key, value in backup["data"].items()
            if prefs.get(key) != value
        }
        _refuse_home_without_support(update)
        # A backup holds only the lists changed then; together with today's
        # others they may not fit (a sensor both source and device). Home
        # Assistant's schemas first, as the hierarchy needs well-formed lists.
        # Restoring only groups is not held up by the energy settings. The
        # newest backup is undo of the last save: exactly the state before it,
        # errors included, so it always comes back. Older ones are refused
        # only for errors the restore adds, not for ones already there.
        if update:
            energy_access.validate(update)
            if not runtime.backups.is_newest(msg[ATTR_BACKUP_ID]):
                _refuse_errors(
                    new_errors(
                        _issues(hass, prefs), _issues(hass, dict(prefs) | update)
                    ),
                    "restore_invalid",
                )
        # Groups are restored as stored; a backup from before groups existed
        # (or one that did not touch them) leaves the groups alone, and one
        # from before gas groups (0.11) leaves the gas groups alone.
        stored = runtime.groups.groups()
        restored = backup.get("groups")
        new_groups = stored | restored if restored is not None else None
        if new_groups == stored:
            new_groups = None
        if not update and (
            new_groups is None or clean_groups(new_groups, prefs) == groups
        ):
            _send_unchanged(connection, msg)
            return
        result = await _async_write_with_backup(
            connection, prefs, update, new_groups=new_groups, summary={"restored": 1}
        )
    connection.send_result(msg["id"], result)


@websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/create_integral",
        vol.Required(ATTR_POWER_ENTITY_ID): str,
        vol.Required(ATTR_NAME): str,
        vol.Optional(ATTR_KIND): _KINDS,
    }
)
@require_admin
@async_response
async def websocket_create_integral(
    hass: HomeAssistant, connection: ActiveConnection, msg: dict[str, Any]
) -> None:
    """Create an integral helper for a power or flow sensor without meter.

    The helper is created at once, not on save; the panel then adds its meter
    to the draft, in the list `kind` names. Without `kind` a power sensor
    makes an electricity meter and a flow sensor a water meter; a gas meter
    is made only when asked for (a flow sensor fits both).
    """
    runtime = _runtime(hass)
    power = msg[ATTR_POWER_ENTITY_ID]
    _refuse_gas(msg.get(ATTR_KIND))
    prefs = await energy_access.async_get_prefs(hass)
    kinds = (
        [DeviceKind(msg[ATTR_KIND])]
        if ATTR_KIND in msg
        else [DeviceKind.ELECTRICITY, DeviceKind.WATER]
    )
    kind = next(
        (
            kind
            for kind in kinds
            if power in {c["stat"] for c in async_power_candidates(hass, prefs, kind)}
        ),
        None,
    )
    if kind is None:
        raise _error("not_a_power_candidate", entity_id=power)
    entry_id, entity_id = await async_create_integral(
        hass, power, msg[ATTR_NAME].strip() or power, kind
    )
    await runtime.helpers.async_add(entry_id)
    connection.send_result(
        msg["id"], {"entity_id": entity_id, "stat_rate": power, "kind": kind}
    )


@websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/create_sum_meter",
        vol.Required(ATTR_KIND): _KINDS,
        vol.Required(ATTR_NAME): str,
        vol.Required("entity_ids"): vol.All([str], vol.Length(min=1)),
        vol.Optional("rate_entity_ids"): [str],
        vol.Optional("rate_name"): str,
        vol.Optional("gross_ok", default=[]): [str],
    }
)
@require_admin
@async_response
async def websocket_create_sum_meter(
    hass: HomeAssistant, connection: ActiveConnection, msg: dict[str, Any]
) -> None:
    """Create a sum helper of meters, and one of their rate sensors if given.

    The helpers are created at once, not on save; the panel then adds the
    meter to the draft. `name` is passed ready (translated) by the panel; the
    rate sum is named `rate_name`, or `name` plus " power" / " flow". A saved
    solar source, or a meter that holds one, is refused: its gross meter is
    built by the guided setup. A gross meter of ours, or a member in
    `gross_ok` (the user says it is a gross meter already), may hold one.
    A rest helper (energy or power) is refused: the sum would count itself.
    """
    runtime = _runtime(hass)
    kind = DeviceKind(msg[ATTR_KIND])
    _refuse_gas(kind)
    name = msg[ATTR_NAME].strip()
    # Each member once: two devices may share one power sensor.
    entity_ids = list(dict.fromkeys(msg["entity_ids"]))
    rate_entity_ids = list(dict.fromkeys(msg.get("rate_entity_ids", [])))
    check_sum_members(hass, entity_ids, kind)
    check_rate_members(hass, rate_entity_ids)
    check_no_rest([*entity_ids, *rate_entity_ids], runtime.helpers.rest_entities())
    prefs = await energy_access.async_get_prefs(hass)
    check_no_solar(
        SolarHolds(hass, prefs, runtime.helpers),
        entity_ids,
        rate_entity_ids,
        msg["gross_ok"],
    )
    suffix = " power" if kind is DeviceKind.ELECTRICITY else " flow"
    entity_id, stat_rate = await async_create_sums(
        hass,
        runtime.helpers,
        name,
        entity_ids,
        rate_entity_ids=rate_entity_ids,
        rate_name=msg.get("rate_name", name + suffix),
    )
    connection.send_result(msg["id"], {"entity_id": entity_id, "stat_rate": stat_rate})


@websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/create_rest_device",
        vol.Required("parent"): str,
        vol.Required(ATTR_NAME): str,
        vol.Required("power_name"): str,
    }
)
@require_admin
@async_response
async def websocket_create_rest_device(
    hass: HomeAssistant, connection: ActiveConnection, msg: dict[str, Any]
) -> None:
    """Create the helpers of a rest device: a device's untracked consumption.

    `parent` is the energy statistic of the device, or "home". Works on the
    saved electricity settings and creates the helpers at once; the panel then
    adds the device to its draft. Refused (with one key per reason) when the
    parent has no rest formula or already has a rest device.
    """
    runtime = _runtime(hass)
    async with runtime.lock:
        prefs = await energy_access.async_get_prefs(hass)
        result = await async_create_rest(
            hass,
            runtime.helpers,
            prefs,
            msg["parent"],
            msg[ATTR_NAME].strip(),
            msg["power_name"].strip(),
        )
    connection.send_result(msg["id"], result)


@websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/add_rest_power",
        vol.Required("stat"): str,
        vol.Required(ATTR_NAME): str,
    }
)
@require_admin
@async_response
async def websocket_add_rest_power(
    hass: HomeAssistant, connection: ActiveConnection, msg: dict[str, Any]
) -> None:
    """Create the power helper of a recorded rest device that has none yet."""
    runtime = _runtime(hass)
    async with runtime.lock:
        prefs = await energy_access.async_get_prefs(hass)
        stat_rate = await async_add_rest_power(
            hass, runtime.helpers, prefs, msg["stat"], msg[ATTR_NAME].strip()
        )
    connection.send_result(msg["id"], {"stat_rate": stat_rate})


@websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/delete_rest_helpers",
        vol.Required("stat"): str,
        vol.Optional("power", default=False): bool,
    }
)
@require_admin
@async_response
async def websocket_delete_rest_helpers(
    hass: HomeAssistant, connection: ActiveConnection, msg: dict[str, Any]
) -> None:
    """Delete the helpers of a rest device removed outside the panel.

    Refused for a device in the saved settings and for anything that is no
    recorded rest device. With `power`, only the power helper of a rest
    device in the settings whose `stat_rate` it no longer is.
    """
    runtime = _runtime(hass)
    async with runtime.lock:
        prefs = await energy_access.async_get_prefs(hass)
        if msg["power"]:
            await async_delete_unused_power(hass, runtime, prefs, msg["stat"])
        else:
            await async_delete_removed_rest(hass, runtime, prefs, msg["stat"])
    connection.send_result(msg["id"])


@websocket_command({vol.Required("type"): f"{DOMAIN}/retry_rest_sync"})
@require_admin
@async_response
async def websocket_retry_rest_sync(
    hass: HomeAssistant, connection: ActiveConnection, msg: dict[str, Any]
) -> None:
    """Bring the rest helpers in line with the saved settings again, as a save does."""
    runtime = _runtime(hass)
    async with runtime.lock:
        prefs = await energy_access.async_get_prefs(hass)
        failed = await _async_sync_rests(hass, runtime, prefs)
    connection.send_result(msg["id"], {"rest_failed": failed})


@websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/daily_check",
        vol.Required("stats"): [str],
        vol.Optional("power"): {str: str},
    }
)
@require_admin
@async_response
async def websocket_daily_check(
    hass: HomeAssistant, connection: ActiveConnection, msg: dict[str, Any]
) -> None:
    """Check statistics for periodic counters, on demand (saved or draft-only).

    `power` maps an energy statistic to its power sensor (a draft pairing); the
    saved devices' and solar sources' powers are used for the others. Returns
    `{evidence: {stat: {...}}, unknown}`; `unknown` when the recorder failed
    or was too slow, so the panel can offer to check again.
    """
    _runtime(hass)
    prefs = await energy_access.async_get_prefs(hass)
    power_of = meter_powers(prefs) | msg.get("power", {})
    evidence = await async_probe(hass, set(msg["stats"]), power_of=power_of)
    connection.send_result(
        msg["id"],
        {
            "evidence": {
                stat: found.as_dict() for stat, found in (evidence or {}).items()
            },
            "unknown": evidence is None,
        },
    )


_METHODS = vol.In([method.value for method in Method])
# The panel's choices, the same in preview and create.
_SETUP_CHOICES: dict[Any, Any] = {
    vol.Required("stat"): str,
    vol.Required("solar"): str,
    vol.Optional("drawn"): str,
    vol.Optional("returned"): str,
    vol.Optional("invert"): bool,
    # The panel's draft: the setup plans on the settings with these changes.
    vol.Inclusive(ATTR_BASE_HASH, "draft"): str,
    vol.Inclusive(ATTR_CHANGES, "draft"): [CHANGE_SCHEMA],
    # The user's daily switch per input.
    vol.Optional("periodic"): {str: bool},
    # Opened from the solar block: the solar feeds in here, also when it was
    # placed at a circuit inside this device (moved outward).
    vol.Optional("place", default=False): bool,
}
_NAMES = {vol.In([role.value for role in Role]): str}
_OFFSET = vol.All(vol.Coerce(float), vol.Range(min=0))


async def _async_setup_prefs(
    hass: HomeAssistant, runtime: EnergyFlowMapperData, msg: dict[str, Any]
) -> tuple[Prefs, Prefs]:
    """Return the settings to plan on (the draft's, if given) and the saved.

    A draft on settings that changed meanwhile is refused (`conflict`).
    """
    if ATTR_CHANGES not in msg:
        prefs = await energy_access.async_get_prefs(hass)
        return prefs, prefs
    current, groups = await _async_current(hass, runtime, msg[ATTR_BASE_HASH])
    prefs, _ = _apply(current, groups, msg[ATTR_CHANGES])
    return prefs, current


def _electricity_stats(prefs: Prefs) -> list[str]:
    """Return the statistics of the electricity devices, in their order."""
    return [device[STAT] for device in prefs.get(KEY_DEVICES, [])]


def _inside(prefs: Prefs, stat: str, outer: str) -> bool:
    """Return True if the electricity device `stat` sits below `outer`."""
    return outer in devices_above(prefs.get(KEY_DEVICES, []), stat)


def _keeps_place(
    runtime: EnergyFlowMapperData, prefs: Prefs, msg: dict[str, Any]
) -> bool:
    """Return True if the solar stays placed at a circuit inside the device.

    Its meter is gross as well, and the solar feeds in there; only the solar
    block moves it outward (`place`).
    """
    places = runtime.solar_places.places_in(_electricity_stats(prefs))
    placed = places.get(msg["solar"])
    return (
        not msg["place"] and placed is not None and _inside(prefs, placed, msg["stat"])
    )


def _setup_places(
    runtime: EnergyFlowMapperData, prefs: Prefs, msg: dict[str, Any]
) -> dict[str, str]:
    """Return where each solar feeds in, with the one of this setup."""
    places = runtime.solar_places.places_in(_electricity_stats(prefs))
    if not _keeps_place(runtime, prefs, msg):
        places[msg["solar"]] = msg["stat"]
    return places


def _choices(msg: dict[str, Any]) -> Choices:
    return Choices(
        stat=msg["stat"],
        solar=msg["solar"],
        method=Method(msg["method"]) if "method" in msg else None,
        drawn=msg.get("drawn"),
        returned=msg.get("returned"),
        invert=msg.get("invert"),
        periodic=msg.get("periodic", {}),
    )


@websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/solar_setup_preview",
        vol.Optional("method"): _METHODS,
        **_SETUP_CHOICES,
        # The user's method per meter above the circuit.
        vol.Optional("above", default={}): {str: _METHODS},
    }
)
@require_admin
@async_response
async def websocket_solar_setup_preview(
    hass: HomeAssistant, connection: ActiveConnection, msg: dict[str, Any]
) -> None:
    """Return what "Solar feeds in here" would create for a device and solar.

    The methods with whether each is offered and verified (and why), the
    suggested one, the sensors to pick from, the powers with a live reading,
    the statistics evidence, the helpers with default names, the start
    offset, and `blocked`: the reason the chosen method cannot be built (an
    exception key, for `blocked_entity`), or None. A sensor outside the lists
    is refused with `not_offered`.

    `above` are the meters around the circuit that miss this solar as well
    (`solar_above.Row`), each with its own plan and how sure that is.
    """
    runtime = _runtime(hass)
    prefs, saved = await _async_setup_prefs(hass, runtime, msg)
    plan = await async_plan(hass, prefs, runtime.helpers, _choices(msg), saved)
    rows = await async_rows(
        hass,
        Draft(prefs, saved),
        runtime.helpers,
        (_choices(msg), {stat: Method(m) for stat, m in msg["above"].items()}),
        _setup_places(runtime, prefs, msg),
    )
    connection.send_result(
        msg["id"],
        {**plan.as_dict(hass), "above": [row.as_dict(hass) for row in rows]},
    )


@websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/create_solar_setup",
        vol.Required("method"): _METHODS,
        **_SETUP_CHOICES,
        vol.Optional("names"): _NAMES,
        vol.Required("offset"): _OFFSET,
        # The meters above the circuit to set up with it.
        vol.Optional("above", default=[]): [
            {
                vol.Required("stat"): str,
                vol.Required("method"): _METHODS,
                vol.Required("offset"): _OFFSET,
                vol.Optional("names"): _NAMES,
            }
        ],
    }
)
@require_admin
@async_response
async def websocket_create_solar_setup(
    hass: HomeAssistant, connection: ActiveConnection, msg: dict[str, Any]
) -> None:
    """Create the gross meter (and its power) of "Solar feeds in here".

    The helpers are created at once, not on save; the panel then replaces the
    device with the gross meter in the draft. Nothing is trusted: the setup is
    planned again with the same choices and refused with the preview's
    `blocked` reason, `not_offered`, or `values_changed` when the previewed
    `offset` is no longer enough. Names are passed ready (translated) by the
    panel, per helper role; an empty one gets the default. Plan and create
    run under the lock of the writes: a second setup at the same moment
    waits, then sees (and reuses) the solar term the first one made. The
    solar is placed at the new gross meter (`solar_places`).

    `above` are the meters around the circuit to set up as well; each must
    be one of them (`not_offered`). All are created or none. The result
    names their gross meters in `above`.
    """
    runtime = _runtime(hass)
    async with runtime.lock:
        prefs, saved = await _async_setup_prefs(hass, runtime, msg)
        outer = devices_above(prefs.get(KEY_DEVICES, []), msg["stat"])
        rests = runtime.helpers.rest_entities()
        seen: set[str] = set()
        for row in msg["above"]:
            if row["stat"] not in outer or row["stat"] in seen | rests:
                raise ServiceValidationError(
                    translation_domain=DOMAIN,
                    translation_key="not_offered",
                    translation_placeholders={"entity_id": row["stat"]},
                )
            seen.add(row["stat"])
        steps = [Step(_choices(msg), msg.get("names", {}), msg["offset"])] + [
            Step(
                Choices(
                    stat=row["stat"], solar=msg["solar"], method=Method(row["method"])
                ),
                row.get("names", {}),
                row["offset"],
            )
            for row in msg["above"]
        ]
        (entity_id, stat_rate), *others = await async_create_all(
            hass, runtime.helpers, Draft(prefs, saved), steps
        )
        # Another solar placed at one of them moves along once it is replaced.
        made = [entity_id, *(meter for meter, _ in others)]
        for step, meter in zip(steps, made, strict=True):
            runtime.solar_places.stands_in(meter, step.choices.stat)
        # The solar feeds in here now, whatever opened the setup; a place at
        # a circuit inside this device stays (that meter is gross as well).
        if not _keeps_place(runtime, prefs, msg):
            await runtime.solar_places.async_set(msg["solar"], entity_id)
    connection.send_result(
        msg["id"],
        {
            "entity_id": entity_id,
            "stat_rate": stat_rate,
            "above": [
                {"stat": row["stat"], "entity_id": meter, "stat_rate": power}
                for row, (meter, power) in zip(msg["above"], others, strict=True)
            ],
        },
    )


@websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/energy",
        vol.Required(ATTR_PERIOD): vol.In(list(PERIODS)),
        vol.Inclusive(ATTR_BASE_HASH, "draft"): str,
        vol.Inclusive(ATTR_CHANGES, "draft"): [CHANGE_SCHEMA],
    }
)
@require_admin
@async_response
async def websocket_energy(
    hass: HomeAssistant, connection: ActiveConnection, msg: dict[str, Any]
) -> None:
    """Return the energy of devices and sources in a period.

    Electricity is in kWh, water in `water_unit` (litres or gallons), gas in
    kWh or `gas_unit` (m³ or ft³). With a draft (`base_hash` and `changes`),
    untracked values and warnings follow the draft's trees. Warnings flag
    devices whose children used clearly more than they did.
    """
    runtime = _runtime(hass)
    if ATTR_CHANGES in msg:
        current, groups = await _async_current(hass, runtime, msg[ATTR_BASE_HASH])
        prefs, _ = _apply(current, groups, msg[ATTR_CHANGES])
    else:
        prefs = await energy_access.async_get_prefs(hass)
    lists = {kind: prefs.get(key, []) for kind, key in DEVICE_KEYS.items()}
    connection.send_result(
        msg["id"],
        await _async_period(
            hass, lists, prefs.get(KEY_SOURCES, []), msg[ATTR_PERIOD], with_home=True
        ),
    )


async def _async_gas_by_energy(
    hass: HomeAssistant, devices: list[Any]
) -> dict[str, bool]:
    """Return whether each gas meter counts energy (kWh) rather than volume.

    Read from the statistic's unit as the panel reads it: the entity's state
    or registry entry, or the recorder's metadata of an external statistic (a
    utility portal). A meter whose unit is not known is left out.
    """
    stats = [device[STAT] for device in devices]
    external = await async_external_statistics(
        hass, {stat for stat in stats if not valid_entity_id(stat)}
    )
    return {
        stat: unit in ENERGY_UNITS
        for stat in stats
        if (unit := async_stat_info(hass, stat, external)["unit"])
    }


async def _async_period(
    hass: HomeAssistant,
    lists: dict[DeviceKind, list[Any]],
    source_list: list[Any],
    period: str,
    *,
    with_home: bool,
) -> dict[str, Any]:
    """Return energy, untracked values and warnings of device lists in a period.

    Electricity is in kWh, water in `water_unit`; the energy of the sources
    of `source_list` is included too. `with_home` (the sources are those of
    the electricity list, or all of them): `home` holds the home consumption
    and what no top-level device covers. Gas meters (sources and devices)
    come in `gas_unit` if they measure a volume.
    """
    sources = source_energy_stats(source_list)
    gas = source_energy_stats(
        [s for s in source_list if source_kind(s) is DeviceKind.GAS]
    ) | {d[STAT] for d in lists.get(DeviceKind.GAS, [])}
    stats = list(
        dict.fromkeys(
            d[STAT] for devices in lists.values() for d in devices if d[STAT] not in gas
        )
    )
    stats += sorted(sources - gas - set(stats))
    now = dt_util.now()
    energy = await async_energy(hass, stats, period, now)
    if gas:
        energy |= await async_energy(hass, sorted(gas), period, now, gas_unit(hass))
    unit = water_unit(hass)
    minimum = {
        DeviceKind.ELECTRICITY: PLAUSIBILITY_MIN_KWH,
        DeviceKind.WATER: VolumeConverter.convert(PLAUSIBILITY_MIN_LITERS, "L", unit),
        DeviceKind.GAS: VolumeConverter.convert(
            PLAUSIBILITY_MIN_GAS_M3, "m³", gas_unit(hass)
        ),
    }
    rest: dict[str, float | None] = {}
    issues: list[dict[str, Any]] = []
    for kind, devices in lists.items():
        roots = build_tree(devices)
        # Gas in m³ minus gas in kWh means nothing: such parents get neither.
        mixed = (
            mixed_unit_parents(roots, await _async_gas_by_energy(hass, devices))
            if kind is DeviceKind.GAS
            else set()
        )
        rest |= {
            stat: None if stat in mixed else value
            for stat, value in untracked(roots, energy).items()
        }
        issues += [
            issue.as_dict()
            for issue in plausibility(
                roots, energy, min_amount=minimum[kind], kind=kind
            )
            if issue.stat not in mixed
        ]
    start, end = period_range(period, now)
    result: dict[str, Any] = {
        "period": period,
        "start": start.isoformat(),
        "end": end.isoformat(),
        "energy": energy,
        "water_unit": unit,
        "gas_unit": gas_unit(hass),
        "untracked": rest,
        "issues": issues,
    }
    if with_home and DeviceKind.ELECTRICITY in lists:
        roots = build_tree(lists[DeviceKind.ELECTRICITY])
        home = await _async_home(hass, source_list, energy, period, end)
        home["untracked"] = home_untracked(roots, energy, home["value"])
        result["home"] = home
        if home["untracked"] is not None:
            rest[HOME] = home["untracked"]
        if issue := home_plausibility(roots, energy, home["value"]):
            issues.append(issue.as_dict())
    return result


async def _async_home(
    hass: HomeAssistant,
    sources: list[Any],
    energy: dict[str, float | None],
    period: str,
    end: datetime,
) -> dict[str, Any]:
    """Return the home consumption of a period, unless its data is too late.

    The caller adds `untracked`, what no top-level device covers.

    `stale` names the first meter behind it whose statistics end too long
    before `end`; then there is no value, untracked value or warning. An
    external home meter has no 5-minute statistics, so without a value it is
    too late for today; an entity home meter without a value only when its
    statistics end too early, like in other periods.
    """
    value, basis = home_consumption(sources, energy)
    stats = home_stats(sources)
    meter = any(source.get("type") == "home" for source in sources)
    stale = None
    if (
        meter
        and stats
        and value is None
        and period == "today"
        and not valid_entity_id(stats[0])
    ):
        stale = stats[0]
    elif value is not None or meter:
        stale = stale_stat(stats, await async_last_ends(hass, stats), end)
    if stale is not None:
        value = basis = None
    return {"value": value, "basis": basis, "stale": stale}


async def _async_card_validation(
    hass: HomeAssistant, runtime: EnergyFlowMapperData, prefs: Prefs
) -> dict[str, Any] | None:
    """Return HA's energy validation, at most once a minute for all cards.

    The result is indexed like the energy settings, so a change of them
    (another device order) asks again at once.
    """
    now = monotonic()
    current = prefs_hash(prefs)
    cache = runtime.validation_cache
    if (
        cache is not None
        and cache[1] == current
        and now - cache[0] < CARD_VALIDATION_SECONDS
    ):
        return cache[2]
    running = runtime.validation_running
    if running is None or running[0] != current:
        task = hass.async_create_task(
            energy_access.async_validation(hass), "energy_flow_mapper validation"
        )
        running = runtime.validation_running = (current, task)
    try:
        validation = await asyncio.shield(running[1])
    finally:
        if runtime.validation_running is running and running[1].done():
            runtime.validation_running = None
    runtime.validation_cache = (now, current, validation)
    return validation


@websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/card",
        vol.Optional(ATTR_KIND, default=DeviceKind.ELECTRICITY.value): _KINDS,
        vol.Optional(ATTR_PERIOD): vol.In(list(PERIODS)),
    }
)
@async_response
async def websocket_card(
    hass: HomeAssistant, connection: ActiveConnection, msg: dict[str, Any]
) -> None:
    """Return one device tree for the dashboard card; every user may read it.

    Only what the card shows: the devices of the list with name, parent, rate
    sensor and area, the groups and sources of the list, the solar places at
    its devices, the rest devices among them (`rest_of`: stat -> parent, or
    "home"), and with `period` the energy,
    untracked values and warnings. No prices or costs, and nothing to change.
    """
    runtime = _runtime(hass)
    kind = DeviceKind(msg[ATTR_KIND])
    _refuse_gas(kind)
    prefs = await energy_access.async_get_prefs(hass)
    groups = clean_groups(runtime.groups.groups(), prefs)
    devices: list[Any] = prefs.get(DEVICE_KEYS[kind], [])
    sources = [s for s in prefs.get(KEY_SOURCES, []) if source_kind(s) == kind]
    rows = [
        (source, role, stat)
        for source in sources
        for key, role in role_keys(source).items()
        if isinstance(stat := source.get(key), str)
    ]
    stats = {d[STAT] for d in devices} | {stat for _, _, stat in rows}
    # Every card asks every minute: only the external statistics it shows are
    # looked up, from the recorder's cache.
    external = await async_external_statistics(
        hass, {stat for stat in stats if not valid_entity_id(stat)}
    )
    info = {stat: async_stat_info(hass, stat, external) for stat in stats}
    # Devices that share their name with another one get the entity part too.
    ambiguous = ambiguous_devices(
        devices,
        {
            stat: i["energy_name"] if i["energy_entity_name"] else None
            for stat, i in info.items()
        },
        (
            {stat: i["energy_entity_name"] for stat, i in info.items()}
            if entity_part_when_distinct()
            else None
        ),
    )
    result: dict[str, Any] = {
        "kind": kind,
        "devices": [
            {
                "stat": device[STAT],
                "name": device.get(NAME)
                or (
                    info[device[STAT]]["energy_entity_name"]
                    if device[STAT] in ambiguous
                    else None
                )
                or info[device[STAT]]["energy_name"]
                or info[device[STAT]]["name"]
                or device[STAT],
                "parent": device.get(PARENT),
                "stat_rate": device.get(RATE),
                "area": info[device[STAT]]["area_name"],
                "stat_type": info[device[STAT]]["stat_type"],
                # A gas meter counts m³ or kWh; the card cannot read the unit
                # of an external statistic itself.
                "unit": info[device[STAT]]["unit"],
            }
            for device in devices
        ],
        "sources": [
            {
                "type": source["type"],
                "role": role,
                "stat": stat,
                "name": source.get(NAME) or info[stat]["name"] or stat,
                "unit": info[stat]["unit"],
                # Home Assistant's power sensor of the source, for its power
                # now (signed for grid and battery) and for Home now; a
                # battery direction has its own (positive) one.
                **(
                    {"stat_rate": rate}
                    if isinstance(rate := _row_rate(source, role), str)
                    else {}
                ),
            }
            for source, role, stat in rows
        ],
        "groups": groups_of(groups, kind),
        # Where a solar source of the list feeds into one of its devices.
        "solar_places": {
            solar: meter
            for solar, meter in runtime.solar_places.places_in(
                _electricity_stats(prefs)
            ).items()
            if meter in {d[STAT] for d in devices}
            and any(
                s.get("type") == "solar" and s.get("stat_energy_from") == solar
                for s in sources
            )
        },
        # The rest device that counts the untracked consumption of a parent.
        "rest_of": (
            rest_parents(runtime, prefs) if kind is DeviceKind.ELECTRICITY else {}
        ),
        "water_unit": water_unit(hass),
        "gas_unit": gas_unit(hass),
        "home_supported": energy_access.home_supported(),
    }
    allowed = stats | {
        rate for item in (*devices, *sources) if isinstance(rate := item.get(RATE), str)
    }
    validation = await _async_card_validation(hass, runtime, prefs)
    result["ha_issues"] = card_ha_issues(
        ha_issues(prefs, validation or {}, _issues(hass, prefs)), allowed
    )
    if ATTR_PERIOD in msg:
        result |= await _async_period(
            hass,
            {kind: devices},
            sources,
            msg[ATTR_PERIOD],
            with_home=kind == DeviceKind.ELECTRICITY,
        )
    connection.send_result(msg["id"], result)


def _row_rate(source: Mapping[str, Any], role: str) -> Any:
    """Return the power sensor of a source row: its direction's, or the source's."""
    key = next((k for k, r in BATTERY_DIRECTION_ROLES.items() if r == role), None)
    if key is None:
        return source.get(RATE)
    config = source.get("power_config")
    return (
        config.get(key.replace("energy", "rate"))
        if isinstance(config, Mapping)
        else None
    )


@websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/export",
        vol.Optional(ATTR_BACKUP_ID): str,
    }
)
@require_admin
@async_response
async def websocket_export(
    hass: HomeAssistant, connection: ActiveConnection, msg: dict[str, Any]
) -> None:
    """Return the sources, devices and groups as an export document.

    With `backup_id`, the content of that backup (its groups when it has
    them); otherwise the current settings and groups.
    """
    runtime = _runtime(hass)
    exported = dt_util.utcnow().isoformat()
    if ATTR_BACKUP_ID in msg:
        backup = runtime.backups.get(msg[ATTR_BACKUP_ID])
        if backup is None:
            raise _error("backup_not_found", backup_id=msg[ATTR_BACKUP_ID])
        document = build_export(
            backup["data"], exported, backup, _exported_groups(backup.get("groups"))
        )
    else:
        prefs = await energy_access.async_get_prefs(hass)
        document = build_export(
            prefs,
            exported,
            None,
            _exported_groups(clean_groups(runtime.groups.groups(), prefs)),
        )
    connection.send_result(msg["id"], document)


def _exported_groups(groups: Groups | None) -> Groups | None:
    """Return the groups to export: before 2026.12 without the (empty) gas kind.

    0.11 refuses files with unknown keys; a file without gas groups stays
    readable after going back to it.
    """
    if groups is None or energy_access.gas_devices_supported():
        return groups
    return {kind: entries for kind, entries in groups.items() if kind != DeviceKind.GAS}


def _imported(
    prefs: Prefs, groups: Groups, document: Any
) -> tuple[dict[str, Any], dict[str, Any], Groups | None]:
    """Return the preferences with an import applied, the changed lists and groups.

    The groups are the imported ones, with `groups` for a kind the file does
    not hold, or None for a file without any.
    """
    try:
        data, imported_groups = parse_import(document)
    except InvalidImportError as err:
        raise _error("invalid_import", error=str(err)) from err
    if imported_groups is not None:
        imported_groups = groups | imported_groups
    update = {key: value for key, value in data.items() if prefs.get(key) != value}
    _refuse_home_without_support(update)
    return dict(prefs) | update, update, imported_groups


def _imported_groups_change(
    runtime: EnergyFlowMapperData, new: Mapping[str, Any], imported: Groups | None
) -> bool:
    """Return whether an import changes the groups as they will look afterwards.

    Both sides are cleaned against the imported preferences `new`, so a device
    that comes back with the import counts as it will be seen. Only call this
    once the imported lists have passed Home Assistant's schemas; cleaning
    needs well-formed devices.
    """
    return imported is not None and clean_groups(imported, new) != clean_groups(
        runtime.groups.groups(), new
    )


_IMPORT_SCHEMA: dict[vol.Marker | str, Any] = {
    vol.Required(ATTR_BASE_HASH): str,
    vol.Required(ATTR_DOCUMENT): dict,
}


@websocket_command({vol.Required("type"): f"{DOMAIN}/import_check", **_IMPORT_SCHEMA})
@require_admin
@async_response
async def websocket_import_check(
    hass: HomeAssistant, connection: ActiveConnection, msg: dict[str, Any]
) -> None:
    """Check an export document against the current settings without saving.

    Answers like `validate`; `changed` is False when the file holds the
    current settings already.
    """
    runtime = _runtime(hass)
    prefs, groups = await _async_current(hass, runtime, msg[ATTR_BASE_HASH])
    new, update, imported_groups = _imported(prefs, groups, msg[ATTR_DOCUMENT])
    # A file is not checked like a draft: its lists may be malformed, so
    # Home Assistant's schemas come first and the hierarchy only after them.
    rejected = energy_access.schema_error(update)
    cache = _cache(runtime)
    before = _checked_issues(hass, prefs, cache)
    issues = _checked_issues(hass, new, cache) if rejected is None else []
    groups_changed = False
    new_groups = groups
    if rejected is None:
        groups_changed = _imported_groups_change(runtime, new, imported_groups)
        new_groups = clean_groups(
            imported_groups
            if groups_changed and imported_groups
            else runtime.groups.groups(),
            new,
        )
    connection.send_result(
        msg["id"],
        {
            "valid": not new_errors(before, issues) and rejected is None,
            "changed": bool(update) or groups_changed,
            "issues": issue_dicts(before, issues),
            "rejected": rejected,
            "diff": (
                [*diff(prefs, new), *diff_groups(groups, new_groups)]
                if rejected is None
                else []
            ),
        },
    )


@websocket_command({vol.Required("type"): f"{DOMAIN}/import", **_IMPORT_SCHEMA})
@require_admin
@async_response
async def websocket_import(
    hass: HomeAssistant, connection: ActiveConnection, msg: dict[str, Any]
) -> None:
    """Import an export document; the current content is backed up first."""
    runtime = _runtime(hass)
    async with runtime.lock:
        prefs, groups = await _async_current(hass, runtime, msg[ATTR_BASE_HASH])
        new, update, imported_groups = _imported(prefs, groups, msg[ATTR_DOCUMENT])
        energy_access.validate(update)
        groups_changed = _imported_groups_change(runtime, new, imported_groups)
        _refuse_errors(new_errors(_issues(hass, prefs), _issues(hass, new)))
        if not update and not groups_changed:
            _send_unchanged(connection, msg)
            return
        result = await _async_write_with_backup(
            connection,
            prefs,
            update,
            new_groups=imported_groups if groups_changed else None,
            summary={"imported": 1},
        )
    connection.send_result(msg["id"], result)


def _known_stats(
    hass: HomeAssistant, prefs: Prefs, *, with_sources: bool
) -> set[tuple[str, str]]:
    """Return (kind, stat) of devices and free meters, and of sources if wanted.

    A draft may add a free meter as a device.
    """
    known = {
        (kind.value, device[STAT])
        for kind, key in DEVICE_KEYS.items()
        for device in prefs.get(key, [])
    } | {
        (kind.value, candidate["stat"])
        for kind in DEVICE_KEYS
        for candidate in async_candidates(hass, prefs, kind)
    }
    if with_sources:
        known |= {
            (source_kind(source).value, stat)
            for source in prefs.get(KEY_SOURCES, [])
            for stat in source_energy_stats([source])
        }
    return known


@websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/ignore_suggestion",
        vol.Required(ATTR_KIND): _KINDS,
        vol.Required("stat"): str,
        vol.Required("parent"): str,
    }
)
@require_admin
@async_response
async def websocket_ignore_suggestion(
    hass: HomeAssistant, connection: ActiveConnection, msg: dict[str, Any]
) -> None:
    """Stop suggesting `stat` below `parent`; returns the ignored list."""
    runtime = _runtime(hass)
    _refuse_gas(msg[ATTR_KIND])
    prefs = await energy_access.async_get_prefs(hass)
    await runtime.suggestions.async_ignore(
        {"kind": msg[ATTR_KIND], "stat": msg["stat"], "parent": msg["parent"]},
        _known_stats(hass, prefs, with_sources=False),
    )
    connection.send_result(msg["id"], {"ignored": runtime.suggestions.ignored()})


@websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/clear_suggestions",
        vol.Optional(ATTR_KIND): _TABS,
    }
)
@require_admin
@async_response
async def websocket_clear_suggestions(
    hass: HomeAssistant, connection: ActiveConnection, msg: dict[str, Any]
) -> None:
    """Show the ignored suggestions of one list (or all) again."""
    runtime = _runtime(hass)
    await runtime.suggestions.async_clear(msg.get(ATTR_KIND))
    connection.send_result(msg["id"], {"ignored": runtime.suggestions.ignored()})


@websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/dismiss_hint",
        vol.Required("code"): str,
        vol.Required(ATTR_KIND): _TABS,
        vol.Required("stat"): str,
        vol.Optional("role"): str,
        # The event of a safety-net hint: its hour (with time zone) or its day.
        vol.Optional("hour"): vol.All(str, _event(event_hour)),
        vol.Optional("day"): vol.All(str, _event(event_day)),
    }
)
@require_admin
@async_response
async def websocket_dismiss_hint(
    hass: HomeAssistant, connection: ActiveConnection, msg: dict[str, Any]
) -> None:
    """Hide a hint for every admin; returns the dismissed hints.

    A safety-net hint is hidden for the event (`hour` or `day`) it names only.
    """
    runtime = _runtime(hass)
    prefs = await energy_access.async_get_prefs(hass)
    hint = {
        key: msg[key]
        for key in ("code", ATTR_KIND, "stat", "role", "hour", "day")
        if key in msg
    }
    await runtime.suggestions.async_dismiss(
        hint, _known_stats(hass, prefs, with_sources=True)
    )
    connection.send_result(msg["id"], {"dismissed": runtime.suggestions.dismissed()})


@websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/place_solar",
        vol.Required("solar"): vol.All(str, vol.Length(min=1)),
        vol.Required("stat"): vol.Any(vol.All(str, vol.Length(min=1)), None),
    }
)
@require_admin
@async_response
async def websocket_place_solar(
    hass: HomeAssistant, connection: ActiveConnection, msg: dict[str, Any]
) -> None:
    """Place a solar at the meter `stat` (None: nowhere); returns the places.

    Written at once: a place is our annotation, the energy settings do not
    change by it.
    """
    runtime = _runtime(hass)
    stat = msg["stat"]
    if stat is not None:
        prefs = await energy_access.async_get_prefs(hass)
        holds = SolarHolds(hass, prefs, runtime.helpers)
        # A solar is never placed at itself or a meter made only of a solar.
        if stat == msg["solar"] or holds.is_solar(stat):
            raise ServiceValidationError(
                translation_domain=DOMAIN,
                translation_key="solar_place_refused",
                translation_placeholders={"entity": stat},
            )
    places = await runtime.solar_places.async_set(msg["solar"], stat)
    connection.send_result(msg["id"], {"places": places})
