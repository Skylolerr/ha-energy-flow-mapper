"""Tests for reading and writing the energy preferences."""

from __future__ import annotations

import asyncio
import logging
import sys
from typing import Any
from unittest.mock import patch

import pytest
from homeassistant.components.energy import data as energy_data
from homeassistant.components.energy import validate as energy_validate
from homeassistant.components.energy.data import async_get_manager
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError

from custom_components.energy_flow_mapper import energy_access

from .common import HA_GAS_DEVICES, HA_RESOURCE_FORMAT, as_stored
from .conftest import ENERGY_PREFS


async def test_get_prefs_is_a_deep_copy(hass: HomeAssistant) -> None:
    """Changing the returned prefs does not touch the manager's data."""
    prefs = await energy_access.async_get_prefs(hass)
    assert prefs == as_stored(ENERGY_PREFS)
    prefs["device_consumption"][0]["name"] = "Changed"
    manager = await async_get_manager(hass)
    assert manager.data is not None
    devices = manager.data["devices" if HA_RESOURCE_FORMAT else "device_consumption"]
    assert devices[0]["name"] == "Main"


@pytest.mark.parametrize("energy_prefs", [None])
async def test_get_prefs_never_set_up(hass: HomeAssistant) -> None:
    """An energy dashboard that was never set up is empty configuration."""
    assert await energy_access.async_get_prefs(hass) == as_stored(
        {
            "energy_sources": [],
            "device_consumption": [],
            "device_consumption_water": [],
        }
    )


@pytest.mark.parametrize(
    "energy_prefs", [{"energy_sources": [], "device_consumption": []}]
)
async def test_get_prefs_adds_missing_keys(hass: HomeAssistant) -> None:
    """Keys missing on disk are filled in."""
    prefs = await energy_access.async_get_prefs(hass)
    assert prefs["device_consumption_water"] == []


async def test_write_replaces_only_given_keys(
    hass: HomeAssistant, hass_storage: dict[str, Any]
) -> None:
    """Only the given key changes; sources with their prices stay as they are."""
    devices = [{"stat_consumption": "sensor.only"}]
    await energy_access.async_write(hass, {"device_consumption": devices})
    prefs = await energy_access.async_get_prefs(hass)
    assert prefs["device_consumption"] == devices
    assert prefs["energy_sources"] == as_stored(ENERGY_PREFS)["energy_sources"]
    assert prefs["energy_sources"][0]["number_energy_price"] == 0.3


@pytest.mark.parametrize("energy_prefs", [None])
async def test_write_without_previous_prefs(hass: HomeAssistant) -> None:
    """Writing works when the energy dashboard was never set up."""
    await energy_access.async_write(
        hass, {"device_consumption": [{"stat_consumption": "sensor.a"}]}
    )
    prefs = await energy_access.async_get_prefs(hass)
    assert prefs["device_consumption"] == [{"stat_consumption": "sensor.a"}]
    assert prefs["energy_sources"] == []


@pytest.mark.parametrize(
    "update",
    [
        {"device_consumption": [{"stat_consumption": "sensor.a", "bogus": 1}]},
        {"device_consumption": [{"name": "no statistic"}]},
        {"energy_sources": [{"type": "grid", "cost_adjustment_day": 0}]},
    ],
)
async def test_write_uses_home_assistant_schemas(
    hass: HomeAssistant, update: dict[str, Any]
) -> None:
    """Data the energy settings page would reject is not written."""
    with pytest.raises(HomeAssistantError) as err:
        await energy_access.async_write(hass, update)
    assert err.value.translation_key == "rejected_by_home_assistant"
    assert await energy_access.async_get_prefs(hass) == as_stored(ENERGY_PREFS)


async def test_write_notifies_listeners(hass: HomeAssistant) -> None:
    """Energy update listeners (e.g. cost sensors) are informed."""
    calls: list[bool] = []

    async def listener() -> None:
        calls.append(True)

    manager = await async_get_manager(hass)
    manager.async_listen_updates(listener)
    await energy_access.async_write(hass, {"device_consumption": []})
    assert calls == [True]


