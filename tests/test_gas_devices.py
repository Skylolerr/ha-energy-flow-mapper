"""Gas devices (Home Assistant 2026.12 and newer).

Home Assistant 2026.12 added `device_consumption_gas`. On older releases the
integration refuses every gas device change, so nothing can be written that
Home Assistant would silently drop. Tests that save gas devices need a
release that keeps them and are skipped on older ones; the refusals are
tested with the gate switched off.
"""

from __future__ import annotations

from typing import Any

import pytest
from homeassistant.components.energy import data as energy_data
from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er

from custom_components.energy_flow_mapper import energy_access
from custom_components.energy_flow_mapper import websocket as websocket_module
from custom_components.energy_flow_mapper.const import DOMAIN

from .common import HA_GAS_DEVICES, MockConfigEntry, WebSocketGenerator
from .conftest import _meter
from .test_websocket import current_hash, energy_values, send  # noqa: F401

pytestmark = pytest.mark.usefixtures("sensors")

needs_gas_devices = pytest.mark.skipif(
    not HA_GAS_DEVICES, reason="Home Assistant before 2026.12 has no gas devices"
)


@pytest.fixture
def no_gas_devices(monkeypatch: pytest.MonkeyPatch) -> None:
    """Behave like a Home Assistant release before 2026.12."""
    monkeypatch.setattr(energy_access, "gas_devices_supported", lambda: False)


@pytest.fixture
def gas_devices(monkeypatch: pytest.MonkeyPatch) -> None:
    """Switch the gate on, for commands that write nothing to the settings."""
    monkeypatch.setattr(energy_access, "gas_devices_supported", lambda: True)


def _gas_flow(hass: HomeAssistant, entity_id: str, unit: str) -> None:
    _meter(
        hass,
        entity_id,
        device_class="volume_flow_rate",
        unit=unit,
        state_class="measurement",
    )


def test_gas_devices_supported(monkeypatch: pytest.MonkeyPatch) -> None:
    """Gas devices exist from the release whose preferences have the list."""

    class Old(dict):  # type: ignore[type-arg]
        __annotations__ = {"energy_sources": list}

    class New(dict):  # type: ignore[type-arg]
        __annotations__ = {"device_consumption_gas": list}

    monkeypatch.setattr(energy_data, "EnergyPreferences", Old)
    assert energy_access.gas_devices_supported() is False
    monkeypatch.setattr(energy_data, "EnergyPreferences", New)
    assert energy_access.gas_devices_supported() is True


