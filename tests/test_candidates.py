"""Tests for statistic metadata and unused energy sensors."""

from __future__ import annotations

from copy import deepcopy
from typing import Any

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.helpers import area_registry as ar
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.loader import async_get_integration

from custom_components.energy_flow_mapper import candidates as candidates_module
from custom_components.energy_flow_mapper.candidates import (
    ENERGY_UNITS,
    WATER_UNITS,
    async_candidates,
    async_child_pairs,
    async_external_candidates,
    async_external_statistics,
    async_integral_sources,
    async_mark_created,
    async_power_candidates,
    async_stat_info,
    async_stat_units,
    async_stats_info,
)
from custom_components.energy_flow_mapper.hierarchy import DeviceKind

from .common import MockConfigEntry
from .conftest import ENERGY_PREFS, _meter


@pytest.mark.usefixtures("sensors")
async def test_stat_info_with_device_area_and_floor(hass: HomeAssistant) -> None:
    """Entity statistics get name, unit, device, area and floor."""
    info = async_stat_info(hass, "sensor.printer_energy")
    assert info["entity_id"] == "sensor.printer_energy"
    assert info["name"] == "Printer energy"
    assert info["unit"] == "kWh"
    assert info["device_class"] == "energy"
    assert info["device_name"] == "Printer"
    assert info["device_id"] is not None
    assert info["area_name"] == "Office"
    assert info["floor_name"] == "Ground floor"


@pytest.mark.usefixtures("sensors")
async def test_stat_info_entity_area_without_floor(hass: HomeAssistant) -> None:
    """An area set on the entity itself is used; it has no floor."""
    info = async_stat_info(hass, "sensor.kitchen_energy")
    assert info["area_name"] == "Kitchen"
    assert info["floor_id"] is None
    assert info["device_id"] is None


async def test_stat_info_external_and_unknown(hass: HomeAssistant) -> None:
    """External statistics only have an ID; unknown entities have no data."""
    external = async_stat_info(hass, "portal:energy_import")
    assert external["stat"] == "portal:energy_import"
    assert external["entity_id"] is None
    assert external["name"] is None

    unknown = async_stat_info(hass, "sensor.unknown")
    assert unknown["entity_id"] == "sensor.unknown"
    assert unknown["name"] is None
    assert unknown["unit"] is None
    assert unknown["device_class"] is None


async def test_stat_info_from_registry_only(hass: HomeAssistant) -> None:
    """Without a state, name, unit and class come from the registry."""
    er.async_get(hass).async_get_or_create(
        "sensor",
        "test",
        "offline",
        suggested_object_id="offline",
        original_name="Offline meter",
        original_device_class="energy",
        unit_of_measurement="Wh",
    )
    info = async_stat_info(hass, "sensor.offline")
    assert info["name"] == "Offline meter"
    assert info["unit"] == "Wh"
    assert info["device_class"] == "energy"


async def test_stat_info_type_of_helpers_and_external(hass: HomeAssistant) -> None:
    """Helpers say which kind they are; device sensors and unknowns say nothing."""
    registry = er.async_get(hass)
    for platform in (
        "integration",
        "group",
        "template",
        "utility_meter",
        "statistics",
        "shelly",
    ):
        registry.async_get_or_create(
            "sensor", platform, f"{platform}_1", suggested_object_id=platform
        )
    # Another helper is only known as one once its integration is loaded.
    assert async_stat_info(hass, "sensor.statistics")["stat_type"] is None
    await async_get_integration(hass, "statistics")
    await async_get_integration(hass, "shelly")
    types = {
        stat: async_stat_info(hass, stat)["stat_type"]
        for stat in (
            "sensor.integration",
            "sensor.group",
            "sensor.template",
            "sensor.utility_meter",
            "sensor.statistics",
            "sensor.shelly",
            "sensor.unknown",
            "portal:energy_import",
        )
    }
    assert types == {
        "sensor.integration": "integral",
        "sensor.group": "group",
        "sensor.template": "template",
        "sensor.utility_meter": "utility_meter",
        "sensor.statistics": "helper",
        "sensor.shelly": None,
        "sensor.unknown": None,
        "portal:energy_import": "external",
    }


