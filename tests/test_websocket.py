"""Tests for the WebSocket commands used by the panel."""

from __future__ import annotations

import asyncio
from copy import deepcopy
from datetime import timedelta
from typing import Any
from unittest.mock import AsyncMock, patch

import pytest
from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.template import Template
from homeassistant.util import dt as dt_util

from custom_components.energy_flow_mapper import candidates as candidates_module
from custom_components.energy_flow_mapper import energy_access, stats_probe
from custom_components.energy_flow_mapper import integral as integral_module
from custom_components.energy_flow_mapper import websocket as websocket_module
from custom_components.energy_flow_mapper.const import DOMAIN, STORAGE_KEY
from custom_components.energy_flow_mapper.hierarchy import DeviceKind

from .common import HA_GAS_DEVICES, MockConfigEntry, WebSocketGenerator, as_stored
from .conftest import ENERGY_PREFS, _meter

pytestmark = pytest.mark.usefixtures("sensors")


async def send(
    hass_ws_client: WebSocketGenerator,
    hass: HomeAssistant,
    access_token: str | None = None,
    **msg: Any,
) -> dict[str, Any]:
    """Send one command and return the response."""
    client = await (
        hass_ws_client(hass, access_token) if access_token else hass_ws_client(hass)
    )
    await client.send_json_auto_id(msg)
    return await client.receive_json()


async def current_hash(hass_ws_client: WebSocketGenerator, hass: HomeAssistant) -> str:
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    return str(response["result"]["hash"])


def device_list(prefs: dict[str, Any]) -> dict[str, dict[str, Any]]:
    return {d["stat_consumption"]: d for d in prefs["device_consumption"]}


@pytest.mark.usefixtures("loaded_entry")
async def test_get(hass: HomeAssistant, hass_ws_client: WebSocketGenerator) -> None:
    """The snapshot has prefs, hash, metadata, candidates and issues."""
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    assert response["success"]
    result = response["result"]
    assert result["prefs"] == as_stored(ENERGY_PREFS)
    assert len(result["hash"]) == 16
    assert result["stats"]["sensor.main_energy"]["name"] == "Main energy"
    assert [c["stat"] for c in result["candidates"]] == [
        "sensor.attic_energy",
        "sensor.printer_energy",
    ]
    assert [c["stat"] for c in result["water_candidates"]] == ["sensor.water_meter"]
    assert [c["stat"] for c in result["gas_candidates"]] == ["sensor.gas_meter"]
    assert result["issues"] == []


@pytest.mark.usefixtures("loaded_entry")
async def test_get_reads_daily_resets_of_used_meters_only(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Only devices, source meters and sum members are read; free meters are not.

    The sum dialog offers only those as members; power sensors and the free
    meters keep `daily_reset: false`.
    """
    asked: list[list[str]] = []

    powers: list[Any] = []

    async def fake(
        hass: HomeAssistant, stats: Any, days: int = 3, power_of: Any = None
    ) -> set[str]:
        asked.append(list(stats))
        powers.append(power_of)
        daily = {"sensor.kitchen_energy", "sensor.attic_energy"}
        return {stat for stat in stats if stat in daily}

    monkeypatch.setattr(websocket_module, "async_daily_resetting", fake)
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    result = response["result"]
    assert asked == [
        [
            "sensor.battery_in",
            "sensor.battery_out",
            "sensor.coffee_energy",
            "sensor.garage_energy",
            "sensor.grid_export",
            "sensor.grid_import",
            "sensor.grinder_energy",
            "sensor.kitchen_energy",
            "sensor.main_energy",
            "sensor.solar_energy",
        ]
    ]
    # The power sensors of devices and solar sources explain their meters' falls.
    assert powers == [{"sensor.main_energy": "sensor.main_power"}]
    assert result["stats"]["sensor.kitchen_energy"]["daily_reset"] is True
    assert result["stats"]["sensor.main_power"]["daily_reset"] is False
    attic = next(c for c in result["candidates"] if c["stat"] == "sensor.attic_energy")
    assert attic["daily_reset"] is False


@pytest.mark.usefixtures("loaded_entry")
async def test_get_reports_issues(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """Existing problems are reported, including missing statistics."""
    await energy_access.async_write(
        hass,
        {
            "device_consumption": [
                {"stat_consumption": "sensor.gone"},
                {
                    "stat_consumption": "sensor.main_energy",
                    "included_in_stat": "sensor.nowhere",
                },
            ]
        },
    )
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    assert [(i["code"], i["stat"]) for i in response["result"]["issues"]] == [
        ("missing_parent", "sensor.main_energy"),
        ("statistic_missing", "sensor.gone"),
    ]


@pytest.mark.usefixtures("loaded_entry")
async def test_validate(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """A draft is checked and described without being saved."""
    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/validate",
        base_hash=base_hash,
        changes=[
            {
                "type": "move",
                "stat": "sensor.main_energy",
                "parent": "sensor.grinder_energy",
            },
            {"type": "add", "stat": "sensor.printer_energy", "parent": None},
        ],
    )
    assert response["success"]
    result = response["result"]
    assert result["valid"] is False
    assert {(i["code"], i["severity"]) for i in result["issues"]} == {
        ("cycle", "error")
    }
    assert result["diff"][0] == {
        "type": "added",
        "stat": "sensor.printer_energy",
        "parent": None,
        "kind": "electricity",
    }
    assert await current_hash(hass_ws_client, hass) == base_hash


@pytest.mark.usefixtures("loaded_entry")
async def test_save_water(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """Water devices and a water meter are saved; electricity stays as it is."""
    hass.states.async_set(
        "sensor.tap_water",
        "1",
        {"device_class": "water", "unit_of_measurement": "L"},
    )
    base_hash = await current_hash(hass_ws_client, hass)
    changes = [
        {"type": "assign_source", "role": "water", "stat": "sensor.water_meter"},
        {"type": "add", "stat": "sensor.tap_water", "kind": "water"},
        {"type": "rename", "stat": "sensor.tap_water", "name": "Tap", "kind": "water"},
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
    assert {(e["type"], e.get("kind")) for e in result["diff"]} == {
        ("source_added", None),
        ("added", "water"),
    }
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=changes,
    )
    assert response["success"], response
    prefs = await energy_access.async_get_prefs(hass)
    assert prefs["device_consumption_water"] == [
        {"stat_consumption": "sensor.tap_water", "name": "Tap"}
    ]
    assert prefs["energy_sources"][-1] == {
        "type": "water",
        "stat_energy_from": "sensor.water_meter",
        "stat_cost": None,
        "entity_energy_price": None,
        "number_energy_price": None,
    }
    assert prefs["device_consumption"] == ENERGY_PREFS["device_consumption"]
    # The backup holds the lists as they were before.
    runtime = hass.config_entries.async_loaded_entries(DOMAIN)[0].runtime_data
    backup = runtime.backups.get(response["result"]["backup_id"])
    assert backup["data"] == {
        "energy_sources": as_stored(ENERGY_PREFS)["energy_sources"],
        "device_consumption_water": [],
    }


@pytest.mark.usefixtures("loaded_entry")
async def test_save_gas(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """A gas meter is assigned, then replaced keeping its price, then removed."""
    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=[{"type": "assign_source", "role": "gas", "stat": "sensor.gas_meter"}],
    )
    assert response["success"], response
    prefs = await energy_access.async_get_prefs(hass)
    assert prefs["energy_sources"][-1] == {
        "type": "gas",
        "stat_energy_from": "sensor.gas_meter",
        "stat_cost": None,
        "entity_energy_price": None,
        "number_energy_price": None,
    }
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    assert response["result"]["gas_candidates"] == []
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=response["result"]["hash"],
        changes=[{"type": "unassign_source", "stat": "sensor.gas_meter"}],
    )
    assert response["success"], response
    prefs = await energy_access.async_get_prefs(hass)
    assert prefs["energy_sources"] == as_stored(ENERGY_PREFS)["energy_sources"]


@pytest.mark.usefixtures("loaded_entry")
async def test_card_leaves_gas_out(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """Gas has its own tab in the panel; the electricity card does not show it."""
    await energy_access.async_write(
        hass,
        {
            "energy_sources": [
                *ENERGY_PREFS["energy_sources"],
                {"type": "gas", "stat_energy_from": "sensor.gas_meter"},
            ]
        },
    )
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/card")
    assert "gas" not in {s["type"] for s in response["result"]["sources"]}


@pytest.mark.usefixtures("loaded_entry")
async def test_card_sources_carry_their_power_sensor(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """Every source with a power sensor sends it, so the card can show it now."""
    sources = deepcopy(ENERGY_PREFS["energy_sources"])
    for source in sources:
        if source["type"] == "grid":
            source["stat_rate"] = "sensor.grid_power"
        if source["type"] == "solar":
            source["stat_rate"] = "sensor.solar_power"
    await energy_access.async_write(hass, {"energy_sources": sources})
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/card")
    rates = {s["role"]: s.get("stat_rate") for s in response["result"]["sources"]}
    assert rates["import"] == "sensor.grid_power"
    assert rates["export"] == "sensor.grid_power"
    assert rates["production"] == "sensor.solar_power"
    # A source without one has no key at all.
    battery = [s for s in response["result"]["sources"] if s["type"] == "battery"]
    assert battery
    assert all("stat_rate" not in s for s in battery)
    # The water card gets the water meter's flow sensor the same way.
    await energy_access.async_write(
        hass,
        {
            "energy_sources": [
                *sources,
                {
                    "type": "water",
                    "stat_energy_from": "sensor.water_main",
                    "stat_rate": "sensor.water_flow",
                },
            ]
        },
    )
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/card", kind="water")
    assert [s.get("stat_rate") for s in response["result"]["sources"]] == [
        "sensor.water_flow"
    ]


@pytest.mark.usefixtures("loaded_entry")
async def test_water_unit_warning_and_unknown_kind(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """An energy meter in the water list gets a warning; other kinds are refused."""
    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/validate",
        base_hash=base_hash,
        changes=[{"type": "add", "stat": "sensor.attic_energy", "kind": "water"}],
    )
    result = response["result"]
    assert result["valid"]
    assert [(i["code"], i["kind"]) for i in result["issues"]] == [
        ("not_water_unit", "water")
    ]
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/validate",
        base_hash=base_hash,
        changes=[{"type": "add", "stat": "sensor.attic_energy", "kind": "oil"}],
    )
    assert response["error"]["code"] == "invalid_format"


@pytest.mark.usefixtures("loaded_entry")
async def test_save_set_rate(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """A set_rate change writes the power sensor of a device."""
    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=[
            {
                "type": "set_rate",
                "stat": "sensor.garage_energy",
                "stat_rate": "sensor.garage_power",
            }
        ],
    )
    assert response["success"], response
    devices = device_list(await energy_access.async_get_prefs(hass))
    assert devices["sensor.garage_energy"]["stat_rate"] == "sensor.garage_power"


@pytest.mark.usefixtures("loaded_entry")
async def test_save_with_backup_and_restore(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    hass_storage: dict[str, Any],
) -> None:
    """Saving writes the devices, keeps sources and stores a backup to restore."""
    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=[
            {
                "type": "add",
                "stat": "sensor.printer_energy",
                "parent": "sensor.main_energy",
                "stat_rate": "sensor.printer_power",
            },
            {"type": "remove", "stat": "sensor.kitchen_energy"},
            {"type": "rename", "stat": "sensor.garage_energy", "name": "Garage"},
        ],
    )
    assert response["success"], response
    result = response["result"]
    assert result["hash"] != base_hash
    assert result["backup_id"]

    prefs = await energy_access.async_get_prefs(hass)
    devices = device_list(prefs)
    assert "sensor.kitchen_energy" not in devices
    assert devices["sensor.coffee_energy"]["included_in_stat"] == "sensor.main_energy"
    assert devices["sensor.printer_energy"] == {
        "stat_consumption": "sensor.printer_energy",
        "stat_rate": "sensor.printer_power",
        "included_in_stat": "sensor.main_energy",
    }
    assert devices["sensor.garage_energy"]["name"] == "Garage"
    assert prefs["energy_sources"] == as_stored(ENERGY_PREFS)["energy_sources"]

    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/backups")
    (backup,) = response["result"]["backups"]
    assert backup["id"] == result["backup_id"]
    assert backup["summary"] == {"added": 1, "renamed": 1, "removed": 1, "moved": 1}
    assert backup["user_name"]
    assert "data" not in backup
    stored = hass_storage[STORAGE_KEY]["data"]["backups"][0]["data"]
    assert stored == {"device_consumption": ENERGY_PREFS["device_consumption"]}

    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/restore",
        backup_id=backup["id"],
        base_hash=result["hash"],
    )
    assert response["success"], response
    assert response["result"]["hash"] == base_hash
    assert await energy_access.async_get_prefs(hass) == as_stored(ENERGY_PREFS)

    # Restoring created a backup of the state before the restore.
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/backups")
    newest, oldest = response["result"]["backups"]
    assert oldest["id"] == backup["id"]
    assert newest["summary"] == {"restored": 1}

    # Restoring the same backup again changes nothing.
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/restore",
        backup_id=backup["id"],
        base_hash=base_hash,
    )
    assert response["result"] == {"hash": base_hash, "backup_id": None}


@pytest.mark.usefixtures("loaded_entry")
async def test_save_without_effect(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """Changes that end where they started write nothing and make no backup."""
    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=[
            {
                "type": "move",
                "stat": "sensor.garage_energy",
                "parent": "sensor.main_energy",
            },
            {"type": "move", "stat": "sensor.garage_energy", "parent": None},
        ],
    )
    assert response["result"] == {"hash": base_hash, "backup_id": None}
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/backups")
    assert response["result"]["backups"] == []


@pytest.mark.usefixtures("loaded_entry")
async def test_failed_write_keeps_backup(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A write that fails once started keeps its backup; it may have happened."""
    base_hash = await current_hash(hass_ws_client, hass)

    async def fail(hass: HomeAssistant, update: Any, expected_hash: str) -> None:
        raise energy_access.unsupported_error()

    monkeypatch.setattr(energy_access, "async_write", fail)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=[{"type": "remove", "stat": "sensor.garage_energy"}],
    )
    assert not response["success"]
    assert response["error"]["translation_key"] == "unsupported_energy_api"
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/backups")
    assert len(response["result"]["backups"]) == 1


# An external statistic cannot have the fixed price of the grid connection.
EXTERNAL_IMPORT = {
    "type": "assign_source",
    "role": "import",
    "stat": "utility:grid_meter",
}


@pytest.mark.usefixtures("loaded_entry")
async def test_rejected_by_home_assistant(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """Validating reports what HA's schemas reject; saving it makes no backup."""
    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/validate",
        base_hash=base_hash,
        changes=[EXTERNAL_IMPORT],
    )
    result = response["result"]
    assert result["valid"] is False
    assert result["issues"] == []
    assert "external statistics" in result["rejected"]

    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=[EXTERNAL_IMPORT],
    )
    assert response["error"]["translation_key"] == "rejected_by_home_assistant"
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/backups")
    assert response["result"]["backups"] == []
    assert await energy_access.async_get_prefs(hass) == as_stored(ENERGY_PREFS)