@pytest.mark.usefixtures("loaded_entry", "gas_devices")
async def test_get_offers_gas_flow_sensors(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """Flow sensors in a gas unit can become gas meters; gallons cannot."""
    _gas_flow(hass, "sensor.stove_flow", "m³/h")
    _gas_flow(hass, "sensor.pool_flow", "gal/min")
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    result = response["result"]
    assert result["gas_devices_supported"] is True
    gas_flows = [c["stat"] for c in result["gas_flow_candidates"]]
    assert "sensor.stove_flow" in gas_flows
    assert "sensor.pool_flow" not in gas_flows
    assert "sensor.pool_flow" in [c["stat"] for c in result["flow_candidates"]]


@pytest.mark.usefixtures("loaded_entry", "no_gas_devices")
async def test_get_without_gas_devices(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    _gas_flow(hass, "sensor.stove_flow", "m³/h")
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    result = response["result"]
    assert result["gas_devices_supported"] is False
    assert result["gas_flow_candidates"] == []


@pytest.mark.usefixtures("gas_devices")
async def test_create_gas_meter(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """A gas flow becomes an integral helper in its volume, shown as gas."""
    _gas_flow(hass, "sensor.stove_flow", "m³/h")
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/create_integral",
        power_entity_id="sensor.stove_flow",
        name="Stove gas",
        kind="gas",
    )
    assert response["success"], response
    result = response["result"]
    assert result["kind"] == "gas"
    entries = hass.config_entries.async_entries("integration")
    helper = next(e for e in entries if e.options.get("source") == "sensor.stove_flow")
    assert helper.options["unit_time"] == "h"
    assert "unit_prefix" not in helper.options
    entity = er.async_get(hass).async_get(result["entity_id"])
    assert entity is not None
    assert entity.device_class == "gas"
    assert loaded_entry.runtime_data.helpers.entries() == [helper.entry_id]
    # Without `kind`, a flow sensor still becomes a water meter.
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/create_integral",
        power_entity_id="sensor.tap_flow",
        name="Tap",
    )
    assert response["result"]["kind"] == "water"


@pytest.mark.usefixtures("loaded_entry", "gas_devices")
async def test_gas_meter_needs_a_gas_flow(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    _gas_flow(hass, "sensor.pool_flow", "gal/min")
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/create_integral",
        power_entity_id="sensor.pool_flow",
        name="Pool",
        kind="gas",
    )
    assert response["error"]["translation_key"] == "not_a_power_candidate"


async def _refused(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator, **msg: Any
) -> None:
    response = await send(hass_ws_client, hass, **msg)
    assert not response["success"], response
    assert response["error"]["translation_key"] == "gas_devices_not_supported"


@pytest.mark.usefixtures("loaded_entry", "no_gas_devices")
async def test_gas_devices_refused_without_support(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """Before 2026.12 nothing gas-device related is accepted or written."""
    _gas_flow(hass, "sensor.stove_flow", "m³/h")
    base_hash = await current_hash(hass_ws_client, hass)
    change = {"type": "add", "stat": "sensor.gas_meter", "kind": "gas"}
    for command in ("validate", "save"):
        await _refused(
            hass,
            hass_ws_client,
            type=f"{DOMAIN}/{command}",
            base_hash=base_hash,
            changes=[change],
        )
    await _refused(
        hass,
        hass_ws_client,
        type=f"{DOMAIN}/create_integral",
        power_entity_id="sensor.stove_flow",
        name="Stove",
        kind="gas",
    )
    await _refused(
        hass,
        hass_ws_client,
        type=f"{DOMAIN}/create_sum_meter",
        kind="gas",
        name="Gas sum",
        entity_ids=["sensor.gas_meter"],
    )
    await _refused(hass, hass_ws_client, type=f"{DOMAIN}/card", kind="gas")
    # Imported data with gas devices is refused too.
    document = {
        "format": "energy_flow_mapper",
        "version": 2,
        "data": {
            "energy_sources": [],
            "device_consumption": [],
            "device_consumption_water": [],
            "device_consumption_gas": [{"stat_consumption": "sensor.gas_meter"}],
        },
    }
    await _refused(
        hass,
        hass_ws_client,
        type=f"{DOMAIN}/import",
        document=document,
        base_hash=base_hash,
    )
    assert await current_hash(hass_ws_client, hass) == base_hash


@needs_gas_devices
@pytest.mark.usefixtures("loaded_entry")
async def test_save_gas_devices(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """Gas devices are saved in their own list; the others stay as they are."""
    _meter(hass, "sensor.stove_gas", device_class="gas", unit="m³")
    _meter(hass, "sensor.boiler_gas", device_class="gas", unit="m³")
    base_hash = await current_hash(hass_ws_client, hass)
    changes = [
        {"type": "add", "stat": "sensor.boiler_gas", "kind": "gas"},
        {
            "type": "add",
            "stat": "sensor.stove_gas",
            "parent": "sensor.boiler_gas",
            "kind": "gas",
        },
        {
            "type": "rename",
            "stat": "sensor.boiler_gas",
            "name": "Boiler",
            "kind": "gas",
        },
    ]
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/validate",
        base_hash=base_hash,
        changes=changes,
    )
    result = response["result"]
    assert result["valid"], result
    assert {(e["type"], e.get("kind")) for e in result["diff"]} == {("added", "gas")}
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=changes,
    )
    assert response["success"], response
    prefs = await energy_access.async_get_prefs(hass)
    assert prefs["device_consumption_gas"] == [
        {"stat_consumption": "sensor.boiler_gas", "name": "Boiler"},
        {
            "stat_consumption": "sensor.stove_gas",
            "included_in_stat": "sensor.boiler_gas",
        },
    ]
    assert len(prefs["device_consumption"]) == 5
    # The backup holds the gas list as it was before.
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/backups")
    assert response["result"]["backups"]


@needs_gas_devices
@pytest.mark.usefixtures("loaded_entry")
async def test_gas_unit_warning(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """A water meter in gallons is no gas meter; a kWh gas meter is fine."""
    _meter(hass, "sensor.pool_water", device_class="water", unit="gal")
    _meter(hass, "sensor.heater_gas", device_class="energy", unit="kWh")
    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/validate",
        base_hash=base_hash,
        changes=[
            {"type": "add", "stat": "sensor.pool_water", "kind": "gas"},
            {"type": "add", "stat": "sensor.heater_gas", "kind": "gas"},
        ],
    )
    result = response["result"]
    assert result["valid"], result
    assert [(i["code"], i["stat"], i["kind"]) for i in result["issues"]] == [
        ("not_gas_unit", "sensor.pool_water", "gas")
    ]


@needs_gas_devices
@pytest.mark.usefixtures("loaded_entry")
async def test_gas_card_and_energy(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """The card shows gas devices; values come in the gas unit."""
    _meter(hass, "sensor.boiler_gas", device_class="gas", unit="m³")
    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=[{"type": "add", "stat": "sensor.boiler_gas", "kind": "gas"}],
    )
    assert response["success"], response
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/card", kind="gas")
    assert response["success"], response
    card = response["result"]
    assert card["kind"] == "gas"
    assert [d["stat"] for d in card["devices"]] == ["sensor.boiler_gas"]
    assert card["gas_unit"] in ("m³", "ft³")


@pytest.mark.skipif(HA_GAS_DEVICES, reason="the settings have the gas list here")
@pytest.mark.usefixtures("loaded_entry")
async def test_file_from_2026_12_imports_on_older_releases(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """An export of 2026.12 holds an empty gas list; older releases skip it."""
    base_hash = await current_hash(hass_ws_client, hass)
    document = {
        "format": "energy_flow_mapper",
        "version": 2,
        "data": {
            "device_consumption": [{"stat_consumption": "sensor.main_energy"}],
            "device_consumption_gas": [],
            "groups": {"electricity": [], "water": [], "gas": []},
        },
    }
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/import",
        document=document,
        base_hash=base_hash,
    )
    assert response["success"], response
    prefs = await energy_access.async_get_prefs(hass)
    assert prefs["device_consumption"] == [{"stat_consumption": "sensor.main_energy"}]
    assert "device_consumption_gas" not in prefs


@pytest.fixture(name="gas_energy")
def _gas_energy(energy_values: dict[str, Any]) -> dict[str, Any]:  # noqa: F811
    """Return the faked period values of `test_websocket`."""
    return energy_values


@needs_gas_devices
@pytest.mark.usefixtures("loaded_entry")
async def test_mixed_gas_units_give_no_untracked_value(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    gas_energy: dict[str, Any],
) -> None:
    """m³ minus kWh means nothing: no untracked value, no warning there."""
    _meter(hass, "sensor.house_gas", device_class="gas", unit="m³")
    _meter(hass, "sensor.boiler_gas", device_class="energy", unit="kWh")
    _meter(hass, "sensor.stove_gas", device_class="gas", unit="m³")
    _meter(hass, "sensor.oven_gas", device_class="gas", unit="m³")
    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=[
            {"type": "add", "stat": "sensor.house_gas", "kind": "gas"},
            {
                "type": "add",
                "stat": "sensor.boiler_gas",
                "parent": "sensor.house_gas",
                "kind": "gas",
            },
            {"type": "add", "stat": "sensor.stove_gas", "kind": "gas"},
            {
                "type": "add",
                "stat": "sensor.oven_gas",
                "parent": "sensor.stove_gas",
                "kind": "gas",
            },
        ],
    )
    assert response["success"], response
    gas_energy.update(
        {
            "sensor.house_gas": 5.0,
            "sensor.boiler_gas": 45.0,
            "sensor.stove_gas": 2.0,
            "sensor.oven_gas": 3.0,
        }
    )
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/energy", period="week")
    result = response["result"]
    assert result["untracked"]["sensor.house_gas"] is None
    # The same unit still gives an untracked value and its warning.
    assert result["untracked"]["sensor.stove_gas"] == -1.0
    assert [(i["code"], i["stat"]) for i in result["issues"] if i["kind"] == "gas"] == [
        ("children_exceed_parent", "sensor.stove_gas")
    ]


