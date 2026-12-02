"""Batteries measured per direction (Home Assistant 2026.12): shown, not changed."""

from __future__ import annotations

from copy import deepcopy
from typing import Any

import pytest
from homeassistant.core import HomeAssistant

from custom_components.energy_flow_mapper.const import DOMAIN

from .common import HA_GAS_DEVICES, WebSocketGenerator
from .conftest import ENERGY_PREFS
from .test_websocket import send

pytestmark = [
    pytest.mark.usefixtures("sensors", "loaded_entry"),
    # Such a battery only exists from 2026.12 on; Home Assistant 2026.11 cannot
    # even load one (its energy manager fails on the direction power sensors).
    pytest.mark.skipif(not HA_GAS_DEVICES, reason="needs Home Assistant 2026.12"),
]

BATTERY = {
    "type": "battery",
    "stat_energy_from_grid": "sensor.bat_from_grid",
    "stat_energy_from_solar": "sensor.bat_from_solar",
    "stat_energy_to_home": "sensor.bat_to_home",
    "stat_energy_to_grid": "sensor.bat_to_grid",
    "stat_rate": "sensor.energy_battery_net_power",
    "power_config": {
        "stat_rate_from_grid": "sensor.bat_from_grid_power",
        "stat_rate_to_home": "sensor.bat_to_home_power",
    },
}


@pytest.fixture
def energy_prefs() -> dict[str, Any]:
    """Return the test preferences with the battery measured per direction."""
    prefs = deepcopy(ENERGY_PREFS)
    prefs["energy_sources"] = [
        source for source in prefs["energy_sources"] if source["type"] != "battery"
    ] + [deepcopy(BATTERY)]
    return prefs


async def test_card_shows_each_direction(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """Each direction is a block with its own power sensor, or none."""
    response = await send(
        hass_ws_client, hass, type=f"{DOMAIN}/card", kind="electricity"
    )
    assert response["success"], response
    battery = [s for s in response["result"]["sources"] if s["type"] == "battery"]
    assert [(s["role"], s["stat"], s.get("stat_rate")) for s in battery] == [
        ("from_grid", "sensor.bat_from_grid", "sensor.bat_from_grid_power"),
        ("from_solar", "sensor.bat_from_solar", None),
        ("to_home", "sensor.bat_to_home", "sensor.bat_to_home_power"),
        ("to_grid", "sensor.bat_to_grid", None),
    ]


async def test_direction_meters_are_no_free_sensors(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """The battery's meters are in use; removing one is refused."""
    for stat in ("sensor.bat_to_home", "sensor.bat_from_grid"):
        hass.states.async_set(
            stat,
            "1",
            {
                "device_class": "energy",
                "unit_of_measurement": "kWh",
                "state_class": "total_increasing",
            },
        )
    response = await send(hass_ws_client, hass, type=f"{DOMAIN}/get")
    result = response["result"]
    free = {c["stat"] for c in result["candidates"]}
    assert "sensor.bat_to_home" not in free
    assert "sensor.bat_from_grid" not in free
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/validate",
        base_hash=result["hash"],
        changes=[{"type": "unassign_source", "stat": "sensor.bat_to_home"}],
    )
    assert response["error"]["translation_key"] == "unknown_source"