@pytest.mark.usefixtures("loaded_entry")
async def test_conflict_while_storing_backup(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A change made elsewhere while the backup is stored is not overwritten."""
    base_hash = await current_hash(hass_ws_client, hass)
    backups = loaded_entry.runtime_data.backups
    add = backups.async_add
    elsewhere = [{"stat_consumption": "sensor.main_energy"}]

    async def add_and_change(*args: Any) -> str:
        backup_id = await add(*args)
        await energy_access.async_write(hass, {"device_consumption": elsewhere})
        return backup_id

    monkeypatch.setattr(backups, "async_add", add_and_change)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=[{"type": "remove", "stat": "sensor.garage_energy"}],
    )
    assert response["error"]["translation_key"] == "conflict"
    prefs = await energy_access.async_get_prefs(hass)
    assert prefs["device_consumption"] == elsewhere
    assert backups.entries() == []


@pytest.mark.usefixtures("loaded_entry")
@pytest.mark.parametrize(
    ("command", "changes", "translation_key"),
    [
        ("save", [{"type": "remove", "stat": "sensor.nope"}], "unknown_device"),
        ("validate", [{"type": "add", "stat": "sensor.main_energy"}], "device_exists"),
        (
            "save",
            [
                {
                    "type": "move",
                    "stat": "sensor.main_energy",
                    "parent": "sensor.main_energy",
                }
            ],
            "invalid_changes",
        ),
        (
            "save",
            [{"type": "add", "stat": "sensor.grid_import"}],
            "invalid_changes",
        ),
    ],
)
async def test_change_errors(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    command: str,
    changes: list[dict[str, Any]],
    translation_key: str,
) -> None:
    """Invalid drafts are refused with a translated error and nothing changes."""
    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/{command}",
        base_hash=base_hash,
        changes=changes,
    )
    assert not response["success"]
    assert response["error"]["translation_domain"] == DOMAIN
    assert response["error"]["translation_key"] == translation_key
    assert await current_hash(hass_ws_client, hass) == base_hash


@pytest.mark.usefixtures("loaded_entry")
async def test_invalid_changes_lists_errors(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """The error names the problems."""
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=await current_hash(hass_ws_client, hass),
        changes=[{"type": "add", "stat": "sensor.grid_import"}],
    )
    assert response["error"]["translation_placeholders"] == {
        "issues": "source_and_device (sensor.grid_import)"
    }


@pytest.mark.usefixtures("loaded_entry")
@pytest.mark.parametrize("command", ["validate", "save"])
async def test_conflict(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator, command: str
) -> None:
    """A draft based on outdated prefs is refused."""
    base_hash = await current_hash(hass_ws_client, hass)
    await energy_access.async_write(hass, {"device_consumption": []})
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/{command}",
        base_hash=base_hash,
        changes=[],
    )
    assert response["error"]["translation_key"] == "conflict"


@pytest.mark.usefixtures("loaded_entry")
async def test_restore_errors(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """Unknown backups and outdated hashes are refused."""
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/restore",
        backup_id="nope",
        base_hash="x",
    )
    assert response["error"]["translation_key"] == "backup_not_found"
    assert response["error"]["translation_placeholders"] == {"backup_id": "nope"}


@pytest.mark.usefixtures("loaded_entry")
async def test_schema_rejects_unknown_change_type(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash="x",
        changes=[{"type": "explode", "stat": "sensor.main_energy"}],
    )
    assert response["error"]["code"] == "invalid_format"


@pytest.mark.usefixtures("loaded_entry")
@pytest.mark.parametrize(
    "msg",
    [
        {"type": f"{DOMAIN}/get"},
        {"type": f"{DOMAIN}/backups"},
        {"type": f"{DOMAIN}/validate", "base_hash": "x", "changes": []},
        {"type": f"{DOMAIN}/save", "base_hash": "x", "changes": []},
        {"type": f"{DOMAIN}/restore", "base_hash": "x", "backup_id": "x"},
        {"type": f"{DOMAIN}/export"},
        {"type": f"{DOMAIN}/import_check", "base_hash": "x", "document": {}},
        {"type": f"{DOMAIN}/import", "base_hash": "x", "document": {}},
        {"type": f"{DOMAIN}/energy", "period": "today"},
        {"type": f"{DOMAIN}/create_integral", "power_entity_id": "x", "name": "x"},
        {
            "type": f"{DOMAIN}/create_sum_meter",
            "kind": "electricity",
            "name": "x",
            "entity_ids": ["sensor.x"],
        },
        {"type": f"{DOMAIN}/solar_setup_preview", "stat": "x", "solar": "y"},
        {
            "type": f"{DOMAIN}/create_solar_setup",
            "stat": "x",
            "solar": "y",
            "method": "net",
            "offset": 0,
        },
        {
            "type": f"{DOMAIN}/ignore_suggestion",
            "kind": "electricity",
            "stat": "x",
            "parent": "y",
        },
        {"type": f"{DOMAIN}/clear_suggestions"},
        {
            "type": f"{DOMAIN}/dismiss_hint",
            "code": "daily_reset",
            "kind": "electricity",
            "stat": "x",
        },
        {"type": f"{DOMAIN}/delete_rest_helpers", "stat": "x"},
        {"type": f"{DOMAIN}/retry_rest_sync"},
    ],
)
async def test_admin_required(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    hass_read_only_access_token: str,
    msg: dict[str, Any],
) -> None:
    """Users who are not admins cannot use any command but the card's."""
    response = await send(hass_ws_client, hass, hass_read_only_access_token, **msg)
    assert not response["success"]
    assert response["error"]["code"] == "unauthorized"


@pytest.mark.usefixtures("loaded_entry")
async def test_card_for_every_user(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    hass_read_only_access_token: str,
) -> None:
    """The card reads the electricity tree with names; no prices, no period."""
    response = await send(
        hass_ws_client, hass, hass_read_only_access_token, type=f"{DOMAIN}/card"
    )
    assert response["success"], response
    result = response["result"]
    assert result["kind"] == "electricity"
    assert result["water_unit"] == "L"
    devices = {d["stat"]: d for d in result["devices"]}
    assert list(devices)[:2] == ["sensor.main_energy", "sensor.kitchen_energy"]
    assert devices["sensor.main_energy"] == {
        "stat": "sensor.main_energy",
        "name": "Main",
        "parent": None,
        "stat_rate": "sensor.main_power",
        "area": None,
        "stat_type": None,
        "unit": "kWh",
    }
    assert devices["sensor.kitchen_energy"]["parent"] == "sensor.main_energy"
    assert devices["sensor.kitchen_energy"]["area"] == "Kitchen"
    assert [(s["type"], s["role"], s["stat"]) for s in result["sources"]] == [
        ("grid", "import", "sensor.grid_import"),
        ("grid", "export", "sensor.grid_export"),
        ("solar", "production", "sensor.solar_energy"),
        ("battery", "discharge", "sensor.battery_out"),
        ("battery", "charge", "sensor.battery_in"),
    ]
    assert "energy" not in result
    assert "price" not in str(result)


@pytest.mark.usefixtures("loaded_entry")
async def test_card_water_in_a_period(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    hass_read_only_access_token: str,
    energy_values: dict[str, Any],
) -> None:
    """A water card gets the water tree, its meters and the period values."""
    await energy_access.async_write(
        hass,
        {
            "energy_sources": [
                *ENERGY_PREFS["energy_sources"],
                {"type": "gas", "stat_energy_from": "sensor.gas"},
                {
                    "type": "water",
                    "stat_energy_from": "sensor.water_meter",
                    "name": "Main water",
                    "number_energy_price": 2.0,
                },
            ],
            "device_consumption_water": [
                {"stat_consumption": "sensor.house_water", "name": "House"},
                {
                    "stat_consumption": "portal:garden",
                    "included_in_stat": "sensor.house_water",
                },
            ],
        },
    )
    energy_values.update({"sensor.house_water": 100.0, "portal:garden": 120.0})
    response = await send(
        hass_ws_client,
        hass,
        hass_read_only_access_token,
        type=f"{DOMAIN}/card",
        kind="water",
        period="week",
    )
    result = response["result"]
    assert result["kind"] == "water"
    assert [(d["stat"], d["name"]) for d in result["devices"]] == [
        ("sensor.house_water", "House"),
        ("portal:garden", "portal:garden"),
    ]
    assert result["sources"] == [
        {
            "type": "water",
            "role": "water",
            "stat": "sensor.water_meter",
            "name": "Main water",
            "unit": "m³",
        }
    ]
    assert result["period"] == "week"
    assert set(result["energy"]) == {
        "sensor.house_water",
        "portal:garden",
        "sensor.water_meter",
    }
    assert result["untracked"] == {"sensor.house_water": -20.0}
    assert [(i["stat"], i["kind"]) for i in result["issues"]] == [
        ("sensor.house_water", "water")
    ]
    assert "price" not in str(result)


async def test_card_looks_up_only_its_external_statistics(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Every card asks every minute: only shown external statistics are read."""
    calls: list[dict[str, Any]] = []

    async def fake_list(hass: HomeAssistant, **kwargs: Any) -> list[dict[str, Any]]:
        calls.append(kwargs)
        return [
            {
                "statistic_id": "portal:garden",
                "name": "Garden portal",
                "statistics_unit_of_measurement": "L",
                "has_sum": True,
            }
        ]

    monkeypatch.setattr(candidates_module, "async_list_statistic_ids", fake_list)
    hass.config.components.add("recorder")
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/card")
    assert response["success"]
    assert calls == []
    await energy_access.async_write(
        hass, {"device_consumption_water": [{"stat_consumption": "portal:garden"}]}
    )
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/card", kind="water")
    # By ID without a type: the recorder refuses both once its cache misses.
    assert calls == [{"statistic_ids": {"portal:garden"}}]
    assert response["result"]["devices"][0]["name"] == "Garden portal"


async def test_card_with_unsupported_energy_api(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """Without a supported energy API the card gets the translated error."""
    loaded_entry.runtime_data.supported = False
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/card")
    assert response["error"]["translation_key"] == "unsupported_energy_api"


async def test_card_errors(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """Unknown lists and periods are refused; without the entry nothing works."""
    for msg in ({"kind": "oil"}, {"period": "year"}):
        response = await send(hass_ws_client, hass, type=f"{DOMAIN}/card", **msg)
        assert response["error"]["code"] == "invalid_format"
    assert await hass.config_entries.async_unload(loaded_entry.entry_id)
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/card")
    assert response["error"]["translation_key"] == "not_loaded"


@pytest.mark.parametrize(
    "msg",
    [
        {"type": f"{DOMAIN}/get"},
        {"type": f"{DOMAIN}/backups"},
    ],
)
async def test_not_loaded(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    msg: dict[str, Any],
) -> None:
    """Commands fail while the entry is not loaded."""
    assert await hass.config_entries.async_unload(loaded_entry.entry_id)
    response = await send(hass_ws_client, hass, **msg)
    assert response["error"]["translation_key"] == "not_loaded"


async def test_unsupported(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """Commands refuse to work when the energy API does not fit."""
    loaded_entry.runtime_data.supported = False
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    assert response["error"]["translation_key"] == "unsupported_energy_api"


@pytest.mark.usefixtures("loaded_entry")
async def test_get_lists_power_candidates(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """The snapshot lists power-only sensors; nothing is a created helper."""
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    result = response["result"]
    assert [c["stat"] for c in result["power_candidates"]] == ["sensor.ups_power"]
    assert all(c["created_helper"] is False for c in result["candidates"])


@pytest.mark.usefixtures("loaded_entry")
async def test_save_sources(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """Sources are assigned and removed; grid prices stay."""
    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=[
            {
                "type": "assign_source",
                "role": "import",
                "stat": "sensor.attic_energy",
                "replace": "sensor.grid_import",
            },
            {"type": "unassign_source", "stat": "sensor.solar_energy"},
            {
                "type": "assign_source",
                "role": "battery",
                "stat": "sensor.printer_energy",
                "stat_to": "sensor.grid_import",
            },
        ],
    )
    assert response["success"], response
    sources = (await energy_access.async_get_prefs(hass))["energy_sources"]
    grid = sources[0]
    assert grid["stat_energy_from"] == "sensor.attic_energy"
    assert grid["number_energy_price"] == 0.3
    assert grid["number_energy_price_export"] == 0.08
    assert [s["type"] for s in sources] == ["grid", "battery", "battery"]
    assert sources[2]["stat_energy_to"] == "sensor.grid_import"
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/backups")
    (backup,) = response["result"]["backups"]
    assert backup["summary"] == {"source_added": 3, "source_removed": 2}


@pytest.mark.usefixtures("loaded_entry")
async def test_sensor_cannot_be_source_twice(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """A statistic used by two sources is refused."""
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=await current_hash(hass_ws_client, hass),
        changes=[
            {
                "type": "assign_source",
                "role": "production",
                "stat": "sensor.grid_export",
            },
        ],
    )
    assert response["error"]["translation_key"] == "invalid_changes"
    issues = response["error"]["translation_placeholders"]["issues"]
    assert "duplicate_source" in issues


@pytest.mark.usefixtures("loaded_entry")
async def test_unassign_unknown_source(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """Removing a statistic that is no source fails."""
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/validate",
        base_hash=await current_hash(hass_ws_client, hass),
        changes=[{"type": "unassign_source", "stat": "sensor.nope"}],
    )
    assert response["error"]["translation_key"] == "unknown_source"


async def test_create_integral(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """A real integral helper is created and remembered."""
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/create_integral",
        power_entity_id="sensor.ups_power",
        name=" UPS energy ",
    )
    assert response["success"], response
    entity_id = response["result"]["entity_id"]
    assert response["result"]["stat_rate"] == "sensor.ups_power"
    entries = hass.config_entries.async_entries("integration")
    helper = next(e for e in entries if e.options.get("source") == "sensor.ups_power")
    assert helper.title == "UPS energy"
    assert helper.options["method"] == "left"
    assert helper.options["unit_prefix"] == "k"
    assert loaded_entry.runtime_data.helpers.entries() == [helper.entry_id]
    await hass.async_block_till_done()
    assert hass.states.get(entity_id) is not None

    # The power sensor is no longer offered; the new meter is labelled.
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    result = response["result"]
    assert result["power_candidates"] == []
    created = [c for c in result["candidates"] if c["stat"] == entity_id]
    assert all(c["created_helper"] for c in created)


async def test_create_water_meter(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """A flow sensor gets an integral helper in litres, shown as water."""
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    assert [c["stat"] for c in response["result"]["flow_candidates"]] == [
        "sensor.tap_flow"
    ]
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/create_integral",
        power_entity_id="sensor.tap_flow",
        name="Tap water",
    )
    assert response["success"], response
    result = response["result"]
    assert result["kind"] == "water"
    assert result["stat_rate"] == "sensor.tap_flow"
    entries = hass.config_entries.async_entries("integration")
    helper = next(e for e in entries if e.options.get("source") == "sensor.tap_flow")
    assert helper.options["unit_time"] == "min"
    assert "unit_prefix" not in helper.options
    entity = er.async_get(hass).async_get(result["entity_id"])
    assert entity is not None
    assert entity.device_class == "water"
    assert loaded_entry.runtime_data.helpers.entries() == [helper.entry_id]
    # Once the flow changes, the meter counts litres and reads as water.
    hass.states.async_set(
        "sensor.tap_flow",
        "6",
        {"device_class": "volume_flow_rate", "unit_of_measurement": "L/min"},
        force_update=True,
    )
    await hass.async_block_till_done()
    state = hass.states.get(result["entity_id"])
    assert state is not None
    assert state.attributes.get("device_class") == "water"
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    assert response["result"]["flow_candidates"] == []
    # An electricity meter keeps the kind electricity.
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/create_integral",
        power_entity_id="sensor.ups_power",
        name="UPS energy",
    )
    assert response["result"]["kind"] == "electricity"


async def test_integral_of_a_kw_sensor_counts_kwh(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """0.5 kW for an hour is 0.5 kWh, with three decimals, not whole kWh."""
    attributes = {
        "device_class": "power",
        "unit_of_measurement": "kW",
        "state_class": "measurement",
    }
    freezer.move_to("2026-11-23 10:00:00+00:00")
    hass.states.async_set("sensor.heat_pump_power", "0.5", attributes)
    entry_id, entity_id = await integral_module.async_create_integral(
        hass, "sensor.heat_pump_power", "Heat pump energy"
    )
    await hass.async_block_till_done()
    entry = hass.config_entries.async_get_entry(entry_id)
    assert entry is not None
    assert "unit_prefix" not in entry.options
    freezer.tick(timedelta(hours=1))
    hass.states.async_set(
        "sensor.heat_pump_power", "0.5", attributes, force_update=True
    )
    await hass.async_block_till_done()
    state = hass.states.get(entity_id)
    assert state is not None
    assert state.attributes["unit_of_measurement"] == "kWh"
    assert float(state.state) == pytest.approx(0.5, abs=0.01)


async def test_water_meter_needs_a_flow_unit(hass: HomeAssistant) -> None:
    """A flow in a unit without matching water unit is refused."""
    hass.states.async_set("sensor.drip_flow", "1", {"unit_of_measurement": "mL/s"})
    with pytest.raises(HomeAssistantError) as err:
        await integral_module.async_create_integral(
            hass, "sensor.drip_flow", "Drip", DeviceKind.WATER
        )
    assert err.value.translation_key == "integral_failed"


@pytest.mark.usefixtures("loaded_entry")
@pytest.mark.parametrize(
    "power",
    ["sensor.poe_power", "sensor.printer_power", "sensor.nope", "sensor.drip_flow"],
)
async def test_create_integral_refuses_other_sensors(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator, power: str
) -> None:
    """Integrated, metered and unknown sensors are refused."""
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/create_integral",
        power_entity_id=power,
        name="x",
    )
    assert response["error"]["translation_key"] == "not_a_power_candidate"
    assert response["error"]["translation_placeholders"] == {"entity_id": power}


@pytest.mark.usefixtures("loaded_entry")
async def test_create_integral_has_no_source_path(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """The integral of a solar source's power is gone: `of_source` is refused."""
    before = len(hass.config_entries.async_entries("integration"))
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/create_integral",
        power_entity_id="sensor.ups_power",
        name="x",
        of_source=True,
    )
    assert response["error"]["code"] == "invalid_format"
    assert len(hass.config_entries.async_entries("integration")) == before


@pytest.mark.usefixtures("loaded_entry")
async def test_create_integral_flow_failure(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A flow that does not create an entry is reported."""

    async def no_entry(flow_id: str, user_input: Any) -> dict[str, Any]:
        return {"type": FlowResultType.FORM}

    monkeypatch.setattr(hass.config_entries.flow, "async_configure", no_entry)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/create_integral",
        power_entity_id="sensor.ups_power",
        name="",
    )
    assert response["error"]["translation_key"] == "integral_failed"


async def test_create_integral_without_entity(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """An entry without entity is reported and not remembered."""
    monkeypatch.setattr(
        integral_module.er,
        "async_entries_for_config_entry",
        lambda registry, entry_id: [],
    )
    before = hass.config_entries.async_entries("integration")
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/create_integral",
        power_entity_id="sensor.ups_power",
        name="x",
    )
    assert response["error"]["translation_key"] == "integral_failed"
    assert loaded_entry.runtime_data.helpers.entries() == []
    # The helper entry is removed again, so a retry does not meet it.
    assert hass.config_entries.async_entries("integration") == before


@pytest.fixture
def energy_values(monkeypatch: pytest.MonkeyPatch) -> dict[str, float | None]:
    """Fake the energy per statistic returned for any period."""
    values: dict[str, float | None] = {
        "sensor.main_energy": 10.0,
        "sensor.kitchen_energy": 8.0,
        "sensor.coffee_energy": 9.0,
        "sensor.grinder_energy": 1.0,
        "sensor.garage_energy": None,
        "sensor.grid_import": 12.0,
    }
    calls: list[Any] = []

    async def fake(
        hass: HomeAssistant,
        stats: list[str],
        period: str,
        now: Any,
        volume_unit: str | None = None,
    ) -> dict[str, float | None]:
        calls.append((stats, period, volume_unit))
        return {stat: values.get(stat) for stat in stats}

    async def recent(hass: HomeAssistant, stats: list[str]) -> dict[str, Any]:
        return dict.fromkeys(stats, dt_util.utcnow())

    monkeypatch.setattr(websocket_module, "async_energy", fake)
    monkeypatch.setattr(websocket_module, "async_last_ends", recent)
    values["_calls"] = calls  # type: ignore[assignment]
    return values


@pytest.mark.usefixtures("loaded_entry")
async def test_energy(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    energy_values: dict[str, Any],
) -> None:
    """Energy, untracked energy and warnings of the saved tree."""
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/energy", period="week")
    assert response["success"], response
    result = response["result"]
    assert result["period"] == "week"
    assert result["start"] < result["end"]
    assert result["energy"]["sensor.main_energy"] == 10.0
    assert result["energy"]["sensor.grid_import"] == 12.0
    assert result["energy"]["sensor.battery_in"] is None
    assert result["untracked"] == {
        "sensor.main_energy": 2.0,
        "sensor.kitchen_energy": -1.0,
        "sensor.coffee_energy": 8.0,
    }
    # The kitchen's coffee machine used more than the kitchen itself.
    assert result["issues"] == [
        {
            "code": "children_exceed_parent",
            "severity": "warning",
            "stat": "sensor.kitchen_energy",
            "details": {"parent": 8.0, "children": 9.0, "excess": 1.0},
            "kind": "electricity",
        }
    ]
    assert result["water_unit"] == "L"
    stats, period, _ = energy_values["_calls"][0]
    assert period == "week"
    assert stats[:5] == [
        "sensor.main_energy",
        "sensor.kitchen_energy",
        "sensor.coffee_energy",
        "sensor.grinder_energy",
        "sensor.garage_energy",
    ]
    assert "sensor.solar_energy" in stats


@pytest.mark.usefixtures("loaded_entry")
async def test_energy_of_gas_in_its_volume_unit(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    energy_values: dict[str, Any],
) -> None:
    """Gas meters are asked for in m³ apart from the rest; Home ignores gas."""
    await energy_access.async_write(
        hass,
        {
            "energy_sources": [
                *ENERGY_PREFS["energy_sources"],
                {"type": "gas", "stat_energy_from": "sensor.gas_meter"},
            ]
        },
    )
    energy_values["sensor.gas_meter"] = 3.5
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/energy", period="week")
    result = response["result"]
    assert result["gas_unit"] == "m³"
    assert result["energy"]["sensor.gas_meter"] == 3.5
    calls = energy_values["_calls"]
    assert "sensor.gas_meter" not in calls[0][0]
    assert calls[1] == (["sensor.gas_meter"], "week", "m³")


@pytest.mark.usefixtures("loaded_entry")
async def test_energy_of_water_devices(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    energy_values: dict[str, Any],
) -> None:
    """Water devices get untracked values and their own warning limit (10 L)."""
    await energy_access.async_write(
        hass,
        {
            "device_consumption_water": [
                {"stat_consumption": "sensor.house_water"},
                {
                    "stat_consumption": "sensor.garden_water",
                    "included_in_stat": "sensor.house_water",
                },
                {"stat_consumption": "sensor.shed_water"},
                {
                    "stat_consumption": "sensor.hose_water",
                    "included_in_stat": "sensor.shed_water",
                },
            ]
        },
    )
    energy_values.update(
        {
            # 8 L more than the house: below the limit of 10 L.
            "sensor.house_water": 100.0,
            "sensor.garden_water": 108.0,
            # 12 L more than the shed: a warning.
            "sensor.shed_water": 100.0,
            "sensor.hose_water": 112.0,
        }
    )
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/energy", period="week")
    result = response["result"]
    assert result["untracked"]["sensor.house_water"] == -8.0
    assert result["untracked"]["sensor.shed_water"] == -12.0
    assert [(i["stat"], i["kind"]) for i in result["issues"]] == [
        ("sensor.kitchen_energy", "electricity"),
        ("sensor.shed_water", "water"),
    ]


@pytest.mark.usefixtures("loaded_entry")
async def test_energy_of_a_draft(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    energy_values: dict[str, Any],
) -> None:
    """With a draft, the tree of the draft is used."""
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/energy",
        period="today",
        base_hash=await current_hash(hass_ws_client, hass),
        changes=[{"type": "move", "stat": "sensor.coffee_energy", "parent": None}],
    )
    result = response["result"]
    assert result["issues"] == []
    assert "sensor.kitchen_energy" not in result["untracked"]
    assert result["untracked"]["sensor.coffee_energy"] == 8.0


@pytest.mark.usefixtures("loaded_entry")
async def test_energy_errors(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """Unknown periods and a draft without hash are refused; conflicts too."""
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/energy", period="year")
    assert response["error"]["code"] == "invalid_format"
    response = await send(
        hass_ws_client, hass, type=f"{DOMAIN}/energy", period="today", changes=[]
    )
    assert response["error"]["code"] == "invalid_format"
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/energy",
        period="today",
        base_hash="old",
        changes=[],
    )
    assert response["error"]["translation_key"] == "conflict"


@pytest.mark.usefixtures("loaded_entry")
async def test_export_current_and_backup(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """The current settings and every backup can be exported."""
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/export")
    document = response["result"]
    assert document["format"] == "energy_flow_mapper"
    assert document["source"] == "current"
    assert dt_util.parse_datetime(document["exported"]) is not None
    assert document["data"] == {
        "energy_sources": as_stored(ENERGY_PREFS)["energy_sources"],
        "device_consumption": ENERGY_PREFS["device_consumption"],
        "device_consumption_water": [],
        **({"device_consumption_gas": []} if HA_GAS_DEVICES else {}),
        # Gas groups only from 2026.12 on (0.11 can read older exports).
        "groups": {
            "electricity": [],
            "water": [],
            **({"gas": []} if HA_GAS_DEVICES else {}),
        },
    }

    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=[{"type": "remove", "stat": "sensor.garage_energy"}],
    )
    backup_id = response["result"]["backup_id"]
    response = await send(
        hass_ws_client, hass, type=f"{DOMAIN}/export", backup_id=backup_id
    )
    document = response["result"]
    assert document["source"] == "backup"
    assert document["backup"]["id"] == backup_id
    assert document["data"] == {
        "device_consumption": ENERGY_PREFS["device_consumption"]
    }

    response = await send(
        hass_ws_client, hass, type=f"{DOMAIN}/export", backup_id="nope"
    )
    assert response["error"]["translation_key"] == "backup_not_found"


@pytest.mark.usefixtures("loaded_entry")
async def test_import_round_trip(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """An export brings back the exported state, with a check and a backup first."""
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/export")
    document = response["result"]

    base_hash = await current_hash(hass_ws_client, hass)
    await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=[
            {"type": "remove", "stat": "sensor.garage_energy"},
            {"type": "unassign_source", "stat": "sensor.solar_energy"},
        ],
    )
    changed_hash = await current_hash(hass_ws_client, hass)

    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/import_check",
        base_hash=changed_hash,
        document=document,
    )
    result = response["result"]
    assert result["valid"] is True
    assert result["changed"] is True
    assert result["rejected"] is None
    assert {entry["type"] for entry in result["diff"]} == {"added", "source_added"}
    assert await current_hash(hass_ws_client, hass) == changed_hash

    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/import",
        base_hash=changed_hash,
        document=document,
    )
    assert response["success"], response
    assert response["result"]["backup_id"]
    assert response["result"]["rest_failed"] == []
    assert await energy_access.async_get_prefs(hass) == as_stored(ENERGY_PREFS)
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/backups")
    assert response["result"]["backups"][0]["summary"] == {"imported": 1}

    # Importing the same file again changes nothing and makes no backup.
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/import_check",
        base_hash=base_hash,
        document=document,
    )
    assert response["result"]["changed"] is False
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/import",
        base_hash=base_hash,
        document=document,
    )
    assert response["result"] == {"hash": base_hash, "backup_id": None}


CYCLE_DOCUMENT = {
    "format": "energy_flow_mapper",
    "version": 1,
    "data": {
        "device_consumption": [
            {"stat_consumption": "sensor.main_energy", "included_in_stat": "sensor.b"},
            {"stat_consumption": "sensor.b", "included_in_stat": "sensor.main_energy"},
        ]
    },
}


@pytest.mark.usefixtures("loaded_entry")
@pytest.mark.parametrize(
    ("document", "translation_key"),
    [
        ({"format": "something else"}, "invalid_import"),
        (CYCLE_DOCUMENT, "invalid_changes"),
        (
            {
                "format": "energy_flow_mapper",
                "version": 1,
                "data": {"device_consumption": [{"name": "no statistic"}]},
            },
            "rejected_by_home_assistant",
        ),
    ],
)
async def test_import_refused(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    document: dict[str, Any],
    translation_key: str,
) -> None:
    """Wrong files and files with errors in the hierarchy are not written."""
    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/import",
        base_hash=base_hash,
        document=document,
    )
    assert response["error"]["translation_key"] == translation_key
    assert await energy_access.async_get_prefs(hass) == as_stored(ENERGY_PREFS)
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/backups")
    assert response["result"]["backups"] == []


@pytest.mark.usefixtures("loaded_entry")
async def test_import_check_reports_problems(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """The check lists hierarchy errors, what HA rejects and wrong files."""
    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/import_check",
        base_hash=base_hash,
        document=CYCLE_DOCUMENT,
    )
    result = response["result"]
    assert result["valid"] is False
    assert {issue["code"] for issue in result["issues"]} >= {"cycle"}

    rejected = {
        "format": "energy_flow_mapper",
        "version": 1,
        "data": {"device_consumption": [{"name": "no statistic"}]},
    }
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/import_check",
        base_hash=base_hash,
        document=rejected,
    )
    result = response["result"]
    assert result["valid"] is False
    assert result["rejected"]
    # Malformed lists are not checked or described as a hierarchy.
    assert result["issues"] == []
    assert result["diff"] == []

    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/import_check",
        base_hash=base_hash,
        document={"format": "energy_flow_mapper", "version": 9, "data": {}},
    )
    assert response["error"]["translation_key"] == "invalid_import"

    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/import_check",
        base_hash="outdated",
        document=CYCLE_DOCUMENT,
    )
    assert response["error"]["translation_key"] == "conflict"


# --- home meter ---------------------------------------------------------------

HOME_SOURCE: dict[str, Any] = {
    "type": "home",
    "stat_energy_to": "sensor.attic_energy",
    "stat_rate": "sensor.attic_power",
}


def with_home(prefs: dict[str, Any]) -> dict[str, Any]:
    return {**prefs, "energy_sources": [*prefs["energy_sources"], HOME_SOURCE]}


@pytest.fixture
def home_supported(monkeypatch: pytest.MonkeyPatch) -> None:
    """Act as a release with the home meter, whose schema accepts it."""
    if energy_access.home_supported():
        return
    monkeypatch.setattr(energy_access, "home_supported", lambda: True)
    monkeypatch.setattr(energy_access, "validate", dict)


@pytest.mark.usefixtures("loaded_entry")
async def test_get_and_card_report_home_support(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Panel and card learn whether the home meter can be used."""
    for supported in (False, True):
        monkeypatch.setattr(energy_access, "home_supported", lambda s=supported: s)
        get = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
        card = await send(hass_ws_client, hass, type=f"{DOMAIN}/card")
        assert get["result"]["home_supported"] is supported
        assert card["result"]["home_supported"] is supported


@pytest.mark.parametrize("energy_prefs", [with_home(ENERGY_PREFS)])
@pytest.mark.usefixtures("loaded_entry")
async def test_energy_with_home_meter(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    energy_values: dict[str, Any],
) -> None:
    """Home is measured; untracked and the warning at the top level."""
    energy_values |= {"sensor.attic_energy": 20.0, "sensor.garage_energy": 1.0}
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/energy", period="week")
    result = response["result"]
    assert result["home"] == {
        "value": 20.0,
        "basis": "measured",
        "stale": None,
        "untracked": 9.0,
    }
    assert result["untracked"]["home"] == 9.0
    assert "devices_exceed_home" not in str(result["issues"])
    energy_values["sensor.attic_energy"] = 9.0
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/energy", period="week")
    result = response["result"]
    assert result["home"]["untracked"] == -2.0
    assert {
        "code": "devices_exceed_home",
        "severity": "warning",
        "stat": "home",
        "details": {"home": 9.0, "devices": 11.0, "excess": 2.0},
        "kind": "electricity",
    } in result["issues"]
    card = await send(hass_ws_client, hass, type=f"{DOMAIN}/card", period="week")
    assert card["result"]["home"]["value"] == 9.0
    home_row = card["result"]["sources"][-1]
    assert (home_row["role"], home_row["stat"]) == ("home", "sensor.attic_energy")
    # Home now needs the home meter's power sensor; other sources do not get one.
    assert home_row["stat_rate"] == "sensor.attic_power"
    assert all("stat_rate" not in s for s in card["result"]["sources"][:-1])


@pytest.mark.usefixtures("loaded_entry")
async def test_energy_calculates_home(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    energy_values: dict[str, Any],
) -> None:
    """Without a home meter, Home is calculated from the sources."""
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/energy", period="week")
    home = response["result"]["home"]
    assert home == {"value": None, "basis": None, "stale": None, "untracked": None}
    assert "home" not in response["result"]["untracked"]
    energy_values |= {
        "sensor.grid_export": 2.0,
        "sensor.solar_energy": 3.0,
        "sensor.battery_out": 1.0,
        "sensor.battery_in": 0.5,
        "sensor.garage_energy": 1.0,
    }
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/energy", period="week")
    assert response["result"]["home"] == {
        "value": 13.5,
        "basis": "calculated",
        "stale": None,
        "untracked": 2.5,
    }


@pytest.mark.parametrize("energy_prefs", [with_home(ENERGY_PREFS)])
@pytest.mark.usefixtures("loaded_entry")
async def test_energy_with_late_home_meter(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    energy_values: dict[str, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A home meter whose data is hours behind gives no home value."""
    energy_values |= {"sensor.attic_energy": 9.0, "sensor.garage_energy": 1.0}

    async def late(hass: HomeAssistant, stats: list[str]) -> dict[str, Any]:
        return dict.fromkeys(stats, dt_util.utcnow() - timedelta(hours=3))

    monkeypatch.setattr(websocket_module, "async_last_ends", late)
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/energy", period="today")
    result = response["result"]
    assert result["home"] == {
        "value": None,
        "basis": None,
        "stale": "sensor.attic_energy",
        "untracked": None,
    }
    assert "devices_exceed_home" not in str(result["issues"])


@pytest.mark.usefixtures("loaded_entry")
async def test_water_card_has_no_home(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    energy_values: dict[str, Any],
) -> None:
    """Home consumption is about electricity only."""
    response = await send(
        hass_ws_client, hass, type=f"{DOMAIN}/card", kind="water", period="week"
    )
    assert "home" not in response["result"]


@pytest.mark.usefixtures("loaded_entry")
@pytest.mark.parametrize(
    "change",
    [
        {"type": "assign_source", "role": "home", "stat": "sensor.attic_energy"},
        {"type": "use_as_home_meter", "stat": "sensor.main_energy"},
    ],
)
async def test_home_meter_refused_without_support(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    monkeypatch: pytest.MonkeyPatch,
    change: dict[str, Any],
) -> None:
    """Releases before 2026.11 have no home meter: nothing is changed."""
    monkeypatch.setattr(energy_access, "home_supported", lambda: False)
    for command in ("validate", "save"):
        response = await send(
            hass_ws_client,
            hass,
            type=f"{DOMAIN}/{command}",
            base_hash=await current_hash(hass_ws_client, hass),
            changes=[change],
        )
        assert response["error"]["translation_key"] == "home_not_supported"
    assert await energy_access.async_get_prefs(hass) == as_stored(ENERGY_PREFS)


@pytest.mark.usefixtures("loaded_entry", "home_supported")
async def test_use_device_as_home_meter(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """A device becomes the home meter; its children move up a level."""
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=await current_hash(hass_ws_client, hass),
        changes=[{"type": "use_as_home_meter", "stat": "sensor.main_energy"}],
    )
    assert response["success"], response
    prefs = await energy_access.async_get_prefs(hass)
    assert prefs["energy_sources"][-1] == {
        "type": "home",
        "stat_energy_to": "sensor.main_energy",
        "stat_rate": "sensor.main_power",
        "name": "Main",
    }
    devices = device_list(prefs)
    assert "sensor.main_energy" not in devices
    assert "included_in_stat" not in devices["sensor.kitchen_energy"]
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/validate",
        base_hash=await current_hash(hass_ws_client, hass),
        changes=[{"type": "use_as_home_meter", "stat": "sensor.kitchen_energy"}],
    )
    assert response["error"]["translation_key"] == "home_exists"


SHARED_HOME: dict[str, Any] = {
    **ENERGY_PREFS,
    "energy_sources": [
        *ENERGY_PREFS["energy_sources"],
        {"type": "home", "stat_energy_to": "sensor.grid_import"},
    ],
}


@pytest.mark.parametrize("energy_prefs", [SHARED_HOME])
@pytest.mark.usefixtures("loaded_entry", "home_supported")
@pytest.mark.parametrize(
    ("role", "left"),
    [
        ("home", ["grid", "solar", "battery"]),
        ("import", ["grid", "solar", "battery", "home"]),
        (None, ["grid", "solar", "battery", "home"]),
    ],
)
async def test_unassign_home_meter_shared_with_the_grid(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    role: str | None,
    left: list[str],
) -> None:
    """The role decides whether the home meter or the grid import goes."""
    change = {"type": "unassign_source", "stat": "sensor.grid_import"}
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=await current_hash(hass_ws_client, hass),
        changes=[change if role is None else change | {"role": role}],
    )
    assert response["success"], response
    sources = (await energy_access.async_get_prefs(hass))["energy_sources"]
    assert [s["type"] for s in sources] == left
    grid = sources[0]
    assert grid["number_energy_price"] == 0.3
    assert grid["stat_energy_from"] == (
        "sensor.grid_import" if role == "home" else None
    )


@pytest.mark.usefixtures("loaded_entry")
async def test_unassign_with_unknown_role_is_refused(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash="x",
        changes=[
            {"type": "unassign_source", "stat": "sensor.grid_import", "role": "x"}
        ],
    )
    assert response["error"]["code"] == "invalid_format"


@pytest.mark.parametrize("energy_prefs", [with_home(ENERGY_PREFS)])
@pytest.mark.usefixtures("loaded_entry")
async def test_home_meter_without_value(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    energy_values: dict[str, Any],
) -> None:
    """An entity home meter without a value is not late when its data is recent."""
    energy_values |= {"sensor.attic_energy": None, "sensor.garage_energy": 1.0}
    for period in ("today", "week"):
        response = await send(
            hass_ws_client, hass, type=f"{DOMAIN}/energy", period=period
        )
        assert response["result"]["home"] == {
            "value": None,
            "basis": None,
            "stale": None,
            "untracked": None,
        }


EXTERNAL_HOME = {
    **ENERGY_PREFS,
    "energy_sources": [
        *ENERGY_PREFS["energy_sources"],
        {"type": "home", "stat_energy_to": "utility:home"},
    ],
}


@pytest.mark.parametrize("energy_prefs", [EXTERNAL_HOME])
@pytest.mark.usefixtures("loaded_entry")
async def test_external_home_meter_without_value(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    energy_values: dict[str, Any],
) -> None:
    """An external home meter has no 5-minute data: too late for today."""
    energy_values["utility:home"] = None
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/energy", period="today")
    assert response["result"]["home"]["stale"] == "utility:home"
    # In a longer period it is late only if its statistics end too early.
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/energy", period="week")
    assert response["result"]["home"]["stale"] is None


@pytest.mark.parametrize("energy_prefs", [with_home(ENERGY_PREFS)])
@pytest.mark.usefixtures("loaded_entry")
async def test_home_meter_without_any_data_is_stale(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    energy_values: dict[str, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A home meter whose statistics have no data at all is late for today."""
    energy_values["sensor.attic_energy"] = None

    async def none(hass: HomeAssistant, stats: list[str]) -> dict[str, Any]:
        return dict.fromkeys(stats)

    monkeypatch.setattr(websocket_module, "async_last_ends", none)
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/energy", period="today")
    assert response["result"]["home"]["stale"] == "sensor.attic_energy"


@pytest.mark.usefixtures("loaded_entry")
async def test_home_meter_restore_and_import_refused_without_support(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A backup or file with a home meter says why it cannot be used."""
    monkeypatch.setattr(energy_access, "home_supported", lambda: False)
    data = {"energy_sources": with_home(ENERGY_PREFS)["energy_sources"]}
    backup_id = await loaded_entry.runtime_data.backups.async_add(data, None, None, {})
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/restore",
        backup_id=backup_id,
        base_hash=await current_hash(hass_ws_client, hass),
    )
    assert response["error"]["translation_key"] == "home_not_supported"
    document = {
        "format": "energy_flow_mapper",
        "version": 1,
        "exported": "2026-11-04T12:00:00+00:00",
        "source": "current",
        "data": data,
    }
    for command in ("import_check", "import"):
        response = await send(
            hass_ws_client,
            hass,
            type=f"{DOMAIN}/{command}",
            base_hash=await current_hash(hass_ws_client, hass),
            document=document,
        )
        assert response["error"]["translation_key"] == "home_not_supported"
    assert await energy_access.async_get_prefs(hass) == as_stored(ENERGY_PREFS)


@pytest.mark.usefixtures("loaded_entry")
async def test_ignore_and_clear_suggestions(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """Ignored suggestions are stored for every admin; unknown devices refused."""
    pair = {
        "kind": "electricity",
        "stat": "sensor.garage_energy",
        "parent": "sensor.main_energy",
    }
    response = await send(
        hass_ws_client, hass, type=f"{DOMAIN}/ignore_suggestion", **pair
    )
    assert response["success"]
    assert response["result"] == {"ignored": [pair]}

    response = await send(
        hass_ws_client, hass, type=f"{DOMAIN}/clear_suggestions", kind="water"
    )
    assert response["result"] == {"ignored": [pair]}

    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/clear_suggestions")
    assert response["result"] == {"ignored": []}


@pytest.mark.usefixtures("loaded_entry")
async def test_dismiss_hint_and_clear(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """Dismissed hints come back with `get`; clearing shows them again."""
    hint = {
        "code": "power_available",
        "kind": "electricity",
        "stat": "sensor.garage_energy",
    }
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/dismiss_hint", **hint)
    assert response["result"] == {"dismissed": [hint]}
    with_role = {**hint, "role": "home"}
    response = await send(
        hass_ws_client, hass, type=f"{DOMAIN}/dismiss_hint", role="home", **hint
    )
    assert response["result"] == {"dismissed": [hint, with_role]}
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    assert response["result"]["dismissed_hints"] == [hint, with_role]

    # A source's statistic counts as known, an unknown one is dropped.
    source_hint = {
        "code": "daily_reset",
        "kind": "electricity",
        "stat": "sensor.grid_import",
    }
    response = await send(
        hass_ws_client, hass, type=f"{DOMAIN}/dismiss_hint", **source_hint
    )
    assert response["result"] == {"dismissed": [hint, with_role, source_hint]}
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/dismiss_hint",
        code="daily_reset",
        kind="electricity",
        stat="sensor.gone",
    )
    assert response["result"] == {"dismissed": [hint, with_role, source_hint]}

    # A safety-net hint is dismissed for its event (hour or day) only.
    gross = {
        "code": "gross_off",
        "kind": "electricity",
        "stat": "sensor.garage_energy",
        "hour": dt_util.now().replace(minute=0, second=0, microsecond=0).isoformat(),
    }
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/dismiss_hint", **gross)
    assert response["result"] == {"dismissed": [hint, with_role, source_hint, gross]}
    day = {
        "code": "solar_term_high",
        "kind": "electricity",
        "stat": "sensor.garage_energy",
        "day": dt_util.now().date().isoformat(),
    }
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/dismiss_hint", **day)
    assert response["result"]["dismissed"][-1] == day

    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/clear_suggestions")
    assert response["result"] == {"ignored": []}
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    assert response["result"]["dismissed_hints"] == []


@pytest.mark.usefixtures("loaded_entry")
@pytest.mark.parametrize(
    "event",
    [
        {"hour": "2026-11-24T10:00:00"},
        {"hour": "soon"},
        {"day": "2026-11-24T10:00:00+00:00"},
        {"day": "soon"},
    ],
)
async def test_dismiss_hint_refuses_a_bad_event(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator, event: dict[str, str]
) -> None:
    """An hour needs its time zone and a day is a date; later calls still work."""
    bad = {
        "code": "gross_off",
        "kind": "electricity",
        "stat": "sensor.garage_energy",
        **event,
    }
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/dismiss_hint", **bad)
    assert not response["success"]
    assert response["error"]["code"] == "invalid_format"
    good = {
        "code": "power_available",
        "kind": "electricity",
        "stat": "sensor.garage_energy",
    }
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/dismiss_hint", **good)
    assert response["result"] == {"dismissed": [good]}
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/ignore_suggestion",
        kind="electricity",
        stat="sensor.garage_energy",
        parent="sensor.main_energy",
    )
    assert response["success"], response


@pytest.mark.usefixtures("loaded_entry")
async def test_dismiss_hint_of_gas_source_and_clear_gas(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """A gas source's hint can be dismissed; clearing the gas tab brings it back."""
    await energy_access.async_write(
        hass,
        {
            "energy_sources": [
                *ENERGY_PREFS["energy_sources"],
                {"type": "gas", "stat_energy_from": "sensor.gas_meter"},
            ]
        },
    )
    gas = {"code": "power_available", "kind": "gas", "stat": "sensor.gas_meter"}
    garage = {
        "code": "power_available",
        "kind": "electricity",
        "stat": "sensor.garage_energy",
    }
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/dismiss_hint", **gas)
    assert response["result"] == {"dismissed": [gas]}
    await send(hass_ws_client, hass, type=f"{DOMAIN}/dismiss_hint", **garage)

    response = await send(
        hass_ws_client, hass, type=f"{DOMAIN}/clear_suggestions", kind="gas"
    )
    assert response["success"]
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    assert response["result"]["dismissed_hints"] == [garage]


@pytest.mark.usefixtures("loaded_entry")
async def test_ignore_suggestion_of_unknown_device_is_dropped(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/ignore_suggestion",
        kind="water",
        stat="sensor.gone",
        parent="sensor.main_energy",
    )
    assert response["success"]
    assert response["result"] == {"ignored": []}


def _validation() -> dict[str, Any]:
    """HA's check: a grid price unit, a missing price sensor, two device issues."""

    def issue(kind: str, *entities: tuple[str, Any]) -> dict[str, Any]:
        return {
            "type": kind,
            "affected_entities": [list(e) for e in entities],
            "translation_placeholders": None,
        }

    return {
        "energy_sources": [
            [
                issue(
                    "entity_unexpected_unit_energy_price", ("sensor.grid_import", "x")
                ),
                issue("entity_unavailable", ("sensor.grid_price", None)),
            ],
            [],
            [],
        ],
        "device_consumption": [
            [
                issue("entity_unavailable", ("sensor.main_energy", "unavailable")),
                issue("entity_unavailable", ("sensor.main_power", "unavailable")),
            ],
            [],
            [],
            [],
            [],
        ],
        "device_consumption_water": [],
    }


@pytest.mark.usefixtures("loaded_entry")
async def test_get_returns_ha_issues_child_pairs_ignored(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    with patch.object(energy_access, "async_validation", return_value=_validation()):
        response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    result = response["result"]
    assert [(i["stat"], i["type"]) for i in result["ha_issues"]] == [
        ("sensor.grid_import", "entity_unexpected_unit_energy_price"),
        ("sensor.grid_import", "entity_unavailable"),
        ("sensor.main_energy", "entity_unavailable"),
    ]
    # The device and its power sensor share one message.
    assert result["ha_issues"][-1]["entities"] == [
        ["sensor.main_energy", "unavailable"],
        ["sensor.main_power", "unavailable"],
    ]
    assert result["child_pairs"] == []
    assert result["ignored_suggestions"] == []


@pytest.mark.usefixtures("loaded_entry")
async def test_get_validation_failure_still_answers(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    with patch.object(energy_access, "async_validation", return_value=None):
        response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    assert response["success"]
    assert response["result"]["ha_issues"] == []


@pytest.mark.usefixtures("loaded_entry")
async def test_card_ha_issues_without_prices(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    hass_read_only_access_token: str,
) -> None:
    """The card gets device and power sensor messages, never price ones."""
    with patch.object(energy_access, "async_validation", return_value=_validation()):
        response = await send(
            hass_ws_client, hass, hass_read_only_access_token, type=f"{DOMAIN}/card"
        )
    assert [
        (i["stat"], [e[0] for e in i["entities"]])
        for i in response["result"]["ha_issues"]
    ] == [("sensor.main_energy", ["sensor.main_energy", "sensor.main_power"])]


@pytest.mark.usefixtures("loaded_entry")
async def test_card_validation_cached(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """Every card asks every minute; HA's check runs at most once a minute."""
    with patch.object(
        energy_access, "async_validation", return_value=_validation()
    ) as validation:
        for _ in range(3):
            await send(hass_ws_client, hass, type=f"{DOMAIN}/card")
    assert validation.call_count == 1


@pytest.mark.usefixtures("loaded_entry")
async def test_card_validation_cache_follows_the_settings(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """After a change of the energy settings the cards check again at once."""
    with patch.object(
        energy_access, "async_validation", return_value=_validation()
    ) as validation:
        await send(hass_ws_client, hass, type=f"{DOMAIN}/card")
        await energy_access.async_write(
            hass, {"device_consumption": ENERGY_PREFS["device_consumption"][1:]}
        )
        await send(hass_ws_client, hass, type=f"{DOMAIN}/card")
    assert validation.call_count == 2


@pytest.mark.usefixtures("loaded_entry")
async def test_card_shows_issues_of_a_source_power_sensor(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """The card uses the home meter's power sensor, so it shows its messages."""
    prefs = {
        "energy_sources": [
            {
                "type": "home",
                "stat_energy_to": "sensor.main_energy",
                "stat_rate": "sensor.main_power",
            }
        ],
        "device_consumption": [],
        "device_consumption_water": [],
    }
    validation = {
        "energy_sources": [
            [
                {
                    "type": "entity_unavailable",
                    "affected_entities": [["sensor.main_power", "unavailable"]],
                    "translation_placeholders": None,
                }
            ]
        ],
        "device_consumption": [],
        "device_consumption_water": [],
    }
    with (
        patch.object(energy_access, "async_get_prefs", return_value=prefs),
        patch.object(energy_access, "async_validation", return_value=validation),
    ):
        response = await send(hass_ws_client, hass, type=f"{DOMAIN}/card")
    assert [i["entities"] for i in response["result"]["ha_issues"]] == [
        [["sensor.main_power", "unavailable"]]
    ]


@pytest.mark.usefixtures("loaded_entry")
async def test_card_validation_runs_once_for_simultaneous_cards(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """Cards of one dashboard load together; HA's check runs once for them."""
    calls = 0

    async def slow(_hass: HomeAssistant) -> dict[str, Any]:
        nonlocal calls
        calls += 1
        await asyncio.sleep(0.05)
        return {
            "energy_sources": [],
            "device_consumption": [],
            "device_consumption_water": [],
        }

    client = await hass_ws_client(hass)
    with patch.object(energy_access, "async_validation", side_effect=slow):
        for _ in range(5):
            await client.send_json_auto_id({"type": f"{DOMAIN}/card"})
        for _ in range(5):
            assert (await client.receive_json())["success"]
    assert calls == 1


@pytest.mark.usefixtures("loaded_entry")
async def test_suggestion_for_a_free_meter(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """A free meter of a child device is suggested and can be ignored."""
    main_device = er.async_get(hass).async_get("sensor.main_energy").device_id
    devices = dr.async_get(hass)
    # A child device belongs to the config entry of its parent.
    entry_id = devices.async_get(main_device).config_entry_id
    outlet = devices.async_get_or_create_child(
        config_entry_id=entry_id,
        identifiers={("test", "outlet")},
        parent_device_id=main_device,
        name="Outlet",
    )
    _meter(hass, "sensor.outlet_energy", device_id=outlet.id)
    pair = {
        "kind": "electricity",
        "stat": "sensor.outlet_energy",
        "parent": "sensor.main_energy",
    }
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    assert response["result"]["child_pairs"] == [pair]

    response = await send(
        hass_ws_client, hass, type=f"{DOMAIN}/ignore_suggestion", **pair
    )
    assert response["result"] == {"ignored": [pair]}


# --- Groups ---------------------------------------------------------------

KITCHEN_GROUP = {
    "type": "create_group",
    "id": "g1",
    "name": "Kitchen stuff",
    "parent": "sensor.main_energy",
    "members": ["sensor.kitchen_energy"],
    "groups": [],
}


async def test_get_returns_cleaned_groups(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """The stored groups are cleaned against the energy settings."""
    await loaded_entry.runtime_data.groups.async_save(
        {
            "electricity": [
                {
                    "id": "g1",
                    "name": "Kitchen stuff",
                    "parent": "sensor.main_energy",
                    "group": None,
                    "members": ["sensor.kitchen_energy", "sensor.gone"],
                },
                {
                    "id": "g2",
                    "name": "Empty",
                    "parent": None,
                    "group": None,
                    "members": ["sensor.gone"],
                },
            ],
            "water": [],
        }
    )
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    assert response["result"]["groups"] == {
        "electricity": [
            {
                "id": "g1",
                "name": "Kitchen stuff",
                "parent": "sensor.main_energy",
                "group": None,
                "members": ["sensor.kitchen_energy"],
            }
        ],
        "water": [],
        "gas": [],
    }


@pytest.mark.usefixtures("loaded_entry")
async def test_hash_changes_when_only_groups_change(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """A draft kept while groups changed elsewhere is a conflict."""
    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=[KITCHEN_GROUP],
    )
    assert response["success"], response
    new_hash = await current_hash(hass_ws_client, hass)
    assert new_hash != base_hash
    assert response["result"]["hash"] == new_hash

    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/validate",
        base_hash=base_hash,
        changes=[],
    )
    assert response["error"]["translation_key"] == "conflict"


async def test_validate_group_changes(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """A draft with group changes is described and stores nothing."""
    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/validate",
        base_hash=base_hash,
        changes=[KITCHEN_GROUP],
    )
    result = response["result"]
    assert result["valid"]
    assert result["rejected"] is None
    assert [(e["type"], e["stat"]) for e in result["diff"]] == [
        ("group_created", "group:g1")
    ]
    assert loaded_entry.runtime_data.groups.groups()["electricity"] == []


async def test_save_groups_with_device_change(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    hass_storage: dict[str, Any],
) -> None:
    """Energy settings and groups are written together; one backup holds both."""
    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=[
            KITCHEN_GROUP,
            {"type": "rename", "stat": "sensor.garage_energy", "name": "Garage"},
        ],
    )
    assert response["success"], response
    result = response["result"]
    prefs = await energy_access.async_get_prefs(hass)
    assert device_list(prefs)["sensor.garage_energy"]["name"] == "Garage"
    groups = loaded_entry.runtime_data.groups.groups()
    assert [g["id"] for g in groups["electricity"]] == ["g1"]
    assert result["hash"] == await current_hash(hass_ws_client, hass)

    (stored,) = hass_storage[STORAGE_KEY]["data"]["backups"]
    assert stored["id"] == result["backup_id"]
    assert stored["data"] == {"device_consumption": ENERGY_PREFS["device_consumption"]}
    assert stored["groups"] == {"electricity": [], "water": [], "gas": []}
    assert stored["summary"] == {"renamed": 1, "group_created": 1}


async def test_save_only_groups(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    hass_storage: dict[str, Any],
) -> None:
    """A group-only save leaves the energy settings of Home Assistant alone."""
    base_hash = await current_hash(hass_ws_client, hass)
    with patch.object(energy_access, "async_write", AsyncMock()) as write:
        response = await send(
            hass_ws_client,
            hass,
            type=f"{DOMAIN}/save",
            base_hash=base_hash,
            changes=[KITCHEN_GROUP],
        )
    assert response["success"], response
    write.assert_not_awaited()
    result = response["result"]
    assert result["hash"] != base_hash
    assert result["hash"] == await current_hash(hass_ws_client, hass)
    (stored,) = hass_storage[STORAGE_KEY]["data"]["backups"]
    assert stored["id"] == result["backup_id"]
    assert stored["data"] == {}
    assert stored["groups"] == {"electricity": [], "water": [], "gas": []}
    assert len(loaded_entry.runtime_data.groups.groups()["electricity"]) == 1


async def test_save_rejected_by_ha_keeps_groups(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """If Home Assistant refuses the write, the groups are not saved."""
    base_hash = await current_hash(hass_ws_client, hass)
    with patch.object(
        energy_access, "async_write", AsyncMock(side_effect=HomeAssistantError("no"))
    ):
        response = await send(
            hass_ws_client,
            hass,
            type=f"{DOMAIN}/save",
            base_hash=base_hash,
            changes=[
                KITCHEN_GROUP,
                {"type": "rename", "stat": "sensor.garage_energy", "name": "Garage"},
            ],
        )
    assert not response["success"]
    assert loaded_entry.runtime_data.groups.groups()["electricity"] == []


@pytest.mark.usefixtures("loaded_entry")
async def test_group_change_error_is_translated(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """A group rule violation answers with its translation key."""
    base_hash = await current_hash(hass_ws_client, hass)
    members = ["sensor.kitchen_energy", "sensor.garage_energy"]
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=[{**KITCHEN_GROUP, "members": members}],
    )
    assert response["error"]["translation_key"] == "group_parents_differ"
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=[{"type": "create_group", "id": "g1"}],
    )
    assert response["error"]["code"] == "invalid_format"


async def test_backup_holds_stored_groups_not_cleaned(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    hass_storage: dict[str, Any],
) -> None:
    """The backup keeps what the store held, including members cleaned on read."""
    stored = {
        "electricity": [
            {
                "id": "g1",
                "name": "Kitchen stuff",
                "parent": "sensor.main_energy",
                "group": None,
                "members": ["sensor.kitchen_energy", "sensor.gone"],
            }
        ],
        "water": [],
    }
    await loaded_entry.runtime_data.groups.async_save(stored)
    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=[{"type": "rename_group", "id": "g1", "name": "Kitchen"}],
    )
    assert response["success"], response
    (backup,) = hass_storage[STORAGE_KEY]["data"]["backups"]
    assert backup["groups"] == stored
    groups = loaded_entry.runtime_data.groups.groups()
    assert groups["electricity"][0]["members"] == ["sensor.kitchen_energy"]


async def save_changes(
    hass_ws_client: WebSocketGenerator,
    hass: HomeAssistant,
    changes: list[dict[str, Any]],
) -> dict[str, Any]:
    """Save a draft against the current hash and return the result."""
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=await current_hash(hass_ws_client, hass),
        changes=changes,
    )
    assert response["success"], response
    return dict(response["result"])


async def test_restore_brings_back_groups(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    hass_storage: dict[str, Any],
) -> None:
    """Undoing a group-only save restores the groups, with a backup of the new ones."""
    saved = await save_changes(hass_ws_client, hass, [KITCHEN_GROUP])
    assert len(loaded_entry.runtime_data.groups.groups()["electricity"]) == 1

    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/restore",
        backup_id=saved["backup_id"],
        base_hash=saved["hash"],
    )
    assert response["success"], response
    result = response["result"]
    assert result["backup_id"] not in (None, saved["backup_id"])
    assert loaded_entry.runtime_data.groups.groups() == {
        "electricity": [],
        "water": [],
        "gas": [],
    }
    assert result["hash"] == await current_hash(hass_ws_client, hass)
    # The undone state is kept as a backup too, so the undo can be undone.
    stored = {b["id"]: b for b in hass_storage[STORAGE_KEY]["data"]["backups"]}
    undone = stored[result["backup_id"]]
    assert undone["data"] == {}
    assert [g["id"] for g in undone["groups"]["electricity"]] == ["g1"]
    # Nothing left to restore: the same backup again changes nothing.
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/restore",
        backup_id=saved["backup_id"],
        base_hash=result["hash"],
    )
    assert response["result"] == {"hash": result["hash"], "backup_id": None}


async def test_backup_keeps_the_groups_only_when_they_change(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    hass_storage: dict[str, Any],
) -> None:
    """A save backs up the groups only when it changes them; no change, no backup."""
    renamed = await save_changes(
        hass_ws_client,
        hass,
        [{"type": "rename", "stat": "sensor.garage_energy", "name": "Garage"}],
    )
    grouped = await save_changes(hass_ws_client, hass, [KITCHEN_GROUP])
    stored = {b["id"]: b for b in hass_storage[STORAGE_KEY]["data"]["backups"]}
    assert "groups" not in stored[renamed["backup_id"]]
    assert stored[grouped["backup_id"]]["groups"]["electricity"] == []
    assert stored[grouped["backup_id"]]["data"] == {}
    # A draft that changes nothing writes nothing.
    count = len(loaded_entry.runtime_data.backups.entries())
    unchanged = await save_changes(hass_ws_client, hass, [])
    assert unchanged == {"hash": grouped["hash"], "backup_id": None}
    assert len(loaded_entry.runtime_data.backups.entries()) == count


async def test_restore_with_the_current_groups_writes_the_settings_only(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    hass_storage: dict[str, Any],
) -> None:
    """A backup whose groups are the current ones restores the settings only."""
    both = await save_changes(
        hass_ws_client,
        hass,
        [
            {"type": "rename", "stat": "sensor.garage_energy", "name": "Garage"},
            KITCHEN_GROUP,
        ],
    )
    dissolved = await save_changes(
        hass_ws_client, hass, [{"type": "dissolve_group", "id": "g1"}]
    )
    assert loaded_entry.runtime_data.groups.groups()["electricity"] == []
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/restore",
        backup_id=both["backup_id"],
        base_hash=dissolved["hash"],
    )
    assert response["success"], response
    result = response["result"]
    prefs = await energy_access.async_get_prefs(hass)
    assert device_list(prefs)["sensor.garage_energy"].get("name") != "Garage"
    assert loaded_entry.runtime_data.groups.groups()["electricity"] == []
    stored = {b["id"]: b for b in hass_storage[STORAGE_KEY]["data"]["backups"]}
    assert "groups" not in stored[result["backup_id"]]
    assert list(stored[result["backup_id"]]["data"]) == ["device_consumption"]
    assert result["hash"] == await current_hash(hass_ws_client, hass)


async def test_restore_of_groups_of_removed_devices_changes_nothing(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """Groups that clean away to the current ones are no change: no write, no backup."""
    await save_changes(hass_ws_client, hass, [KITCHEN_GROUP])
    dissolved = await save_changes(
        hass_ws_client, hass, [{"type": "dissolve_group", "id": "g1"}]
    )
    # The group's only device leaves the settings outside the mapper.
    prefs = await energy_access.async_get_prefs(hass)
    await energy_access.async_write(
        hass,
        {
            "device_consumption": [
                device
                for device in prefs["device_consumption"]
                if device["stat_consumption"] != "sensor.kitchen_energy"
            ]
        },
    )
    base_hash = await current_hash(hass_ws_client, hass)
    count = len(loaded_entry.runtime_data.backups.entries())
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/restore",
        backup_id=dissolved["backup_id"],
        base_hash=base_hash,
    )
    assert response["success"], response
    assert response["result"] == {"hash": base_hash, "backup_id": None}
    assert len(loaded_entry.runtime_data.backups.entries()) == count
    assert loaded_entry.runtime_data.groups.groups()["electricity"] == []


async def test_restore_old_backup_leaves_groups(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """A backup without groups restores the energy settings only."""
    renamed = await save_changes(
        hass_ws_client,
        hass,
        [{"type": "rename", "stat": "sensor.garage_energy", "name": "Garage"}],
    )
    saved = await save_changes(hass_ws_client, hass, [KITCHEN_GROUP])
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/restore",
        backup_id=renamed["backup_id"],
        base_hash=saved["hash"],
    )
    assert response["success"], response
    prefs = await energy_access.async_get_prefs(hass)
    assert device_list(prefs)["sensor.garage_energy"].get("name") != "Garage"
    groups = loaded_entry.runtime_data.groups.groups()
    assert [g["id"] for g in groups["electricity"]] == ["g1"]
    assert response["result"]["hash"] == await current_hash(hass_ws_client, hass)


@pytest.mark.usefixtures("loaded_entry")
async def test_export_contains_groups(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """The current export has the cleaned groups, a backup export its own."""
    saved = await save_changes(hass_ws_client, hass, [KITCHEN_GROUP])
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/export")
    groups = response["result"]["data"]["groups"]
    assert [g["id"] for g in groups["electricity"]] == ["g1"]
    assert groups["water"] == []

    response = await send(
        hass_ws_client, hass, type=f"{DOMAIN}/export", backup_id=saved["backup_id"]
    )
    data = response["result"]["data"]
    assert data == {
        "groups": {
            "electricity": [],
            "water": [],
            **({"gas": []} if HA_GAS_DEVICES else {}),
        }
    }


def _document(version: int, **data: Any) -> dict[str, Any]:
    return {"format": "energy_flow_mapper", "version": version, "data": data}


async def test_import_version_1_leaves_groups(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """A file without groups changes the energy settings and keeps the groups."""
    await save_changes(hass_ws_client, hass, [KITCHEN_GROUP])
    devices = [
        d
        for d in ENERGY_PREFS["device_consumption"]
        if d["stat_consumption"] != "sensor.garage_energy"
    ]
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/import",
        base_hash=await current_hash(hass_ws_client, hass),
        document=_document(1, device_consumption=devices),
    )
    assert response["success"], response
    groups = loaded_entry.runtime_data.groups.groups()
    assert [g["id"] for g in groups["electricity"]] == ["g1"]
    prefs = await energy_access.async_get_prefs(hass)
    assert "sensor.garage_energy" not in device_list(prefs)


async def test_import_version_2_sets_groups(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    hass_storage: dict[str, Any],
) -> None:
    """A file with groups sets them; the check lists them, the import backs up."""
    group = {
        "id": "g9",
        "name": "Imported",
        "parent": "sensor.main_energy",
        "group": None,
        "members": ["sensor.kitchen_energy"],
    }
    document = _document(2, groups={"electricity": [group], "water": [], "gas": []})
    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/import_check",
        base_hash=base_hash,
        document=document,
    )
    result = response["result"]
    assert result["valid"] is True
    assert result["changed"] is True
    assert [(e["type"], e["stat"]) for e in result["diff"]] == [
        ("group_created", "group:g9")
    ]
    assert loaded_entry.runtime_data.groups.groups()["electricity"] == []

    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/import",
        base_hash=base_hash,
        document=document,
    )
    assert response["success"], response
    assert loaded_entry.runtime_data.groups.groups()["electricity"] == [group]
    new_hash = response["result"]["hash"]
    assert new_hash == await current_hash(hass_ws_client, hass)
    (backup,) = hass_storage[STORAGE_KEY]["data"]["backups"]
    assert backup["groups"] == {"electricity": [], "water": [], "gas": []}
    assert backup["summary"] == {"imported": 1}

    # The same file again is no change.
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/import_check",
        base_hash=new_hash,
        document=document,
    )
    assert response["result"]["changed"] is False
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/import",
        base_hash=new_hash,
        document=document,
    )
    assert response["result"] == {"hash": new_hash, "backup_id": None}


@pytest.mark.usefixtures("loaded_entry")
async def test_import_rejects_bad_groups(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """Groups of the wrong shape are an invalid file, and nothing is written."""
    base_hash = await current_hash(hass_ws_client, hass)
    document = _document(2, groups={"electricity": [{"id": "g1"}]})
    for command in ("import_check", "import"):
        response = await send(
            hass_ws_client,
            hass,
            type=f"{DOMAIN}/{command}",
            base_hash=base_hash,
            document=document,
        )
        assert response["error"]["translation_key"] == "invalid_import"
    assert await current_hash(hass_ws_client, hass) == base_hash


async def test_card_returns_groups_of_its_list(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    hass_read_only_access_token: str,
    loaded_entry: MockConfigEntry,
) -> None:
    """The card gets the groups of its own list, cleaned; also for non-admins."""
    await energy_access.async_write(
        hass,
        {
            "device_consumption_water": [
                {"stat_consumption": "sensor.house_water"},
                {
                    "stat_consumption": "portal:garden",
                    "included_in_stat": "sensor.house_water",
                },
            ]
        },
    )
    water_group = {
        "id": "w1",
        "name": "Garden",
        "parent": "sensor.house_water",
        "group": None,
        "members": ["portal:garden", "portal:gone"],
    }
    electricity_group = {
        "id": "g1",
        "name": "Kitchen stuff",
        "parent": "sensor.main_energy",
        "group": None,
        "members": ["sensor.kitchen_energy"],
    }
    await loaded_entry.runtime_data.groups.async_save(
        {"electricity": [electricity_group], "water": [water_group]}
    )
    response = await send(
        hass_ws_client, hass, hass_read_only_access_token, type=f"{DOMAIN}/card"
    )
    assert response["result"]["groups"] == [electricity_group]
    response = await send(
        hass_ws_client,
        hass,
        hass_read_only_access_token,
        type=f"{DOMAIN}/card",
        kind="water",
    )
    assert response["result"]["groups"] == [
        {**water_group, "members": ["portal:garden"]}
    ]


async def _group_with_removed_device(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> tuple[list[dict[str, Any]], str]:
    """Store group g1 [main, garage], then drop the garage outside the mapper.

    Returns the original device list and a backup id holding it.
    """
    devices = list(ENERGY_PREFS["device_consumption"])
    group = {
        "id": "g1",
        "name": "Rooms",
        "parent": None,
        "group": None,
        "members": ["sensor.main_energy", "sensor.garage_energy"],
    }
    await loaded_entry.runtime_data.groups.async_save(
        {"electricity": [group], "water": [], "gas": []}
    )
    saved = await save_changes(
        hass_ws_client,
        hass,
        [{"type": "rename", "stat": "sensor.kitchen_energy", "name": "K"}],
    )
    await energy_access.async_write(
        hass,
        {
            "device_consumption": [
                d for d in devices if d["stat_consumption"] != "sensor.garage_energy"
            ]
        },
    )
    return devices, saved["backup_id"]


async def test_v1_import_hash_matches_stored_groups(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """A device coming back by import is back in its group; the hash says so."""
    devices, _ = await _group_with_removed_device(hass, hass_ws_client, loaded_entry)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/import",
        base_hash=await current_hash(hass_ws_client, hass),
        document=_document(1, device_consumption=devices),
    )
    assert response["success"], response
    assert response["result"]["hash"] == await current_hash(hass_ws_client, hass)


async def test_prefs_only_restore_hash_matches_stored_groups(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """Restoring the device list brings the device back; the hash says so."""
    _, backup_id = await _group_with_removed_device(hass, hass_ws_client, loaded_entry)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/restore",
        backup_id=backup_id,
        base_hash=await current_hash(hass_ws_client, hass),
    )
    assert response["success"], response
    assert response["result"]["hash"] == await current_hash(hass_ws_client, hass)


async def test_v2_import_stores_groups_the_view_hides(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """A file's groups are stored even if they equal the cleaned current view."""
    devices, _ = await _group_with_removed_device(hass, hass_ws_client, loaded_entry)
    group = {
        "id": "g1",
        "name": "Rooms",
        "parent": None,
        "group": None,
        "members": ["sensor.main_energy"],
    }
    document = _document(
        2,
        device_consumption=devices,
        groups={"electricity": [group], "water": [], "gas": []},
    )
    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/import_check",
        base_hash=base_hash,
        document=document,
    )
    assert response["result"]["changed"] is True
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/import",
        base_hash=base_hash,
        document=document,
    )
    assert response["success"], response
    stored = loaded_entry.runtime_data.groups.groups()["electricity"]
    assert stored == [group]
    assert response["result"]["hash"] == await current_hash(hass_ws_client, hass)


async def test_restore_refused_when_it_leaves_errors(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """A restore that leaves errors is refused and writes nothing.

    A backup holds only the lists changed then; mixed with today's others they
    may not fit (here a sensor both device and source).
    """
    removed = await save_changes(
        hass_ws_client, hass, [{"type": "remove", "stat": "sensor.garage_energy"}]
    )
    await save_changes(
        hass_ws_client,
        hass,
        [
            {
                "type": "assign_source",
                "role": "production",
                "stat": "sensor.garage_energy",
            }
        ],
    )
    before = await energy_access.async_get_prefs(hass)
    backups = len(loaded_entry.runtime_data.backups.entries())
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/restore",
        backup_id=removed["backup_id"],
        base_hash=await current_hash(hass_ws_client, hass),
    )
    assert response["error"]["translation_key"] == "restore_invalid"
    assert "source_and_device (sensor.garage_energy)" in str(
        response["error"]["translation_placeholders"]
    )
    assert await energy_access.async_get_prefs(hass) == before
    assert len(loaded_entry.runtime_data.backups.entries()) == backups


SOLAR_ALSO_DEVICE = deepcopy(ENERGY_PREFS)
SOLAR_ALSO_DEVICE["device_consumption"].append(
    {"stat_consumption": "sensor.solar_energy"}
)


@pytest.mark.parametrize("energy_prefs", [SOLAR_ALSO_DEVICE])
async def test_undo_of_the_last_save_brings_back_an_earlier_error(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """Undoing the last save restores exactly the state before it, errors and all.

    The backups are the safety net: the settings the user had (which Home
    Assistant accepts) must always come back.
    """
    fixed = await save_changes(
        hass_ws_client, hass, [{"type": "remove", "stat": "sensor.solar_energy"}]
    )
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/restore",
        backup_id=fixed["backup_id"],
        base_hash=await current_hash(hass_ws_client, hass),
    )
    assert response["success"], response
    prefs = await energy_access.async_get_prefs(hass)
    assert {"stat_consumption": "sensor.solar_energy"} in prefs["device_consumption"]


async def test_restore_ignores_errors_that_are_already_there(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """An older backup is refused only for errors the restore would add."""
    renamed = await save_changes(
        hass_ws_client,
        hass,
        [{"type": "rename", "stat": "sensor.kitchen_energy", "name": "Kitchen"}],
    )
    await save_changes(
        hass_ws_client,
        hass,
        [{"type": "rename", "stat": "sensor.coffee_energy", "name": "Coffee"}],
    )
    # Home Assistant's own settings page accepts a meter used twice.
    prefs = await energy_access.async_get_prefs(hass)
    await energy_access.async_write(
        hass,
        {
            "energy_sources": [
                *prefs["energy_sources"],
                {"type": "solar", "stat_energy_from": "sensor.solar_energy"},
            ]
        },
    )
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/restore",
        backup_id=renamed["backup_id"],
        base_hash=await current_hash(hass_ws_client, hass),
    )
    assert response["success"], response


async def test_save_drops_ghost_groups_of_removed_devices(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """A device removed outside the mapper does not bring its group back later."""
    await save_changes(
        hass_ws_client,
        hass,
        [
            {
                "type": "create_group",
                "id": "g1",
                "name": "Outside",
                "parent": None,
                "members": ["sensor.garage_energy"],
                "groups": [],
            }
        ],
    )
    # Removed in Home Assistant's own energy settings.
    prefs = await energy_access.async_get_prefs(hass)
    without = [
        d
        for d in prefs["device_consumption"]
        if d["stat_consumption"] != "sensor.garage_energy"
    ]
    await energy_access.async_write(hass, {"device_consumption": without})
    # Any save that writes stores the cleaned groups.
    await save_changes(
        hass_ws_client,
        hass,
        [{"type": "rename", "stat": "sensor.main_energy", "name": "Main 2"}],
    )
    assert loaded_entry.runtime_data.groups.groups()["electricity"] == []
    # Added again later in Home Assistant's settings: no group comes back.
    prefs = await energy_access.async_get_prefs(hass)
    await energy_access.async_write(
        hass,
        {
            "device_consumption": [
                *prefs["device_consumption"],
                {"stat_consumption": "sensor.garage_energy"},
            ]
        },
    )
    get = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    assert get["result"]["groups"]["electricity"] == []


async def _double_solar(hass: HomeAssistant) -> None:
    """Add sensor.solar_energy as a source a second time, as HA allows."""
    prefs = await energy_access.async_get_prefs(hass)
    await energy_access.async_write(
        hass,
        {
            "energy_sources": [
                *prefs["energy_sources"],
                {"type": "solar", "stat_energy_from": "sensor.solar_energy"},
            ]
        },
    )


@pytest.mark.usefixtures("loaded_entry")
async def test_errors_already_there_do_not_block_saving(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """An error the settings had before is kept and marked; it blocks nothing."""
    await _double_solar(hass)
    base_hash = await current_hash(hass_ws_client, hass)
    changes = [{"type": "rename", "stat": "sensor.kitchen_energy", "name": "Kitchen"}]
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/validate",
        base_hash=base_hash,
        changes=changes,
    )
    result = response["result"]
    assert result["valid"] is True
    errors = [i for i in result["issues"] if i["severity"] == "error"]
    assert errors
    assert {(i["stat"], i["existing"]) for i in errors} == {
        ("sensor.solar_energy", True)
    }
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=changes,
    )
    assert response["success"], response
    prefs = await energy_access.async_get_prefs(hass)
    # The rename is saved, the doubled solar source is kept.
    assert {
        "stat_consumption": "sensor.kitchen_energy",
        "name": "Kitchen",
    }.items() <= next(
        d
        for d in prefs["device_consumption"]
        if d["stat_consumption"] == "sensor.kitchen_energy"
    ).items()
    solar = [
        s
        for s in prefs["energy_sources"]
        if s.get("stat_energy_from") == "sensor.solar_energy"
    ]
    assert len(solar) == 2


@pytest.mark.usefixtures("loaded_entry")
async def test_new_errors_still_block_next_to_old_ones(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """A draft that adds an error is refused; the message names only the new one."""
    await _double_solar(hass)
    base_hash = await current_hash(hass_ws_client, hass)
    changes = [{"type": "add", "stat": "sensor.grid_import"}]
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/validate",
        base_hash=base_hash,
        changes=changes,
    )
    result = response["result"]
    assert result["valid"] is False
    assert {
        (i["stat"], i["existing"]) for i in result["issues"] if i["severity"] == "error"
    } == {("sensor.solar_energy", True), ("sensor.grid_import", False)}
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=changes,
    )
    assert response["error"]["translation_placeholders"] == {
        "issues": "source_and_device (sensor.grid_import)"
    }


@pytest.mark.usefixtures("loaded_entry")
async def test_replace_with_source_meter_is_new_error(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """Replacing a device with a solar source's meter is a new error and not saved.

    The changes are those the panel's «Replace with …» sends: add the new meter
    in the old one's place, move the children to it, remove the old one.
    """
    base_hash = await current_hash(hass_ws_client, hass)
    before = await energy_access.async_get_prefs(hass)
    changes = [
        {
            "type": "add",
            "stat": "sensor.solar_energy",
            "parent": "sensor.main_energy",
        },
        {
            "type": "move",
            "stat": "sensor.coffee_energy",
            "parent": "sensor.solar_energy",
        },
        {"type": "remove", "stat": "sensor.kitchen_energy"},
    ]
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/validate",
        base_hash=base_hash,
        changes=changes,
    )
    result = response["result"]
    assert result["valid"] is False
    assert [
        (i["code"], i["stat"], i["existing"])
        for i in result["issues"]
        if i["severity"] == "error"
    ] == [("source_and_device", "sensor.solar_energy", False)]
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=changes,
    )
    assert not response["success"]
    assert response["error"]["translation_key"] == "invalid_changes"
    assert response["error"]["translation_placeholders"] == {
        "issues": "source_and_device (sensor.solar_energy)"
    }
    assert await energy_access.async_get_prefs(hass) == before
    assert await current_hash(hass_ws_client, hass) == base_hash


@pytest.mark.usefixtures("loaded_entry")
async def test_import_keeps_errors_that_are_already_there(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """A file with the same old error can be imported, like a draft."""
    await _double_solar(hass)
    prefs = await energy_access.async_get_prefs(hass)
    devices = [dict(d) for d in prefs["device_consumption"]]
    devices[0]["name"] = "Renamed"
    document = {
        "format": "energy_flow_mapper",
        "version": 1,
        "data": {"device_consumption": devices},
    }
    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/import_check",
        base_hash=base_hash,
        document=document,
    )
    assert response["result"]["valid"] is True
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/import",
        base_hash=base_hash,
        document=document,
    )
    assert response["success"], response


@pytest.mark.usefixtures("loaded_entry")
async def test_old_cycle_does_not_block_a_group_only_save(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """A loop made outside the mapper stays; changing only groups still saves."""
    prefs = await energy_access.async_get_prefs(hass)
    devices = deepcopy(prefs["device_consumption"])
    devices[0]["included_in_stat"] = "sensor.grinder_energy"
    await energy_access.async_write(hass, {"device_consumption": devices})
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=await current_hash(hass_ws_client, hass),
        changes=[
            {
                "type": "create_group",
                "id": "g1",
                "name": "Garage",
                "parent": None,
                "members": ["sensor.garage_energy"],
                "groups": [],
            }
        ],
    )
    assert response["success"], response
    prefs = await energy_access.async_get_prefs(hass)
    assert prefs["device_consumption"] == devices


@pytest.mark.usefixtures("loaded_entry")
async def test_a_second_device_under_a_missing_parent_is_new(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """The same kind of error on another device is a new error."""
    prefs = await energy_access.async_get_prefs(hass)
    devices = deepcopy(prefs["device_consumption"])
    devices[-1]["included_in_stat"] = "sensor.ghost"
    await energy_access.async_write(hass, {"device_consumption": devices})
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=await current_hash(hass_ws_client, hass),
        changes=[
            {"type": "move", "stat": "sensor.kitchen_energy", "parent": "sensor.ghost"}
        ],
    )
    assert response["error"]["translation_placeholders"] == {
        "issues": "missing_parent (sensor.kitchen_energy)"
    }


async def test_card_names_devices_with_several_meters_after_the_entity(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Two meters of one device get the entity part on the card, as in HA."""
    monkeypatch.setattr(candidates_module, "names_by_device", lambda: True)
    monkeypatch.setattr(candidates_module, "names_with_entity", lambda: True)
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
    await energy_access.async_write(
        hass,
        {
            "device_consumption": [
                {"stat_consumption": "sensor.pro_em_channel_1_energy"},
                {"stat_consumption": "sensor.pro_em_channel_2_energy"},
            ]
        },
    )
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/card")
    names = {d["stat"]: d["name"] for d in response["result"]["devices"]}
    assert names == {
        "sensor.pro_em_channel_1_energy": "Pro EM Channel 1 energy",
        "sensor.pro_em_channel_2_energy": "Pro EM Channel 2 energy",
    }


@pytest.mark.usefixtures("loaded_entry")
async def test_set_source_rate_schema_and_errors(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """set_source_rate takes HA's power_config shapes only."""
    change = {
        "type": "set_source_rate",
        "stat": "sensor.grid_import",
        "role": "import",
    }
    base_hash = await current_hash(hass_ws_client, hass)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/validate",
        base_hash=base_hash,
        changes=[{**change, "power_config": {"stat_rate": "sensor.grid_power"}}],
    )
    assert response["success"], response
    for bad in (
        {"power_config": {"stat_rate_from": "sensor.a"}},
        {"power_config": {"stat_rate": "a", "stat_rate_inverted": "b"}},
    ):
        response = await send(
            hass_ws_client,
            hass,
            type=f"{DOMAIN}/validate",
            base_hash=base_hash,
            changes=[{**change, **bad}],
        )
        assert response["error"]["code"] == "invalid_format"
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/validate",
        base_hash=base_hash,
        changes=[{**change, "stat_rate": "sensor.grid_power"}],
    )
    assert response["error"]["translation_key"] == "invalid_power_config"
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/validate",
        base_hash=base_hash,
        changes=[{**change, "stat": "sensor.gone", "power_config": None}],
    )
    assert response["error"]["translation_key"] == "unknown_source"