async def test_gas_by_energy_reads_the_statistic_unit(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Energy (kWh) or volume (m³), read like the panel: state, registry, recorder.

    An external statistic (a utility portal) has its unit in the recorder's
    metadata; one without a known unit is left out.
    """
    hass.states.async_set("sensor.heater", "1", {"unit_of_measurement": "kWh"})
    hass.states.async_set("sensor.stove", "1", {"unit_of_measurement": "m³"})
    hass.states.async_set("sensor.no_unit", "1", {})
    _meter(hass, "sensor.restarting", device_class="energy", unit="kWh")
    hass.states.async_remove("sensor.restarting")

    async def external(_hass: HomeAssistant, ids: Any = None) -> dict[str, Any]:
        return {"portal:boiler": {"statistics_unit_of_measurement": "kWh"}}

    monkeypatch.setattr(websocket_module, "async_external_statistics", external)
    devices = [
        {"stat_consumption": stat}
        for stat in (
            "sensor.heater",
            "sensor.stove",
            "sensor.no_unit",
            "sensor.restarting",
            "portal:boiler",
            "portal:unknown",
        )
    ]
    assert await websocket_module._async_gas_by_energy(hass, devices) == {
        "sensor.heater": True,
        "sensor.stove": False,
        "sensor.restarting": True,
        "portal:boiler": True,
    }


@needs_gas_devices
@pytest.mark.usefixtures("loaded_entry")
async def test_card_sends_the_unit_of_each_meter(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """The card reads m³ or kWh from the answer: a portal statistic has no state."""
    _meter(hass, "sensor.boiler_gas", device_class="gas", unit="m³")
    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=[
            {"type": "add", "stat": "sensor.boiler_gas", "kind": "gas"},
            {"type": "assign_source", "role": "gas", "stat": "sensor.gas_meter"},
        ],
    )
    assert response["success"], response
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/card", kind="gas")
    card = response["result"]
    assert [(d["stat"], d["unit"]) for d in card["devices"]] == [
        ("sensor.boiler_gas", "m³")
    ]
    assert [(s["stat"], s["unit"]) for s in card["sources"]] == [
        ("sensor.gas_meter", "m³")
    ]


GAS_TREE = [
    {"type": "add", "stat": "sensor.house_gas", "kind": "gas"},
    {
        "type": "add",
        "stat": "sensor.boiler_gas",
        "kind": "gas",
        "parent": "sensor.house_gas",
    },
    {
        "type": "create_group",
        "kind": "gas",
        "id": "g1",
        "name": "Kitchen",
        "parent": "sensor.house_gas",
        "members": ["sensor.boiler_gas"],
        "groups": [],
    },
]


async def _gas_tree(hass: HomeAssistant, hass_ws_client: WebSocketGenerator) -> None:
    _meter(hass, "sensor.house_gas", device_class="gas", unit="m³")
    _meter(hass, "sensor.boiler_gas", device_class="gas", unit="m³")
    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=GAS_TREE,
    )
    assert response["success"], response


@needs_gas_devices
@pytest.mark.usefixtures("loaded_entry")
async def test_import_of_an_older_file_keeps_the_gas_groups(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """A file without gas (0.11, or 2026.11) leaves gas devices and groups alone."""
    await _gas_tree(hass, hass_ws_client)
    prefs = await energy_access.async_get_prefs(hass)
    document = {
        "format": "energy_flow_mapper",
        "version": 2,
        "data": {
            "device_consumption": prefs["device_consumption"][:-1],
            "groups": {"electricity": [], "water": []},
        },
    }
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/import",
        document=document,
        base_hash=await current_hash(hass_ws_client, hass),
    )
    assert response["success"], response
    result = (await send(hass_ws_client, hass, type=f"{DOMAIN}/get"))["result"]
    assert len(result["prefs"]["device_consumption_gas"]) == 2
    assert [g["id"] for g in result["groups"]["gas"]] == ["g1"]


@needs_gas_devices
async def test_restore_of_an_older_backup_keeps_the_gas_groups(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """A backup from before 0.12 has no gas groups: they stay as they are."""
    prefs = await energy_access.async_get_prefs(hass)
    old_id = await loaded_entry.runtime_data.backups.async_add(
        {"device_consumption": prefs["device_consumption"][:-1]},
        None,
        None,
        {"removed": 1},
        {"electricity": [], "water": []},
    )
    await _gas_tree(hass, hass_ws_client)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/restore",
        backup_id=old_id,
        base_hash=await current_hash(hass_ws_client, hass),
    )
    assert response["success"], response
    result = (await send(hass_ws_client, hass, type=f"{DOMAIN}/get"))["result"]
    assert len(result["prefs"]["device_consumption_gas"]) == 2
    assert [g["id"] for g in result["groups"]["gas"]] == ["g1"]


@pytest.mark.skipif(HA_GAS_DEVICES, reason="the settings have the gas list here")
@pytest.mark.usefixtures("loaded_entry")
async def test_export_without_gas_devices_has_no_gas(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """Before 2026.12 an export holds no gas keys, so 0.11 can read it too."""
    document = (await send(hass_ws_client, hass, type=f"{DOMAIN}/export"))["result"]
    assert "device_consumption_gas" not in document["data"]
    assert list(document["data"]["groups"]) == ["electricity", "water"]