@pytest.mark.usefixtures("sensors")
async def test_stats_info_covers_all_used_statistics(hass: HomeAssistant) -> None:
    """Every statistic in the prefs is described, sorted by ID."""
    info = async_stats_info(hass, ENERGY_PREFS)
    assert list(info) == sorted(info)
    assert "sensor.main_power" in info
    assert "sensor.grid_export" in info
    assert info["sensor.main_energy"]["device_name"] == "Main meter"


@pytest.mark.usefixtures("sensors")
async def test_stat_units(hass: HomeAssistant) -> None:
    """Units of devices; missing ones are left out, external ones are None."""
    prefs = deepcopy(ENERGY_PREFS)
    prefs["device_consumption"] += [
        {"stat_consumption": "sensor.gone"},
        {"stat_consumption": "portal:device"},
        {"stat_consumption": "sensor.water_meter"},
    ]
    er.async_get(hass).async_get_or_create(
        "sensor",
        "test",
        "registry_only",
        suggested_object_id="registry_only",
        unit_of_measurement="MWh",
    )
    prefs["device_consumption"].append({"stat_consumption": "sensor.registry_only"})

    units = async_stat_units(hass, prefs)
    assert units["sensor.main_energy"] == "kWh"
    assert units["sensor.water_meter"] == "m³"
    assert units["portal:device"] is None
    assert units["sensor.registry_only"] == "MWh"
    assert "sensor.gone" not in units
    assert "kWh" in ENERGY_UNITS
    assert "W" not in ENERGY_UNITS
    assert {"L", "m³", "gal"} <= WATER_UNITS
    assert "kWh" not in WATER_UNITS


@pytest.mark.usefixtures("sensors")
async def test_stat_units_cover_water_devices(hass: HomeAssistant) -> None:
    prefs = deepcopy(ENERGY_PREFS)
    prefs["device_consumption_water"] = [{"stat_consumption": "sensor.water_meter"}]
    assert async_stat_units(hass, prefs)["sensor.water_meter"] == "m³"


@pytest.mark.usefixtures("sensors")
async def test_candidates(hass: HomeAssistant) -> None:
    """Unused energy meters, sorted by area and name, with a power suggestion."""
    candidates = async_candidates(hass, ENERGY_PREFS)
    assert [c["stat"] for c in candidates] == [
        "sensor.attic_energy",
        "sensor.printer_energy",
    ]
    attic, printer = candidates
    assert attic["area_name"] is None
    assert attic["power"] is None
    assert printer["area_name"] == "Office"
    assert printer["power"] == "sensor.printer_power"


def _helper(
    hass: HomeAssistant, domain: str, entity_id: str, options: dict[str, Any]
) -> None:
    """Add a helper config entry with its sensor entity."""
    entry = MockConfigEntry(domain=domain, options=options)
    entry.add_to_hass(hass)
    er.async_get(hass).async_get_or_create(
        "sensor",
        domain,
        entry.entry_id,
        suggested_object_id=entity_id.removeprefix("sensor."),
        config_entry=entry,
    )


@pytest.mark.usefixtures("sensors")
async def test_candidate_contained_in(hass: HomeAssistant) -> None:
    """A free meter that a meter of the settings holds names that meter.

    From all levels; of several, the innermost. A source's meter counts too.
    """
    _helper(
        hass,
        "group",
        "sensor.circuit_sum",
        {
            "group_type": "sensor",
            "type": "sum",
            "entities": ["sensor.attic_energy", "sensor.kitchen_energy"],
        },
    )
    hass.states.async_set(
        "sensor.circuit_sum",
        "2",
        {
            "device_class": "energy",
            "state_class": "total",
            "unit_of_measurement": "kWh",
        },
    )
    _helper(
        hass,
        "template",
        "sensor.f11",
        {
            "template_type": "sensor",
            "state": "{{ states('sensor.circuit_sum') | float"
            " - states('sensor.printer_energy') | float }}",
        },
    )
    prefs = deepcopy(ENERGY_PREFS)
    _helper(
        hass,
        "template",
        "sensor.f12",
        {"template_type": "sensor", "state": "{{ states('sensor.printer_energy') }}"},
    )
    prefs["device_consumption"] += [
        {"stat_consumption": "sensor.f11"},
        {"stat_consumption": "sensor.f12"},
    ]
    candidates = {c["stat"]: c for c in async_candidates(hass, prefs)}
    # The sum is free: the template of the settings holds the attic through it.
    assert candidates["sensor.attic_energy"]["contained_in"] == "sensor.f11"
    assert candidates["sensor.circuit_sum"]["contained_in"] == "sensor.f11"
    # Subtracted, it is still part of the meter; of two that hold it, the first.
    assert candidates["sensor.printer_energy"]["contained_in"] == "sensor.f11"

    # The sum as a source's meter is the innermost meter holding the attic.
    prefs["energy_sources"][1]["stat_energy_from"] = "sensor.circuit_sum"
    candidates = {c["stat"]: c for c in async_candidates(hass, prefs)}
    assert candidates["sensor.attic_energy"]["contained_in"] == "sensor.circuit_sum"
    assert candidates["sensor.printer_energy"]["contained_in"] == "sensor.f11"

    del prefs["device_consumption"][-2:]
    candidates = {c["stat"]: c for c in async_candidates(hass, prefs, cache={})}
    assert candidates["sensor.attic_energy"]["contained_in"] == "sensor.circuit_sum"
    assert candidates["sensor.printer_energy"]["contained_in"] is None