class _Recorder:
    """Run executor jobs like the recorder does."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass

    async def async_add_executor_job(self, func: Any, *args: Any) -> Any:
        return func(*args)


async def test_daily_check_ws_admin_only(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    hass_read_only_access_token: str,
    loaded_entry: MockConfigEntry,
) -> None:
    """Only admins can check statistics for periodic counters."""
    response = await send(
        hass_ws_client,
        hass,
        hass_read_only_access_token,
        type=f"{DOMAIN}/daily_check",
        stats=["sensor.main_energy"],
    )
    assert not response["success"]
    assert response["error"]["code"] == "unauthorized"


@pytest.mark.usefixtures("loaded_entry")
async def test_daily_check_returns_evidence(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Saved and draft-only stats; the saved and the given powers are read too."""
    calls: list[tuple[Any, ...]] = []
    start = dt_util.utcnow() - timedelta(days=3)

    def fake(*args: Any) -> dict[str, list[dict[str, Any]]]:
        calls.append(args)
        if args[4] != "5minute":
            return {}
        return {
            "sensor.draft_energy": [
                {
                    "start": (start + timedelta(hours=hour)).timestamp(),
                    "state": 0.5 * (hour % 24),
                }
                for hour in range(72)
            ]
        }

    monkeypatch.setattr(stats_probe, "statistics_during_period", fake)
    monkeypatch.setattr(stats_probe, "get_instance", _Recorder)
    hass.config.components.add("recorder")
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/daily_check",
        stats=["sensor.main_energy", "sensor.draft_energy"],
        power={"sensor.draft_energy": "sensor.draft_power"},
    )
    assert response["success"], response
    result = response["result"]
    assert result["unknown"] is False
    assert calls[0][3] == {
        "sensor.main_energy",
        "sensor.main_power",
        "sensor.draft_energy",
        "sensor.draft_power",
    }
    draft = result["evidence"]["sensor.draft_energy"]
    assert (draft["periodic"], draft["certain"], draft["reason"]) == (
        True,
        False,
        "drops",
    )
    assert len(draft["drops"]) == 2
    assert draft["drops"][0]["before"] == 11.5
    assert len(draft["series"]) == 72
    main = result["evidence"]["sensor.main_energy"]
    assert (main["periodic"], main["reason"]) == (None, "no_data")


