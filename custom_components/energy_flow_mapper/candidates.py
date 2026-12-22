"""Describe statistics and find sensors and statistics that are not used yet."""

from __future__ import annotations

from collections.abc import Collection, Mapping
from typing import Any

from homeassistant.components.recorder.statistics import async_list_statistic_ids
from homeassistant.components.sensor import (
    ATTR_STATE_CLASS,
    SensorDeviceClass,
    SensorStateClass,
)
from homeassistant.const import (
    ATTR_DEVICE_CLASS,
    ATTR_FRIENDLY_NAME,
    ATTR_UNIT_OF_MEASUREMENT,
    MAJOR_VERSION,
    MINOR_VERSION,
    PATCH_VERSION,
    UnitOfEnergy,
    UnitOfPower,
    UnitOfVolume,
    UnitOfVolumeFlowRate,
)
from homeassistant.core import HomeAssistant, callback, valid_entity_id
from homeassistant.helpers import area_registry as ar
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers import floor_registry as fr
from homeassistant.loader import IntegrationNotLoaded, async_get_loaded_integration

from .hierarchy import (
    DEVICE_KEYS,
    KEY_SOURCES,
    STAT,
    DeviceKind,
    Prefs,
    child_pairs,
    source_roles,
    used_stats,
)
from .meter_inputs import Cache, meter_inputs

ENERGY_UNITS = frozenset(unit.value for unit in UnitOfEnergy)
POWER_UNITS = frozenset(unit.value for unit in UnitOfPower)
# The units Home Assistant accepts for water meters.
WATER_UNITS = frozenset(
    unit.value
    for unit in (
        UnitOfVolume.CENTUM_CUBIC_FEET,
        UnitOfVolume.CUBIC_FEET,
        UnitOfVolume.CUBIC_METERS,
        UnitOfVolume.GALLONS,
        UnitOfVolume.LITERS,
        UnitOfVolume.MILLE_CUBIC_FEET,
    )
)
# The volume units Home Assistant accepts for gas meters.
GAS_UNITS = frozenset(
    unit.value
    for unit in (
        UnitOfVolume.CENTUM_CUBIC_FEET,
        UnitOfVolume.CUBIC_FEET,
        UnitOfVolume.CUBIC_METERS,
        UnitOfVolume.LITERS,
        UnitOfVolume.MILLE_CUBIC_FEET,
    )
)
UNITS: dict[DeviceKind, frozenset[str]] = {
    DeviceKind.ELECTRICITY: ENERGY_UNITS,
    DeviceKind.WATER: WATER_UNITS,
    DeviceKind.GAS: GAS_UNITS,
}
# Flow units an integral helper turns into a water unit, with the time unit it
# integrates over: L/min over minutes gives L. mL/s is left out, mL being no
# water unit of the energy dashboard.
FLOW_TIME_UNITS: dict[str, str] = {
    UnitOfVolumeFlowRate.LITERS_PER_SECOND: "s",
    UnitOfVolumeFlowRate.LITERS_PER_MINUTE: "min",
    UnitOfVolumeFlowRate.LITERS_PER_HOUR: "h",
    UnitOfVolumeFlowRate.CUBIC_METERS_PER_SECOND: "s",
    UnitOfVolumeFlowRate.CUBIC_METERS_PER_MINUTE: "min",
    UnitOfVolumeFlowRate.CUBIC_METERS_PER_HOUR: "h",
    UnitOfVolumeFlowRate.CUBIC_FEET_PER_MINUTE: "min",
    UnitOfVolumeFlowRate.GALLONS_PER_MINUTE: "min",
    UnitOfVolumeFlowRate.GALLONS_PER_HOUR: "h",
    UnitOfVolumeFlowRate.GALLONS_PER_DAY: "d",
}
# The flows an integral helper turns into a gas unit: gallons are no gas unit.
GAS_FLOW_TIME_UNITS: dict[str, str] = {
    unit: time for unit, time in FLOW_TIME_UNITS.items() if not unit.startswith("gal")
}
# Units of the rate sensors a meter can be created for.
RATE_UNITS: dict[DeviceKind, frozenset[str]] = {
    DeviceKind.ELECTRICITY: POWER_UNITS,
    DeviceKind.WATER: frozenset(FLOW_TIME_UNITS),
    DeviceKind.GAS: frozenset(GAS_FLOW_TIME_UNITS),
}
# The units each device list accepts. A gas meter may also count in an energy
# unit (Home Assistant's own check allows both); free gas meters are still
# only the sensors of the gas device class (`UNITS`).
DEVICE_UNITS: dict[DeviceKind, frozenset[str]] = {
    DeviceKind.ELECTRICITY: ENERGY_UNITS,
    DeviceKind.WATER: WATER_UNITS,
    DeviceKind.GAS: GAS_UNITS | ENERGY_UNITS,
}
# Device class of a meter, and of the sensor suggested as its `stat_rate`.
METER_CLASSES: dict[DeviceKind, tuple[SensorDeviceClass, SensorDeviceClass]] = {
    DeviceKind.ELECTRICITY: (SensorDeviceClass.ENERGY, SensorDeviceClass.POWER),
    DeviceKind.WATER: (SensorDeviceClass.WATER, SensorDeviceClass.VOLUME_FLOW_RATE),
    DeviceKind.GAS: (SensorDeviceClass.GAS, SensorDeviceClass.VOLUME_FLOW_RATE),
}
METER_STATE_CLASSES = (SensorStateClass.TOTAL, SensorStateClass.TOTAL_INCREASING)
INTEGRATION_DOMAIN = "integration"