@pytest.mark.usefixtures("sensors")
async def test_candidates_exclude_sources_and_devices(hass: HomeAssistant) -> None:
    """With empty prefs, source and device meters become candidates too."""
    stats = {
        c["stat"]
        for c in async_candidates(
            hass, {"energy_sources": [], "device_consumption": []}
        )
    }
    assert "sensor.grid_import" in stats
    assert "sensor.main_energy" in stats
    assert "sensor.energy_today" not in stats
    assert "sensor.water_meter" not in stats
    assert "sensor.main_power" not in stats


@pytest.mark.usefixtures("sensors")
async def test_water_candidates(hass: HomeAssistant) -> None:
    """Unused water meters, with a flow sensor of the same device."""
    config_entry = MockConfigEntry(domain="test")
    config_entry.add_to_hass(hass)
    tap = dr.async_get(hass).async_get_or_create(
        config_entry_id=config_entry.entry_id,
        identifiers={("test", "tap")},
        name="Garden tap",
    )
    _meter(hass, "sensor.tap_water", device_class="water", unit="L", device_id=tap.id)
    _meter(
        hass,
        "sensor.tap_flow",
        device_class="volume_flow_rate",
        unit="L/min",
        state_class="measurement",
        device_id=tap.id,
    )
    candidates = async_candidates(hass, ENERGY_PREFS, DeviceKind.WATER)
    assert [(c["stat"], c["power"]) for c in candidates] == [
        ("sensor.tap_water", "sensor.tap_flow"),
        ("sensor.water_meter", None),
    ]
    prefs = deepcopy(ENERGY_PREFS)
    prefs["device_consumption_water"] = [{"stat_consumption": "sensor.water_meter"}]
    assert [c["stat"] for c in async_candidates(hass, prefs, DeviceKind.WATER)] == [
        "sensor.tap_water"
    ]
    # Water meters are no energy candidates.
    stats = {c["stat"] for c in async_candidates(hass, ENERGY_PREFS)}
    assert "sensor.tap_water" not in stats


@pytest.mark.usefixtures("sensors")
async def test_power_candidates(hass: HomeAssistant) -> None:
    """Power sensors without meter, not used and not integrated yet."""
    candidates = async_power_candidates(hass, ENERGY_PREFS)
    assert [c["stat"] for c in candidates] == ["sensor.ups_power"]
    assert candidates[0]["name"] == "UPS power"
    assert candidates[0]["device_name"] == "UPS"
    assert async_integral_sources(hass) == {"sensor.poe_power"}

    # A power sensor that belongs to no device is offered too.
    hass.states.async_set(
        "sensor.loose_power",
        "5",
        {"device_class": "power", "unit_of_measurement": "kW"},
    )
    stats = [c["stat"] for c in async_power_candidates(hass, ENERGY_PREFS)]
    assert stats == ["sensor.loose_power", "sensor.ups_power"]