async def test_listen_updates(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A listener hears every write; a manager without listeners is left alone."""
    calls: list[bool] = []

    async def listener() -> None:
        calls.append(True)

    await energy_access.async_listen_updates(hass, listener)
    await energy_access.async_write(hass, {"device_consumption": []})
    assert calls == [True]

    async def fake_manager(hass: HomeAssistant) -> object:
        return object()

    monkeypatch.setattr(energy_access.energy_data, "async_get_manager", fake_manager)
    await energy_access.async_listen_updates(hass, listener)


async def test_supported(hass: HomeAssistant) -> None:
    """The installed Home Assistant release has the expected API."""
    assert await energy_access.async_is_supported(hass)
    assert energy_access.unsupported_error().translation_key == (
        "unsupported_energy_api"
    )


def test_home_supported(monkeypatch: pytest.MonkeyPatch) -> None:
    """The home meter exists from the release that has its schema."""
    monkeypatch.delattr(energy_data, "HOME_SOURCE_SCHEMA", raising=False)
    assert energy_access.home_supported() is False
    monkeypatch.setattr(energy_data, "HOME_SOURCE_SCHEMA", object(), raising=False)
    assert energy_access.home_supported() is True


@pytest.mark.skipif(HA_RESOURCE_FORMAT, reason="before Home Assistant 2027.1")
async def test_async_validation_passes_through(hass: HomeAssistant) -> None:
    """HA's result comes back with lists instead of sets, by index."""
    result = energy_validate.EnergyPreferencesValidation()
    result.energy_sources.append(energy_validate.ValidationIssues())
    device = energy_validate.ValidationIssues()
    device.add_issue(hass, "entity_unavailable", "sensor.kitchen_energy", "unavailable")
    result.device_consumption.extend([energy_validate.ValidationIssues(), device])
    with patch.object(energy_validate, "async_validate", return_value=result):
        validation = await energy_access.async_validation(hass)
    assert validation == {
        "energy_sources": [[]],
        "device_consumption": [
            [],
            [
                {
                    "type": "entity_unavailable",
                    "affected_entities": [["sensor.kitchen_energy", "unavailable"]],
                    "translation_placeholders": None,
                }
            ],
        ],
        "device_consumption_water": [],
        # Every list Home Assistant checks comes back, gas from 2026.12 on.
        **({"device_consumption_gas": []} if HA_GAS_DEVICES else {}),
    }


async def test_async_validation_error_gives_none(
    hass: HomeAssistant, caplog: pytest.LogCaptureFixture
) -> None:
    """A failing validation (recorder not ready) gives no messages, logged once."""
    energy_access._LOGGED.clear()
    with patch.object(energy_validate, "async_validate", side_effect=KeyError("x")):
        assert await energy_access.async_validation(hass) is None
        assert await energy_access.async_validation(hass) is None
    assert caplog.text.count("energy validation") == 1


async def test_async_validation_without_recorder(hass: HomeAssistant) -> None:
    """The test HA has no recorder; the real validation then gives None."""
    energy_access._LOGGED.clear()
    assert await energy_access.async_validation(hass) is None


async def test_async_validation_failure_is_logged_quietly(
    hass: HomeAssistant, caplog: pytest.LogCaptureFixture
) -> None:
    """A recorder that is not ready yet is no reason for a warning."""
    energy_access._LOGGED.clear()
    caplog.set_level(logging.DEBUG)
    with patch.object(energy_validate, "async_validate", side_effect=KeyError("x")):
        assert await energy_access.async_validation(hass) is None
    assert not [r for r in caplog.records if r.levelno >= logging.WARNING]
    assert any("energy validation" in r.getMessage() for r in caplog.records)


async def test_async_validation_without_the_module(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A release without energy.validate gives no messages instead of failing."""
    energy_access._LOGGED.clear()
    # Imported only when needed, so a moved module cannot stop the integration.
    assert not hasattr(energy_access, "energy_validate")
    monkeypatch.setitem(sys.modules, "homeassistant.components.energy.validate", None)
    monkeypatch.delattr(sys.modules["homeassistant.components.energy"], "validate")
    with patch.object(energy_validate, "async_validate", return_value=None) as check:
        assert await energy_access.async_validation(hass) is None
    check.assert_not_called()


async def test_async_validation_gives_up_when_it_takes_too_long(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A busy recorder must not keep the panel or the cards waiting."""
    energy_access._LOGGED.clear()
    monkeypatch.setattr(energy_access, "VALIDATION_TIMEOUT", 0.01)

    async def forever(_hass: HomeAssistant) -> None:
        await asyncio.sleep(3600)

    with patch.object(energy_validate, "async_validate", side_effect=forever):
        assert await energy_access.async_validation(hass) is None


needs_resource_format = pytest.mark.skipif(
    not HA_RESOURCE_FORMAT, reason="needs Home Assistant 2027.1"
)

HEAT_SOURCE = {
    "resource": "heat",
    "type": "meter",
    "stat_energy_from": "sensor.heat_energy",
    "stat_cost": None,
    "entity_energy_price": None,
    "number_energy_price": None,
}
HEAT_DEVICE = {"resource": "heat", "stat_consumption": "sensor.radiator_energy"}
FIXED_COST = {
    "id": "fee",
    "resource": "electricity",
    "name": "Fee",
    "number_amount": 9.9,
    "entity_amount": None,
    "period": "month",
}


async def _add_heat(hass: HomeAssistant) -> Any:
    """Store what only Home Assistant's own pages can edit; return the manager."""
    manager = await async_get_manager(hass)
    await manager.async_update(
        {
            "sources": [HEAT_SOURCE, *manager.data["sources"]],
            "devices": [HEAT_DEVICE, *manager.data["devices"]],
            "fixed_costs": [FIXED_COST],
        }
    )
    return manager


@needs_resource_format
async def test_resource_format_keeps_heat_and_fixed_costs(hass: HomeAssistant) -> None:
    """Heat is not shown, and no write of ours loses it or the fixed costs."""
    manager = await _add_heat(hass)
    prefs = await energy_access.async_get_prefs(hass)
    assert prefs == as_stored(ENERGY_PREFS)

    await energy_access.async_write(hass, prefs)
    assert HEAT_SOURCE in manager.data["sources"]
    assert HEAT_DEVICE in manager.data["devices"]
    assert manager.data["fixed_costs"] == [FIXED_COST]
    assert await energy_access.async_get_prefs(hass) == prefs


@needs_resource_format
async def test_resource_format_power_config(hass: HomeAssistant) -> None:
    """A power configuration is written in the new format and read in ours."""
    prefs = await energy_access.async_get_prefs(hass)
    prefs["energy_sources"][0]["power_config"] = {"stat_rate_inverted": "sensor.power"}
    await energy_access.async_write(hass, {"energy_sources": prefs["energy_sources"]})
    manager = await async_get_manager(hass)
    grid = manager.data["sources"][0]
    assert (grid["resource"], grid["type"]) == ("electricity", "meter")
    assert grid["rate_config"] == {"stat_rate_inverted": "sensor.power"}
    assert "power_config" not in grid
    source = (await energy_access.async_get_prefs(hass))["energy_sources"][0]
    assert source["power_config"] == {"stat_rate_inverted": "sensor.power"}
    # Home Assistant names the power sensor it derives.
    assert source["stat_rate"] == grid["stat_rate"]


@needs_resource_format
def test_resource_format_matches_home_assistant() -> None:
    """Our translation of a source is the same as Home Assistant's own."""
    from homeassistant.components.energy import const  # noqa: PLC0415

    from custom_components.energy_flow_mapper import energy_format  # noqa: PLC0415

    assert energy_format._SOURCE_TYPES.items() <= const.LEGACY_SOURCE_TYPES.items()
    assert (
        energy_format._DEVICE_RESOURCES.items()
        <= const.LEGACY_DEVICE_CONSUMPTION_KEYS.items()
    )
    for source in as_stored(ENERGY_PREFS)["energy_sources"]:
        (native,) = energy_format.list_to_native("energy_sources", [source])
        assert native == energy_data.source_from_legacy(source)


@needs_resource_format
async def test_resource_format_validation(hass: HomeAssistant) -> None:
    """HA's messages come back at the entries of our lists."""
    manager = await _add_heat(hass)
    result = energy_validate.EnergyPreferencesValidation()
    result.sources.extend(
        energy_validate.ValidationIssues() for _ in manager.data["sources"]
    )
    result.devices.extend(
        energy_validate.ValidationIssues() for _ in manager.data["devices"]
    )
    # The heat device comes first, so this is our second device.
    result.devices[2].add_issue(hass, "entity_unavailable", "sensor.kitchen_energy")
    with patch.object(energy_validate, "async_validate", return_value=result):
        validation = await energy_access.async_validation(hass)
    assert validation is not None
    assert validation["energy_sources"] == [[], [], []]
    assert validation["device_consumption"][0] == []
    assert validation["device_consumption"][1][0]["affected_entities"] == [
        ["sensor.kitchen_energy", None]
    ]
    assert validation["device_consumption_water"] == []


@needs_resource_format
async def test_resource_format_validation_of_changed_prefs(hass: HomeAssistant) -> None:
    """Messages of settings that changed during the check are not used."""

    async def change(hass: HomeAssistant) -> Any:
        result = energy_validate.EnergyPreferencesValidation()
        await _add_heat(hass)
        return result

    with patch.object(energy_validate, "async_validate", side_effect=change):
        assert await energy_access.async_validation(hass) is None


async def test_unknown_format_is_not_supported(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A release that only looks like the new format is not written to."""

    class Half(dict):  # type: ignore[type-arg]
        __annotations__ = {"sources": list}

    class Without(dict):  # type: ignore[type-arg]
        __annotations__ = {"sources": list, "devices": list}

    monkeypatch.setattr(energy_data, "EnergyPreferences", Half)
    assert not await energy_access.async_is_supported(hass)
    monkeypatch.setattr(energy_data, "EnergyPreferences", Without)
    monkeypatch.setitem(sys.modules, "homeassistant.components.energy.resources", None)
    assert not await energy_access.async_is_supported(hass)