def _device_class(hass: HomeAssistant, entity_id: str) -> str | None:
    state = hass.states.get(entity_id)
    if state is not None and ATTR_DEVICE_CLASS in state.attributes:
        return str(state.attributes[ATTR_DEVICE_CLASS])
    entry = er.async_get(hass).async_get(entity_id)
    if entry is None:
        return None
    return entry.device_class or entry.original_device_class


def _entity_name(entry: er.RegistryEntry | None, device_name: str | None) -> str | None:
    """Return the full name of an entity the way Home Assistant builds it.

    A name set by the user is the full name; otherwise entities with
    `has_entity_name` combine the device name and their own name. This does
    not depend on the state, which may not be there yet after a restart.
    """
    if entry is None:
        return None
    if entry.name:
        return entry.name
    if entry.has_entity_name and device_name:
        return (
            f"{device_name} {entry.original_name}"
            if entry.original_name
            else device_name
        )
    return entry.original_name


def _energy_device_name(
    hass: HomeAssistant,
    entry: er.RegistryEntry,
    device: Any,
    device_name: str | None,
    *,
    with_entity: bool = False,
) -> str | None:
    """Return the name Home Assistant's energy dashboard gives a device.

    The dashboard names a device without its own name with the name parts
    "parent device" and "device", following the context: the device unless the
    entity has its own area and name, the parent device (`parent_device_id`,
    never `via_device_id`) only for a child device without an area. None when
    neither applies; the entity's name stays then. `with_entity` adds the
    entity's own name, as HA does for a device with several meters (2026.11.2).
    """
    follows_device = str(entry.next_name_part) == "device"
    own_name = entry.name if entry.name is not None else entry.original_name
    parts: list[str] = []
    if (
        follows_device
        and str(getattr(device, "next_name_part", None)) == "parent_device"
    ):
        parent = dr.async_get(hass).async_get(getattr(device, "parent_device_id", ""))
        parts.append(
            getattr(parent, "name_by_user", None) or getattr(parent, "name", None) or ""
        )
    if follows_device or not own_name:
        parts.append(device_name or "")
    if with_entity:
        parts.append(own_name or "")
    return " ".join(part for part in parts if part) or None


# Helpers that get their own mark in the panel; other helpers are "helper".
_HELPER_TYPES = {
    "integration": "integral",
    "group": "group",
    "template": "template",
    "utility_meter": "utility_meter",
}