@pytest.mark.usefixtures("sensors")
async def test_flow_candidates(hass: HomeAssistant) -> None:
    """Flow sensors without water meter, in a unit that can become one."""
    candidates = async_power_candidates(hass, ENERGY_PREFS, DeviceKind.WATER)
    assert [c["stat"] for c in candidates] == ["sensor.tap_flow"]
    # A device with a water meter needs no new one.
    config_entry = MockConfigEntry(domain="test")
    config_entry.add_to_hass(hass)
    tap = dr.async_get(hass).async_get_or_create(
        config_entry_id=config_entry.entry_id, identifiers={("test", "garden")}
    )
    _meter(
        hass, "sensor.garden_water", device_class="water", unit="L", device_id=tap.id
    )
    _meter(
        hass,
        "sensor.garden_flow",
        device_class="volume_flow_rate",
        unit="m³/h",
        state_class="measurement",
        device_id=tap.id,
    )
    stats = [
        c["stat"] for c in async_power_candidates(hass, ENERGY_PREFS, DeviceKind.WATER)
    ]
    assert stats == ["sensor.tap_flow"]
    # Power sensors are no flow candidates and the other way round.
    assert "sensor.tap_flow" not in {
        c["stat"] for c in async_power_candidates(hass, ENERGY_PREFS)
    }


@pytest.mark.usefixtures("sensors")
async def test_power_candidate_used_as_rate(hass: HomeAssistant) -> None:
    """A power sensor already used as stat_rate is not offered."""
    prefs = deepcopy(ENERGY_PREFS)
    prefs["device_consumption"].append(
        {"stat_consumption": "sensor.x", "stat_rate": "sensor.ups_power"}
    )
    assert async_power_candidates(hass, prefs) == []


EXTERNAL = [
    {
        "statistic_id": "portal:import",
        "name": "Portal import",
        "statistics_unit_of_measurement": "kWh",
    },
    {
        "statistic_id": "portal:gas",
        "name": "Portal gas",
        "statistics_unit_of_measurement": "m³",
    },
    {
        "statistic_id": "sensor.main_energy",
        "name": None,
        "statistics_unit_of_measurement": "kWh",
    },
    {
        "statistic_id": "portal:used",
        "name": None,
        "statistics_unit_of_measurement": "Wh",
    },
]