@pytest.mark.usefixtures("loaded_entry")
async def test_daily_check_unknown_on_failure(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A failing recorder answers `unknown`, so the panel can offer a retry."""

    def fail(*args: Any) -> Any:
        raise RuntimeError("database is locked")

    monkeypatch.setattr(stats_probe, "statistics_during_period", fail)
    monkeypatch.setattr(stats_probe, "get_instance", _Recorder)
    hass.config.components.add("recorder")
    response = await send(
        hass_ws_client, hass, type=f"{DOMAIN}/daily_check", stats=["sensor.x"]
    )
    assert response["success"], response
    assert response["result"] == {"evidence": {}, "unknown": True}


def _helper(
    hass: HomeAssistant, domain: str, entity_id: str, options: dict[str, Any]
) -> None:
    """Add a helper config entry with its sensor entity and an energy state."""
    entry = MockConfigEntry(domain=domain, options=options)
    entry.add_to_hass(hass)
    er.async_get(hass).async_get_or_create(
        "sensor",
        domain,
        entry.entry_id,
        suggested_object_id=entity_id.removeprefix("sensor."),
        config_entry=entry,
    )
    hass.states.async_set(
        entity_id,
        "5",
        {
            "device_class": "energy",
            "state_class": "total",
            "unit_of_measurement": "kWh",
        },
    )


CIRCUIT_SUM = "sensor.circuit_sum"
SUM_OPTIONS = {
    "group_type": "sensor",
    "type": "sum",
    "entities": ["sensor.garage_energy", "sensor.attic_energy"],
}


@pytest.mark.usefixtures("loaded_entry")
async def test_get_returns_inputs_and_contained_in(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """`get` names what each meter counts and which meter holds a free sensor."""
    _helper(hass, "group", CIRCUIT_SUM, SUM_OPTIONS)
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    result = response["result"]
    # The sum is still free; the draft may add it, so its inputs are known.
    assert result["inputs"] == {
        CIRCUIT_SUM: ["sensor.attic_energy", "sensor.garage_energy"]
    }
    candidates = {c["stat"]: c for c in result["candidates"]}
    assert candidates["sensor.attic_energy"]["contained_in"] is None
    assert candidates[CIRCUIT_SUM]["contained_in"] is None
    assert result["issues"] == []


@pytest.mark.usefixtures("loaded_entry")
async def test_counted_twice_is_a_warning_that_never_blocks_saving(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """A sum added next to a device it holds is a warning; it still saves."""
    _helper(hass, "group", CIRCUIT_SUM, SUM_OPTIONS)
    base_hash = await current_hash(hass_ws_client, hass)
    changes = [{"type": "add", "stat": CIRCUIT_SUM, "parent": None}]
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/validate",
        base_hash=base_hash,
        changes=changes,
    )
    result = response["result"]
    assert result["valid"] is True
    assert result["issues"] == [
        {
            "code": "counted_twice",
            "severity": "warning",
            "stat": "sensor.garage_energy",
            "details": {"meter": CIRCUIT_SUM},
            "kind": "electricity",
            "existing": False,
        }
    ]
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=base_hash,
        changes=changes,
    )
    assert response["success"], response
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    result = response["result"]
    assert [(i["code"], i["stat"]) for i in result["issues"]] == [
        ("counted_twice", "sensor.garage_energy")
    ]
    attic = next(c for c in result["candidates"] if c["stat"] == "sensor.attic_energy")
    assert attic["contained_in"] == CIRCUIT_SUM


@pytest.mark.usefixtures("loaded_entry")
async def test_get_survives_a_template_that_fails(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A template that cannot be read counts as unknown; `get` still answers."""

    def fail(*_: Any, **__: Any) -> None:
        raise RuntimeError("boom")

    monkeypatch.setattr(Template, "async_render_to_info", fail)
    _helper(
        hass,
        "template",
        "sensor.expanding",
        {"template_type": "sensor", "state": "{{ expand('sensor.garage_energy') }}"},
    )
    await energy_access.async_write(
        hass,
        {
            "device_consumption": [
                *ENERGY_PREFS["device_consumption"],
                {"stat_consumption": "sensor.expanding"},
            ]
        },
    )
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    assert response["success"], response
    assert response["result"]["inputs"] == {}
    assert response["result"]["issues"] == []


# --- Rest devices kept in line by the writes -----------------------------------

MAIN = "sensor.main_energy"
REST = "sensor.main_rest"


def _number(hass: HomeAssistant, entity_id: str) -> float | None:
    state = hass.states.get(entity_id)
    assert state is not None, entity_id
    try:
        return float(state.state)
    except ValueError:
        return None


async def _create_rest(hass: HomeAssistant, hass_ws_client: WebSocketGenerator) -> None:
    """Make the rest of Main (energy 0; no power, the kitchen has no power sensor)."""
    _meter(hass, MAIN, state="10.0")
    _meter(hass, "sensor.kitchen_energy", state="4.0")
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/create_rest_device",
        parent=MAIN,
        name="Main rest",
        power_name="Main rest power",
    )
    assert response["success"], response
    assert response["result"] == {"entity_id": REST, "stat_rate": None}
    await hass.async_block_till_done()