def _stat_type(hass: HomeAssistant, entry: er.RegistryEntry | None) -> str | None:
    """Return the kind of helper an entity belongs to, or None for a sensor."""
    if entry is None:
        return None
    if entry.platform in _HELPER_TYPES:
        return _HELPER_TYPES[entry.platform]
    try:
        integration = async_get_loaded_integration(hass, entry.platform)
    except IntegrationNotLoaded:
        return None
    return "helper" if integration.integration_type == "helper" else None


def _ha_version() -> tuple[int, int, int]:
    """Return Home Assistant's version; a beta counts as its release."""
    patch = int(
        "".join(c for c in str(PATCH_VERSION).split(".")[0] if c.isdigit()) or 0
    )
    return (MAJOR_VERSION, MINOR_VERSION, patch)


@callback
def entity_part_when_distinct() -> bool:
    """Return True if HA adds the entity name only where it tells devices apart.

    From 2026.12 (frontend #56192) devices that only share a name keep it when
    their entity names are the same too.
    """
    return _ha_version()[:2] >= (2026, 12)


@callback
def names_with_entity() -> bool:
    """Return True if HA adds the entity name to devices that share a name.

    From 2026.11.2 (frontend 20261028.6) the energy dashboard names devices
    that own several meters of the same kind after device and entity.
    """
    return _ha_version() >= (2026, 11, 2)


@callback
def names_by_device() -> bool:
    """Return True if Home Assistant names energy devices after their device.

    From 2026.11, the energy dashboard names an individual device after its
    upstream HA device and device instead of the entity.
    """
    return (MAJOR_VERSION, MINOR_VERSION) >= (2026, 11)


def async_stat_info(
    hass: HomeAssistant,
    stat: str,
    external: Mapping[str, Mapping[str, Any]] | None = None,
) -> dict[str, Any]:
    """Return name, unit, device, area and floor of a statistic.

    Statistics that are not entities (external statistics) get name and unit
    from the recorder metadata in `external`, if known, and the device class
    that fits the unit.
    """
    info: dict[str, Any] = {
        "stat": stat,
        "entity_id": None,
        "name": None,
        "energy_name": None,
        # The name with the entity part, for devices that share a name (HA
        # 2026.11.2 and newer; None otherwise).
        "energy_entity_name": None,
        "unit": None,
        "device_class": None,
        "device_id": None,
        "device_name": None,
        "area_id": None,
        "area_name": None,
        "floor_id": None,
        "floor_name": None,
        # What the statistic comes from: a kind of helper, "external", or
        # None for a device's sensor.
        "stat_type": None,
    }
    if not valid_entity_id(stat):
        info["stat_type"] = "external"
        meta = (external or {}).get(stat)
        if meta is not None:
            info["name"] = meta.get("name")
            info["unit"] = meta.get("statistics_unit_of_measurement")
            info["device_class"] = (
                SensorDeviceClass.WATER.value
                if info["unit"] in WATER_UNITS
                else SensorDeviceClass.ENERGY.value
            )
        return info

    state = hass.states.get(stat)
    entry = er.async_get(hass).async_get(stat)
    info["entity_id"] = stat
    info["stat_type"] = _stat_type(hass, entry)
    info["device_class"] = _device_class(hass, stat)
    device = None
    if entry is not None and entry.device_id:
        device = dr.async_get(hass).async_get(entry.device_id)
    if device is not None:
        info["device_id"] = device.id
        info["device_name"] = device.name_by_user or device.name

    if state is not None:
        info["unit"] = state.attributes.get(ATTR_UNIT_OF_MEASUREMENT)
    if entry is not None:
        info["unit"] = info["unit"] or entry.unit_of_measurement
    info["name"] = _entity_name(entry, info["device_name"]) or (
        state.attributes.get(ATTR_FRIENDLY_NAME) if state is not None else None
    )
    info["energy_name"] = info["name"]
    if entry is not None and device is not None and names_by_device():
        device_label = _energy_device_name(hass, entry, device, info["device_name"])
        info["energy_name"] = device_label or info["name"]
        # Only a device label can collide; set only then, so its presence
        # also says the energy name is the device label.
        if device_label and names_with_entity():
            info["energy_entity_name"] = _energy_device_name(
                hass, entry, device, info["device_name"], with_entity=True
            )

    area_id = (entry.area_id if entry else None) or (device.area_id if device else None)
    area = ar.async_get(hass).async_get_area(area_id) if area_id else None
    if area is not None:
        info["area_id"] = area.id
        info["area_name"] = area.name
        floor = (
            fr.async_get(hass).async_get_floor(area.floor_id) if area.floor_id else None
        )
        if floor is not None:
            info["floor_id"] = floor.floor_id
            info["floor_name"] = floor.name
    return info


