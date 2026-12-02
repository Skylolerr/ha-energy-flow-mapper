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
from custom_components.energy_flow_mapper.const import DOMAIN

from .common import HA_GAS_DEVICES, MockConfigEntry, WebSocketGenerator
from .conftest import _meter
from .test_websocket import current_hash, send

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