async def _save(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator, *changes: dict[str, Any]
) -> dict[str, Any]:
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/save",
        base_hash=await current_hash(hass_ws_client, hass),
        changes=list(changes),
    )
    assert response["success"], response
    await hass.async_block_till_done(wait_background_tasks=True)
    return dict(response["result"])


async def _restore(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator, backup_id: str
) -> dict[str, Any]:
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/restore",
        backup_id=backup_id,
        base_hash=await current_hash(hass_ws_client, hass),
    )
    assert response["success"], response
    await hass.async_block_till_done(wait_background_tasks=True)
    return dict(response["result"])


ADD_REST = {"type": "add", "stat": REST, "parent": MAIN}


async def _saved_rest(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> dict[str, Any]:
    """Make the rest of Main and save it; Main then moves on, the rest reads 2."""
    await _create_rest(hass, hass_ws_client)
    result = await _save(hass, hass_ws_client, ADD_REST)
    _meter(hass, MAIN, state="12.0")
    await hass.async_block_till_done()
    assert _number(hass, REST) == 2.0
    return result


def _rest_record(entry: MockConfigEntry) -> dict[str, Any]:
    helpers = entry.runtime_data.helpers
    record = helpers.record(helpers.rest_helpers(REST)["rest_energy"])
    assert record is not None
    return dict(record)


async def _write_outside(hass: HomeAssistant, devices: list[dict[str, Any]]) -> None:
    """Change the devices as Home Assistant's energy page does."""
    await energy_access.async_write(hass, {"device_consumption": devices})
    await hass.async_block_till_done(wait_background_tasks=True)


async def test_save_syncs_rest_helpers(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """Every save brings the rest helpers in line, deleting what left the settings."""
    result = await _saved_rest(hass, hass_ws_client)
    assert result["rest_failed"] == []

    # A new child below Main joins the formula without a step.
    result = await _save(
        hass,
        hass_ws_client,
        {"type": "move", "stat": "sensor.garage_energy", "parent": MAIN},
    )
    assert result["rest_failed"] == []
    assert _rest_record(loaded_entry)["inputs"] == [
        [MAIN, 1],
        ["sensor.kitchen_energy", -1],
        ["sensor.garage_energy", -1],
    ]
    assert _number(hass, REST) == 2.0
    _meter(hass, MAIN, state="13.0")
    await hass.async_block_till_done()
    assert _number(hass, REST) == 3.0

    # Removed by a save, its helper is deleted and remembered for undo.
    result = await _save(hass, hass_ws_client, {"type": "remove", "stat": REST})
    assert result["rest_failed"] == []
    helpers = loaded_entry.runtime_data.helpers
    assert helpers.rests() == []
    assert hass.states.get(REST) is None
    assert hass.config_entries.async_entries("template") == []
    assert [item["stat"] for item in helpers.removed_rests()] == [REST]


async def test_undo_of_creating_save_deletes_and_redo_recreates(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """Undo of the save that added the rest deletes it; redo brings it back."""
    saved = await _saved_rest(hass, hass_ws_client)
    helpers = loaded_entry.runtime_data.helpers

    undone = await _restore(hass, hass_ws_client, saved["backup_id"])
    assert undone["rest_failed"] == []
    assert REST not in device_list(await energy_access.async_get_prefs(hass))
    assert helpers.rests() == []
    assert hass.states.get(REST) is None
    (removed,) = helpers.removed_rests()
    assert removed["stat"] == REST
    assert removed["parent"] == MAIN

    # Redo: the backup the undo made holds the rest device again.
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/backups")
    newest = response["result"]["backups"][0]["id"]
    redone = await _restore(hass, hass_ws_client, newest)
    assert redone["rest_failed"] == []
    assert REST in device_list(await energy_access.async_get_prefs(hass))
    assert helpers.rests() == [REST]
    assert helpers.removed_rests() == []
    assert _rest_record(loaded_entry)["pending"] is False
    # Without a recorder it goes on from 0.
    assert _number(hass, REST) == 0.0
    _meter(hass, MAIN, state="13.0")
    await hass.async_block_till_done()
    assert _number(hass, REST) == 1.0


async def test_outside_change_rewrites_but_does_not_delete(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """A change on Home Assistant's energy page rewrites; removing deletes nothing."""
    await _saved_rest(hass, hass_ws_client)
    devices = (await energy_access.async_get_prefs(hass))["device_consumption"]
    for device in devices:
        if device["stat_consumption"] == "sensor.garage_energy":
            device["included_in_stat"] = MAIN
    await _write_outside(hass, devices)
    assert _rest_record(loaded_entry)["inputs"][-1] == ["sensor.garage_energy", -1]
    assert _number(hass, REST) == 2.0

    await _write_outside(hass, [d for d in devices if d["stat_consumption"] != REST])
    helpers = loaded_entry.runtime_data.helpers
    assert helpers.rests() == [REST]
    assert helpers.removed_rests() == []
    assert _number(hass, REST) == 2.0
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    assert response["result"]["rest"] == {"removed_outside": [REST], "unsaved": []}


async def test_get_reports_rest_status(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """`get` tells the panel what each recorded rest device is doing."""
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    assert response["result"]["rest"] == {"removed_outside": [], "unsaved": []}
    # Nothing written yet: a fresh installation, to which nothing is new.
    assert response["result"]["used"] is False
    await _saved_rest(hass, hass_ws_client)
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    assert response["result"]["used"] is True
    assert response["result"]["rest"] == {
        REST: {"parent": MAIN, "power": None, "power_unused": False, "problem": None},
        "removed_outside": [],
        "unsaved": [],
    }


async def test_rest_devices_hold_nothing_for_the_checks(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """A rest device counts its parent with a plus sign, but contains nothing.

    Its parent is not counted twice (in the draft's check nor after the
    save), no free sensor is part of it, and the rest of Home, which counts
    the solar with a plus sign, holds no solar.
    """
    await _create_rest(hass, hass_ws_client)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/validate",
        base_hash=await current_hash(hass_ws_client, hass),
        changes=[ADD_REST],
    )
    assert response["success"], response
    assert [i["code"] for i in response["result"]["issues"]] == []
    await _save(hass, hass_ws_client, ADD_REST)
    for meter, state in (
        ("sensor.grid_import", "20.0"),
        ("sensor.grid_export", "2.0"),
        ("sensor.solar_energy", "5.0"),
        ("sensor.battery_out", "1.0"),
        ("sensor.battery_in", "1.0"),
        ("sensor.garage_energy", "3.0"),
    ):
        _meter(hass, meter, state=state)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/create_rest_device",
        parent="home",
        name="Home rest",
        power_name="Home rest power",
    )
    assert response["success"], response
    home_rest = response["result"]["entity_id"]
    await _save(hass, hass_ws_client, {"type": "add", "stat": home_rest})
    result = (await send(hass_ws_client, hass, type=f"{DOMAIN}/get"))["result"]
    assert [i["code"] for i in result["issues"]] == []
    assert REST not in result["inputs"]
    assert home_rest not in result["inputs"]
    assert home_rest not in result["solar_holds"]
    assert home_rest not in result["solar_counted"]
    assert {c["contained_in"] for c in result["candidates"]} <= {None}


async def test_delete_rest_helpers_only_when_not_in_settings(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """Only a rest device removed outside the panel can have its helpers deleted."""
    await _saved_rest(hass, hass_ws_client)
    for stat in (REST, "sensor.garage_energy", "sensor.nothing"):
        response = await send(
            hass_ws_client, hass, type=f"{DOMAIN}/delete_rest_helpers", stat=stat
        )
        assert response["error"]["translation_key"] == "rest_not_removed", stat
    helpers = loaded_entry.runtime_data.helpers
    assert helpers.rests() == [REST]

    devices = (await energy_access.async_get_prefs(hass))["device_consumption"]
    await _write_outside(hass, [d for d in devices if d["stat_consumption"] != REST])
    response = await send(
        hass_ws_client, hass, type=f"{DOMAIN}/delete_rest_helpers", stat=REST
    )
    assert response["success"], response
    await hass.async_block_till_done()
    assert helpers.rests() == []
    assert helpers.entries() == []
    assert hass.states.get(REST) is None
    assert hass.config_entries.async_entries("template") == []
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    assert response["result"]["rest"] == {"removed_outside": [], "unsaved": []}


async def test_save_reports_rest_sync_failure(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    """A sync that fails never fails the save; the rest devices are named."""
    await _saved_rest(hass, hass_ws_client)

    async def boom(*args: Any, **kwargs: Any) -> list[str]:
        raise RuntimeError("boom")

    monkeypatch.setattr(websocket_module, "async_sync", boom)
    result = await _save(
        hass,
        hass_ws_client,
        {"type": "rename", "stat": "sensor.garage_energy", "name": "Garage"},
    )
    assert result["backup_id"]
    assert result["rest_failed"] == [REST]
    assert "boom" in caplog.text
    prefs = await energy_access.async_get_prefs(hass)
    assert device_list(prefs)["sensor.garage_energy"]["name"] == "Garage"

    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/retry_rest_sync")
    assert response["result"] == {"rest_failed": [REST]}


async def test_panel_writes_keep_a_rest_removed_outside(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """An unrelated save and a retry keep its helpers; only the hint deletes them."""
    await _saved_rest(hass, hass_ws_client)
    devices = (await energy_access.async_get_prefs(hass))["device_consumption"]
    await _write_outside(hass, [d for d in devices if d["stat_consumption"] != REST])
    helpers = loaded_entry.runtime_data.helpers

    result = await _save(
        hass,
        hass_ws_client,
        {"type": "rename", "stat": "sensor.garage_energy", "name": "Garage"},
    )
    assert result["rest_failed"] == []
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/retry_rest_sync")
    assert response["result"] == {"rest_failed": []}
    await hass.async_block_till_done()
    assert helpers.rests() == [REST]
    assert _number(hass, REST) == 2.0
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    assert response["result"]["rest"] == {"removed_outside": [REST], "unsaved": []}

    response = await send(
        hass_ws_client, hass, type=f"{DOMAIN}/delete_rest_helpers", stat=REST
    )
    assert response["success"], response
    await hass.async_block_till_done()
    assert helpers.rests() == []
    assert hass.states.get(REST) is None


async def test_save_deletes_a_rest_of_a_discarded_draft(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """A rest made for a draft that was never saved goes at a save a day later.

    Younger, a draft (of another browser too) may still hold it: it stays,
    listed as unsaved (no hint).
    """
    await _create_rest(hass, hass_ws_client)
    helpers = loaded_entry.runtime_data.helpers
    assert helpers.rests() == [REST]
    result = await _save(
        hass,
        hass_ws_client,
        {"type": "rename", "stat": "sensor.garage_energy", "name": "Garage"},
    )
    assert result["rest_failed"] == []
    assert helpers.rests() == [REST]
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    assert response["result"]["rest"] == {"removed_outside": [REST], "unsaved": [REST]}

    energy_id = helpers.rest_helpers(REST)["rest_energy"]
    old = (dt_util.utcnow() - timedelta(hours=25)).isoformat()
    await helpers.async_update_record(energy_id, {"created": old})
    result = await _save(
        hass,
        hass_ws_client,
        {"type": "rename", "stat": "sensor.garage_energy", "name": "Garage 2"},
    )
    assert result["rest_failed"] == []
    assert helpers.rests() == []
    assert hass.states.get(REST) is None
    assert hass.config_entries.async_entries("template") == []


async def test_save_keeps_a_rest_removed_outside_while_it_wrote(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Removed outside right after the write: what the save sent decides, a hint."""
    await _saved_rest(hass, hass_ws_client)
    helpers = loaded_entry.runtime_data.helpers
    write = energy_access.async_write

    async def then_outside(hass: HomeAssistant, update: Any, **kwargs: Any) -> None:
        await write(hass, update, **kwargs)
        devices = [
            d for d in update["device_consumption"] if d["stat_consumption"] != REST
        ]
        await write(hass, {"device_consumption": devices})

    monkeypatch.setattr(energy_access, "async_write", then_outside)
    result = await _save(
        hass,
        hass_ws_client,
        {"type": "rename", "stat": "sensor.garage_energy", "name": "Garage"},
    )
    assert result["rest_failed"] == []
    assert REST not in device_list(await energy_access.async_get_prefs(hass))
    assert helpers.rests() == [REST]
    assert helpers.removed_rests() == []
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    assert response["result"]["rest"]["removed_outside"] == [REST]


async def test_delete_rest_helpers_power_only_when_unused(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """With `power`, only a power helper its device no longer uses is deleted."""
    _meter(hass, MAIN, state="10.0")
    _meter(hass, "sensor.kitchen_energy", state="4.0")
    for stat, value in (("sensor.main_power", "500"), ("sensor.kitchen_power", "200")):
        _meter(
            hass,
            stat,
            device_class="power",
            unit="W",
            state_class="measurement",
            state=value,
        )
    devices = (await energy_access.async_get_prefs(hass))["device_consumption"]
    for device in devices:
        if device["stat_consumption"] == "sensor.kitchen_energy":
            device["stat_rate"] = "sensor.kitchen_power"
    await _write_outside(hass, devices)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/create_rest_device",
        parent=MAIN,
        name="Main rest",
        power_name="Main rest power",
    )
    power = response["result"]["stat_rate"]
    assert power == "sensor.main_rest_power"
    await _save(hass, hass_ws_client, {**ADD_REST, "stat_rate": power})
    helpers = loaded_entry.runtime_data.helpers
    refused = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/delete_rest_helpers",
        stat=REST,
        power=True,
    )
    assert refused["error"]["translation_key"] == "rest_power_in_use"

    devices = (await energy_access.async_get_prefs(hass))["device_consumption"]
    for device in devices:
        if device["stat_consumption"] == REST:
            del device["stat_rate"]
    await _write_outside(hass, devices)
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    assert response["result"]["rest"][REST]["power_unused"] is True
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/delete_rest_helpers",
        stat=REST,
        power=True,
    )
    assert response["success"], response
    await hass.async_block_till_done()
    assert list(helpers.rest_helpers(REST)) == ["rest_energy"]
    assert hass.states.get(power) is None
    assert helpers.rests() == [REST]


async def test_card_names_rest_devices(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    hass_read_only_access_token: str,
    loaded_entry: MockConfigEntry,
) -> None:
    """The card learns which device is the rest of which parent."""
    response = await send(
        hass_ws_client, hass, hass_read_only_access_token, type=f"{DOMAIN}/card"
    )
    assert response["result"]["rest_of"] == {}
    await _saved_rest(hass, hass_ws_client)
    response = await send(
        hass_ws_client, hass, hass_read_only_access_token, type=f"{DOMAIN}/card"
    )
    assert response["result"]["rest_of"] == {REST: MAIN}
    response = await send(
        hass_ws_client,
        hass,
        hass_read_only_access_token,
        type=f"{DOMAIN}/card",
        kind="water",
    )
    assert response["result"]["rest_of"] == {}