@callback
def async_stats_info(
    hass: HomeAssistant,
    prefs: Prefs,
    external: Mapping[str, Mapping[str, Any]] | None = None,
) -> dict[str, dict[str, Any]]:
    """Describe every statistic referenced in the preferences."""
    return {
        stat: async_stat_info(hass, stat, external)
        for stat in sorted(used_stats(prefs))
    }


@callback
def async_stat_units(hass: HomeAssistant, prefs: Prefs) -> dict[str, str | None]:
    """Return the unit of each device statistic (both lists) that exists.

    Missing statistics are left out (they get a warning); external statistics
    map to None because their unit is not known here.
    """
    registry = er.async_get(hass)
    units: dict[str, str | None] = {}
    devices = [device for key in DEVICE_KEYS.values() for device in prefs.get(key, [])]
    for device in devices:
        stat = device[STAT]
        if not valid_entity_id(stat):
            units[stat] = None
            continue
        state = hass.states.get(stat)
        entry = registry.async_get(stat)
        if state is None and entry is None:
            continue
        unit = state.attributes.get(ATTR_UNIT_OF_MEASUREMENT) if state else None
        units[stat] = unit or (entry.unit_of_measurement if entry else None)
    return units


def rate_sensor(
    hass: HomeAssistant, device_id: str | None, device_class: SensorDeviceClass
) -> str | None:
    """Return the first sensor of a device with that class (power, flow)."""
    if device_id is None:
        return None
    entries = er.async_entries_for_device(er.async_get(hass), device_id)
    return next(
        (
            entry.entity_id
            for entry in sorted(entries, key=lambda e: e.entity_id)
            if entry.domain == "sensor"
            and _device_class(hass, entry.entity_id) == device_class
        ),
        None,
    )


def settings_meters(prefs: Prefs) -> list[str]:
    """Return the meters of the settings: devices (both lists), then sources."""
    devices = [
        device[STAT] for key in DEVICE_KEYS.values() for device in prefs.get(key, [])
    ]
    sources = [stat for _, stat in source_roles(prefs.get(KEY_SOURCES, []))]
    return list(dict.fromkeys([*devices, *sources]))


@callback
def async_contained_in(
    hass: HomeAssistant, prefs: Prefs, cache: Cache | None = None
) -> dict[str, str]:
    """Map every input of a meter of the settings to the meter that holds it.

    Inputs from all levels (see `meter_inputs`), subtracted ones too. When
    several meters hold it, the innermost: a sum in the settings rather than
    the template of the settings that holds the sum; else the first one.
    """
    cache = {} if cache is None else cache
    held = {
        meter: meter_inputs(hass, meter, cache)["entities"]
        for meter in settings_meters(prefs)
    }
    holder: dict[str, str] = {}
    for meter, entities in held.items():
        for entity in entities:
            current = holder.get(entity)
            if current is None or meter in held[current]:
                holder[entity] = meter
    return holder