async def test_external_statistics(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    """External energy statistics come from the recorder, if it is loaded."""
    assert await async_external_statistics(hass) == {}

    async def fake_list(hass: HomeAssistant, **kwargs: Any) -> list[dict[str, Any]]:
        assert kwargs == {"statistic_type": "sum"}
        return EXTERNAL

    monkeypatch.setattr(candidates_module, "async_list_statistic_ids", fake_list)
    hass.config.components.add("recorder")
    external = await async_external_statistics(hass)
    assert list(external) == ["portal:import", "portal:gas", "portal:used"]

    prefs = deepcopy(ENERGY_PREFS)
    prefs["device_consumption"].append({"stat_consumption": "portal:used"})
    candidates = async_external_candidates(hass, prefs, external)
    assert [c["stat"] for c in candidates] == ["portal:import"]
    assert candidates[0]["name"] == "Portal import"
    assert candidates[0]["unit"] == "kWh"
    assert candidates[0]["external"] is True
    assert candidates[0]["entity_id"] is None
    assert candidates[0]["contained_in"] is None

    # A volume statistic is offered for water (it may also be gas).
    water = async_external_candidates(hass, prefs, external, DeviceKind.WATER)
    assert [(c["stat"], c["device_class"]) for c in water] == [("portal:gas", "water")]

    info = async_stats_info(hass, prefs, external)
    assert info["portal:used"]["unit"] == "Wh"
    assert info["portal:used"]["device_class"] == "energy"


async def test_external_statistics_by_id_ask_for_no_type(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Looked up by ID, the type is not asked for: the recorder refuses both.

    It raises when the IDs are not all in its cache; the sum is checked from
    the answer instead.
    """
    calls: list[dict[str, Any]] = []

    async def fake_list(hass: HomeAssistant, **kwargs: Any) -> list[dict[str, Any]]:
        calls.append(kwargs)
        if "statistic_ids" in kwargs and "statistic_type" in kwargs:
            raise ValueError(
                "Providing statistic_type and statistic_source is mutually"
                " exclusive of statistic_ids"
            )
        return [
            {**meta, "has_sum": meta["statistic_id"] != "portal:gas"}
            for meta in EXTERNAL
        ]

    monkeypatch.setattr(candidates_module, "async_list_statistic_ids", fake_list)
    hass.config.components.add("recorder")
    external = await async_external_statistics(
        hass, ["portal:import", "portal:gas", "portal:used"]
    )
    assert calls == [{"statistic_ids": {"portal:import", "portal:gas", "portal:used"}}]
    # A statistic without a sum (only a mean) is no meter.
    assert list(external) == ["portal:import", "portal:used"]


async def test_mark_created(hass: HomeAssistant) -> None:
    """Entities of helpers created by the panel are flagged."""
    helper = MockConfigEntry(domain="integration", entry_id="helper")
    helper.add_to_hass(hass)
    er.async_get(hass).async_get_or_create(
        "sensor",
        "integration",
        "ups_energy",
        suggested_object_id="ups_energy",
        config_entry=helper,
    )
    infos = [
        async_stat_info(hass, "sensor.ups_energy"),
        async_stat_info(hass, "portal:x"),
        async_stat_info(hass, "sensor.unknown"),
    ]
    async_mark_created(hass, infos, ["helper"])
    assert [i["created_helper"] for i in infos] == [True, False, False]
    async_mark_created(hass, infos, [])
    assert infos[0]["created_helper"] is False


async def test_names_follow_home_assistant_naming(hass: HomeAssistant) -> None:
    """Device name plus entity name, a user-set name wins, state not needed."""
    config_entry = MockConfigEntry(domain="test")
    config_entry.add_to_hass(hass)
    device = dr.async_get(hass).async_get_or_create(
        config_entry_id=config_entry.entry_id,
        identifiers={("test", "plug")},
        name="IKEA plug",
    )
    dr.async_get(hass).async_update_device(device.id, name_by_user="Plug Server")
    registry = er.async_get(hass)
    for unique_id, original_name in (("sum", "Total"), ("main", None)):
        registry.async_get_or_create(
            "sensor",
            "test",
            unique_id,
            suggested_object_id=f"plug_{unique_id}",
            device_id=device.id,
            has_entity_name=True,
            original_name=original_name,
        )
    renamed = registry.async_get_or_create(
        "sensor",
        "test",
        "renamed",
        suggested_object_id="plug_renamed",
        device_id=device.id,
        has_entity_name=True,
        original_name="Total",
    )
    registry.async_update_entity(renamed.entity_id, name="My meter")
    # A stale friendly name in the state does not matter.
    hass.states.async_set("sensor.plug_sum", "1", {"friendly_name": "Total"})

    assert async_stat_info(hass, "sensor.plug_sum")["name"] == "Plug Server Total"
    assert async_stat_info(hass, "sensor.plug_main")["name"] == "Plug Server"
    assert async_stat_info(hass, "sensor.plug_renamed")["name"] == "My meter"


@pytest.mark.usefixtures("sensors")
async def test_energy_name_like_home_assistant(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    """From 2026.11, devices are named after their device, as in HA.

    Home Assistant's energy dashboard names a device without its own name with
    the name parts parent device and device: the device always (unless the
    entity has its own area and name), the parent device (`parent_device_id`)
    only for a child device without an area. `via_device` (a Zigbee stick, a
    hub the device talks through) never counts.
    """
    devices = dr.async_get(hass)
    printer = async_stat_info(hass, "sensor.printer_energy")
    device = devices.async_get(printer["device_id"])
    assert device is not None
    entry = MockConfigEntry(domain="test")
    entry.add_to_hass(hass)
    stick = devices.async_get_or_create(
        config_entry_id=entry.entry_id,
        identifiers={("test", "stick")},
        name="Home Assistant Connect ZBT-2",
    )
    devices.async_update_device(device.id, via_device_id=stick.id)
    monkeypatch.setattr(candidates_module, "names_by_device", lambda: False)
    assert async_stat_info(hass, "sensor.printer_energy")["energy_name"] == (
        "Printer energy"
    )
    monkeypatch.setattr(candidates_module, "names_by_device", lambda: True)
    assert async_stat_info(hass, "sensor.printer_energy")["energy_name"] == "Printer"
    # Without a device, and for external statistics, the statistic's name stays.
    assert (
        async_stat_info(hass, "sensor.kitchen_energy")["energy_name"]
        == (async_stat_info(hass, "sensor.kitchen_energy")["name"])
    )
    assert async_stat_info(hass, "portal:energy_import")["energy_name"] is None


async def test_energy_name_with_the_entity_for_devices_with_several_meters(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    """From 2026.11.2 there is also a name with the entity part, as in HA."""
    monkeypatch.setattr(candidates_module, "names_by_device", lambda: True)
    entry = MockConfigEntry(domain="test")
    entry.add_to_hass(hass)
    meter = dr.async_get(hass).async_get_or_create(
        config_entry_id=entry.entry_id, identifiers={("test", "proem")}, name="Pro EM"
    )
    registry = er.async_get(hass)
    for channel in (1, 2):
        registry.async_get_or_create(
            "sensor",
            "test",
            f"ch{channel}",
            suggested_object_id=f"pro_em_channel_{channel}_energy",
            device_id=meter.id,
            has_entity_name=True,
            original_name=f"Channel {channel} energy",
        )
    monkeypatch.setattr(candidates_module, "names_with_entity", lambda: True)
    info = async_stat_info(hass, "sensor.pro_em_channel_1_energy")
    assert info["energy_name"] == "Pro EM"
    assert info["energy_entity_name"] == "Pro EM Channel 1 energy"
    # Before 2026.11.2 Home Assistant has no such name.
    monkeypatch.setattr(candidates_module, "names_with_entity", lambda: False)
    assert (
        async_stat_info(hass, "sensor.pro_em_channel_1_energy")["energy_entity_name"]
        is None
    )
    # External statistics and entities without a device have none.
    monkeypatch.setattr(candidates_module, "names_with_entity", lambda: True)
    assert async_stat_info(hass, "portal:energy_import")["energy_entity_name"] is None


def test_names_with_entity_follows_the_version(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    for version, expected in (
        ((2026, 10, "4"), False),
        ((2026, 11, "1"), False),
        ((2026, 11, "2"), True),
        ((2026, 11, "3b0"), True),
        ((2026, 12, "0"), True),
    ):
        monkeypatch.setattr(candidates_module, "MAJOR_VERSION", version[0])
        monkeypatch.setattr(candidates_module, "MINOR_VERSION", version[1])
        monkeypatch.setattr(candidates_module, "PATCH_VERSION", version[2])
        assert candidates_module.names_with_entity() is expected, version


async def test_energy_name_of_a_child_device(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A child device without an area gets its parent device in front, as in HA."""
    monkeypatch.setattr(candidates_module, "names_by_device", lambda: True)
    entry = MockConfigEntry(domain="test")
    entry.add_to_hass(hass)
    devices = dr.async_get(hass)
    strip = devices.async_get_or_create(
        config_entry_id=entry.entry_id, identifiers={("test", "strip")}, name="Strip"
    )
    outlet = devices.async_get_or_create_child(
        config_entry_id=entry.entry_id,
        identifiers={("test", "outlet_1")},
        parent_device_id=strip.id,
        name="Outlet 1",
    )
    _meter(hass, "sensor.outlet_1_energy", device_id=outlet.id)
    assert async_stat_info(hass, "sensor.outlet_1_energy")["energy_name"] == (
        "Strip Outlet 1"
    )
    # With its own area the child device stands for itself.
    areas = ar.async_get(hass)
    office = areas.async_create("Office")
    devices.async_update_child_device(outlet.id, area_id=office.id)
    assert async_stat_info(hass, "sensor.outlet_1_energy")["energy_name"] == "Outlet 1"


async def test_energy_name_of_an_entity_with_its_own_area(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    """An entity with its own area and name keeps its name, as in HA."""
    monkeypatch.setattr(candidates_module, "names_by_device", lambda: True)
    entry = MockConfigEntry(domain="test")
    entry.add_to_hass(hass)
    plug = dr.async_get(hass).async_get_or_create(
        config_entry_id=entry.entry_id, identifiers={("test", "plug")}, name="Plug"
    )
    _meter(hass, "sensor.plug_energy", device_id=plug.id)
    registry = er.async_get(hass)
    office = ar.async_get(hass).async_create("Office")
    registry.async_update_entity(
        "sensor.plug_energy", area_id=office.id, name="Desk lamp"
    )
    info = async_stat_info(hass, "sensor.plug_energy")
    assert info["energy_name"] == info["name"]
    assert "Desk lamp" in info["energy_name"]


def test_names_by_device_from_2026_11(monkeypatch: pytest.MonkeyPatch) -> None:
    """The naming follows the running Home Assistant release."""
    monkeypatch.setattr(candidates_module, "MAJOR_VERSION", 2026)
    monkeypatch.setattr(candidates_module, "MINOR_VERSION", 10)
    assert candidates_module.names_by_device() is False
    monkeypatch.setattr(candidates_module, "MINOR_VERSION", 11)
    assert candidates_module.names_by_device() is True
    monkeypatch.setattr(candidates_module, "MAJOR_VERSION", 2027)
    monkeypatch.setattr(candidates_module, "MINOR_VERSION", 1)
    assert candidates_module.names_by_device() is True


async def test_child_pairs_from_registry(hass: HomeAssistant) -> None:
    """A child device below a device with one energy meter gives a pair."""
    entry = MockConfigEntry(domain="test")
    entry.add_to_hass(hass)
    devices = dr.async_get(hass)
    strip = devices.async_get_or_create(
        config_entry_id=entry.entry_id, identifiers={("test", "strip")}, name="Strip"
    )
    outlet = devices.async_get_or_create_child(
        config_entry_id=entry.entry_id,
        identifiers={("test", "outlet_1")},
        parent_device_id=strip.id,
        name="Outlet 1",
    )
    _meter(hass, "sensor.strip_energy", device_id=strip.id)
    _meter(hass, "sensor.outlet_1_energy", device_id=outlet.id)
    prefs = {
        "energy_sources": [],
        "device_consumption": [
            {"stat_consumption": "sensor.strip_energy"},
            {"stat_consumption": "sensor.outlet_1_energy"},
            {"stat_consumption": "external:not_an_entity"},
        ],
        "device_consumption_water": [],
    }
    assert async_child_pairs(hass, prefs) == [
        {
            "kind": "electricity",
            "stat": "sensor.outlet_1_energy",
            "parent": "sensor.strip_energy",
        }
    ]


async def test_child_pairs_via_device_ignored(hass: HomeAssistant) -> None:
    """Devices linked only by via_device (connectivity) give no pair."""
    entry = MockConfigEntry(domain="test")
    entry.add_to_hass(hass)
    devices = dr.async_get(hass)
    stick = devices.async_get_or_create(
        config_entry_id=entry.entry_id, identifiers={("test", "stick")}, name="Stick"
    )
    plug = devices.async_get_or_create(
        config_entry_id=entry.entry_id,
        identifiers={("test", "plug")},
        name="Plug",
        via_device_id=stick.id,
    )
    assert plug.via_device_id == stick.id
    _meter(hass, "sensor.stick_energy", device_id=stick.id)
    _meter(hass, "sensor.plug_energy", device_id=plug.id)
    prefs = {
        "energy_sources": [],
        "device_consumption": [
            {"stat_consumption": "sensor.stick_energy"},
            {"stat_consumption": "sensor.plug_energy"},
        ],
    }
    assert async_child_pairs(hass, prefs) == []


async def test_child_pairs_with_free_meters(hass: HomeAssistant) -> None:
    """A free meter of a child device gets a pair, so a draft can use it."""
    entry = MockConfigEntry(domain="test")
    entry.add_to_hass(hass)
    devices = dr.async_get(hass)
    strip = devices.async_get_or_create(
        config_entry_id=entry.entry_id, identifiers={("test", "strip")}, name="Strip"
    )
    outlet = devices.async_get_or_create_child(
        config_entry_id=entry.entry_id,
        identifiers={("test", "outlet_1")},
        parent_device_id=strip.id,
        name="Outlet 1",
    )
    _meter(hass, "sensor.strip_energy", device_id=strip.id)
    _meter(hass, "sensor.outlet_1_energy", device_id=outlet.id)
    prefs = {
        "energy_sources": [],
        "device_consumption": [{"stat_consumption": "sensor.strip_energy"}],
        "device_consumption_water": [],
    }
    free = {DeviceKind.ELECTRICITY: ["sensor.outlet_1_energy"]}
    assert async_child_pairs(hass, prefs, free) == [
        {
            "kind": "electricity",
            "stat": "sensor.outlet_1_energy",
            "parent": "sensor.strip_energy",
        }
    ]
