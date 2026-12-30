"""Test helpers from Home Assistant's test package.

Home Assistant 2026.11 and newer ship the official `pytest-homeassistant`.
Older releases only have `pytest-homeassistant-custom-component`, which the
tests use for the minimum version. Only one of them is ever installed.
"""

from __future__ import annotations

from copy import deepcopy
from typing import Any

from homeassistant.components.energy import data as energy_data
from homeassistant.components.template.config_flow import TemplateConfigFlowHandler
from homeassistant.config_entries import ConfigEntry

try:
    from pytest_homeassistant.common import MockConfigEntry, async_fire_time_changed
    from pytest_homeassistant.typing import (
        ClientSessionGenerator,
        WebSocketGenerator,
    )
except ImportError:  # Home Assistant before 2026.11
    from pytest_homeassistant_custom_component.common import (
        MockConfigEntry,
        async_fire_time_changed,
    )
    from pytest_homeassistant_custom_component.typing import (
        ClientSessionGenerator,
        WebSocketGenerator,
    )

__all__ = [
    "HA_GAS_DEVICES",
    "HA_RESOURCE_FORMAT",
    "ClientSessionGenerator",
    "MockConfigEntry",
    "WebSocketGenerator",
    "as_stored",
    "async_fire_time_changed",
    "with_availability",
]

# Home Assistant 2027.1 tags sources and devices with their resource.
HA_RESOURCE_FORMAT = "sources" in energy_data.EnergyPreferences.__annotations__
# Home Assistant 2026.12 added gas devices and removed `cost_adjustment_day`.
HA_GAS_DEVICES = HA_RESOURCE_FORMAT or (
    "device_consumption_gas" in energy_data.EnergyPreferences.__annotations__
)
_HA_COST_ADJUSTMENT = (
    "cost_adjustment_day" in energy_data.GridSourceType.__annotations__
)


def as_stored(prefs: dict[str, Any]) -> dict[str, Any]:
    """Return `prefs` as the installed Home Assistant keeps them.

    From 2026.12 on, Home Assistant drops `cost_adjustment_day` from grid
    connections and adds the gas device list; older releases keep the
    preferences as they are.
    """
    stored = deepcopy(prefs)
    if not _HA_COST_ADJUSTMENT:
        for source in stored.get("energy_sources", []):
            source.pop("cost_adjustment_day", None)
    if HA_GAS_DEVICES and "device_consumption" in stored:
        stored.setdefault("device_consumption_gas", [])
    return stored


def with_availability(entry: ConfigEntry, template: str) -> dict[str, Any]:
    """Return a template helper's options with an availability of the user's own.

    As the installed Home Assistant stores them: flat from 2027.1 on.
    """
    extra = {"availability": template}
    if TemplateConfigFlowHandler.VERSION >= 3:
        return {**entry.options, **extra}
    return {**entry.options, "additional_options": extra}