@callback
def async_candidates(
    hass: HomeAssistant,
    prefs: Prefs,
    kind: DeviceKind = DeviceKind.ELECTRICITY,
    cache: Cache | None = None,
) -> list[dict[str, Any]]:
    """Return energy (water, gas) meters that are not used in the dashboard yet.

    Each candidate suggests a power (or flow) sensor of the same device as
    `stat_rate`, in its field `power`, and names the meter of the settings
    that holds it already in `contained_in` (None if none does). Disabled
    entities have no state and are therefore never listed. `cache` is the
    `meter_inputs` cache of the request.
    """
    meter_class, rate_class = METER_CLASSES[kind]
    used = used_stats(prefs)
    holder = async_contained_in(hass, prefs, cache)
    candidates = []
    for state in hass.states.async_all("sensor"):
        if (
            state.entity_id in used
            or state.attributes.get(ATTR_DEVICE_CLASS) != meter_class
            or state.attributes.get(ATTR_STATE_CLASS) not in METER_STATE_CLASSES
        ):
            continue
        info = async_stat_info(hass, state.entity_id)
        info["power"] = rate_sensor(hass, info["device_id"], rate_class)
        info["contained_in"] = holder.get(state.entity_id)
        candidates.append(info)
    return _sorted(candidates)


def _sorted(candidates: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return sorted(
        candidates,
        key=lambda c: (
            (c["area_name"] or "").casefold(),
            (c["name"] or c["stat"]).casefold(),
        ),
    )


async def async_external_statistics(
    hass: HomeAssistant, statistic_ids: Collection[str] | None = None
) -> dict[str, dict[str, Any]]:
    """Return external statistics with a sum in an energy or water unit, by ID.

    External statistics (e.g. from energy supplier portals) belong to no
    entity; their ID contains a colon. Without a recorder there are none.
    With `statistic_ids`, only those are looked up, which the recorder answers
    from its cache; an empty collection needs no lookup at all.
    """
    if "recorder" not in hass.config.components or (
        statistic_ids is not None and not statistic_ids
    ):
        return {}
    if statistic_ids is None:
        statistics = await async_list_statistic_ids(hass, statistic_type="sum")
    else:
        # The recorder refuses a type together with IDs (once an ID is not in
        # its cache), so the sum is checked here.
        statistics = [
            meta
            for meta in await async_list_statistic_ids(
                hass, statistic_ids=set(statistic_ids)
            )
            if meta.get("has_sum")
        ]
    return {
        meta["statistic_id"]: meta
        for meta in statistics
        if not valid_entity_id(meta["statistic_id"])
        and meta.get("statistics_unit_of_measurement") in ENERGY_UNITS | WATER_UNITS
    }


@callback
def async_external_candidates(
    hass: HomeAssistant,
    prefs: Prefs,
    external: Mapping[str, Mapping[str, Any]],
    kind: DeviceKind = DeviceKind.ELECTRICITY,
) -> list[dict[str, Any]]:
    """Return external energy (water, gas) statistics that are not used yet.

    A volume statistic may measure water or gas; the user decides.
    """
    used = used_stats(prefs)
    return _sorted(
        [
            async_stat_info(hass, stat, external)
            | {"power": None, "external": True, "contained_in": None}
            for stat, meta in external.items()
            if stat not in used
            and meta.get("statistics_unit_of_measurement") in UNITS[kind]
        ]
    )


@callback
def async_integral_sources(hass: HomeAssistant) -> set[str]:
    """Return the sensors that already feed an integral helper."""
    return {
        str(entry.options.get("source"))
        for entry in hass.config_entries.async_entries(INTEGRATION_DOMAIN)
        if entry.options.get("source")
    }


def _has_meter(
    hass: HomeAssistant, device_id: str | None, meter_class: SensorDeviceClass
) -> bool:
    """Return True if a device already has a meter of that class."""
    if device_id is None:
        return False
    for entry in er.async_entries_for_device(er.async_get(hass), device_id):
        state = hass.states.get(entry.entity_id)
        if (
            state is not None
            and state.attributes.get(ATTR_DEVICE_CLASS) == meter_class
            and state.attributes.get(ATTR_STATE_CLASS) in METER_STATE_CLASSES
        ):
            return True
    return False


@callback
def async_power_candidates(
    hass: HomeAssistant,
    prefs: Prefs,
    kind: DeviceKind = DeviceKind.ELECTRICITY,
) -> list[dict[str, Any]]:
    """Return power (or flow) sensors that have no meter yet.

    Left out: sensors used anywhere in the preferences, sensors of a device
    that has a meter of the kind, sensors in a unit no meter can be made of,
    and sensors that already feed an integral helper.
    """
    meter_class, rate_class = METER_CLASSES[kind]
    used = used_stats(prefs) | async_integral_sources(hass)
    registry = er.async_get(hass)
    candidates = []
    for state in hass.states.async_all("sensor"):
        if (
            state.entity_id in used
            or state.attributes.get(ATTR_DEVICE_CLASS) != rate_class
            or state.attributes.get(ATTR_UNIT_OF_MEASUREMENT) not in RATE_UNITS[kind]
        ):
            continue
        entry = registry.async_get(state.entity_id)
        if _has_meter(hass, entry.device_id if entry else None, meter_class):
            continue
        candidates.append(async_stat_info(hass, state.entity_id))
    return _sorted(candidates)


@callback
def async_is_rate_sensor(hass: HomeAssistant, entity_id: str, kind: DeviceKind) -> bool:
    """Return whether `entity_id` is a power (or flow) sensor a meter can be made of.

    Unlike `async_power_candidates`, a sensor that is used or has a meter
    counts too: the power sensor of a source has the source's meter.
    """
    _, rate_class = METER_CLASSES[kind]
    state = hass.states.get(entity_id)
    return (
        entity_id.startswith("sensor.")
        and state is not None
        and state.attributes.get(ATTR_DEVICE_CLASS) == rate_class
        and state.attributes.get(ATTR_UNIT_OF_MEASUREMENT) in RATE_UNITS[kind]
    )


@callback
def async_mark_created(
    hass: HomeAssistant,
    infos: Collection[dict[str, Any]],
    created_entries: Collection[str],
) -> None:
    """Flag statistics whose entity belongs to a helper created by the panel."""
    registry = er.async_get(hass)
    for info in infos:
        entry = registry.async_get(info["entity_id"]) if info["entity_id"] else None
        info["created_helper"] = (
            entry is not None and entry.config_entry_id in created_entries
        )


def mark_daily_reset(infos: Collection[dict[str, Any]], daily: Collection[str]) -> None:
    """Flag statistics that reset every day (see `daily_reset`)."""
    for info in infos:
        info["daily_reset"] = info["stat"] in daily


@callback
def async_child_pairs(
    hass: HomeAssistant,
    prefs: Prefs,
    free: Mapping[DeviceKind, Collection[str]] | None = None,
) -> list[dict[str, str]]:
    """Return "included in" suggestions from Home Assistant's child devices.

    `free` are the free meters per list, so a meter that a draft adds as a
    device gets its suggestion too. Only the child device link
    (`parent_device_id`) counts; `via_device_id` describes how Home Assistant
    reaches a device, not where its energy flows.
    """
    entities = er.async_get(hass)
    devices = dr.async_get(hass)
    pairs: list[dict[str, str]] = []
    for kind, key in DEVICE_KEYS.items():
        saved = [device[STAT] for device in prefs.get(key, [])]
        stat_devices: dict[str, str | None] = {}
        parents: dict[str, str] = {}
        for stat in [*saved, *(free or {}).get(kind, [])]:
            entry = entities.async_get(stat)
            device_id = entry.device_id if entry is not None else None
            stat_devices[stat] = device_id
            registry_device = devices.async_get(device_id) if device_id else None
            parent = getattr(registry_device, "parent_device_id", None)
            if device_id and isinstance(parent, str):
                parents[device_id] = parent
        pairs.extend(child_pairs(stat_devices, parents, kind, set(saved)))
    return pairs
