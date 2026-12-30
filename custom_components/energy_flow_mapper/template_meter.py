"""Create gross meters as Home Assistant template sensor helpers.

The helper is an ordinary helper of the `template` integration: it keeps
working without Energy Flow Mapper. Its state is a Jinja template; unit,
device class and state class are set so the energy dashboard accepts it.
"""

from __future__ import annotations

import asyncio
from typing import Any, Literal

from homeassistant.components.sensor import SensorDeviceClass, SensorStateClass
from homeassistant.const import (
    CONF_DEVICE_CLASS,
    CONF_NAME,
    CONF_STATE,
    CONF_UNIT_OF_MEASUREMENT,
    UnitOfEnergy,
    UnitOfPower,
)
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError

from ._flow import (
    async_change_helper_options,
    async_run_helper_flow,
    helper_options,
)
from .const import DOMAIN

TEMPLATE_DOMAIN = "template"
CONF_STATE_CLASS = "state_class"
CONF_ADDITIONAL_OPTIONS = "additional_options"
CONF_AVAILABILITY = "availability"
# The availability of a helper that is switched off. A template helper whose
# state renders `none` right after a reload keeps the state it had before
# (until 2027.1); with this availability it is unavailable instead.
UNAVAILABLE = "{{ false }}"
TemplateKind = Literal["energy", "power"]
# Plain strings, as the helper UI sends them.
SENSOR_OPTIONS: dict[TemplateKind, dict[str, str]] = {
    "energy": {
        CONF_UNIT_OF_MEASUREMENT: UnitOfEnergy.KILO_WATT_HOUR.value,
        CONF_DEVICE_CLASS: SensorDeviceClass.ENERGY.value,
        # Every change is booked 1:1: a dip of an input that lags cancels
        # instead of counting as a meter reset.
        CONF_STATE_CLASS: SensorStateClass.TOTAL.value,
    },
    "power": {
        CONF_UNIT_OF_MEASUREMENT: UnitOfPower.WATT.value,
        CONF_DEVICE_CLASS: SensorDeviceClass.POWER.value,
        CONF_STATE_CLASS: SensorStateClass.MEASUREMENT.value,
    },
}


def _failed() -> HomeAssistantError:
    return HomeAssistantError(
        translation_domain=DOMAIN, translation_key="template_failed"
    )


async def _async_let_render() -> None:
    """Let a helper that was just loaded render its template.

    From 2027.1 on, Home Assistant first writes the state from before the
    reload and renders in the loop's next round. Whoever reads the state after
    a change must not get the old one.
    """
    await asyncio.sleep(0)


async def async_create_template(  # noqa: PLR0913
    hass: HomeAssistant,
    name: str,
    state: str,
    kind: TemplateKind,
    *,
    state_class: SensorStateClass | str | None = None,
    available: bool = True,
) -> tuple[str, str]:
    """Create a template sensor helper; return entry ID and entity ID.

    `kind` "energy" gives a kWh meter (`total`, or `state_class`), "power" a
    W sensor (`measurement`). Not `available`, it starts unavailable. If
    anything fails once the helper exists, it is removed again: it was made
    by this request and nobody uses it.
    """
    options: dict[str, Any] = dict(SENSOR_OPTIONS[kind])
    if state_class is not None:
        options[CONF_STATE_CLASS] = str(state_class)
    if not available:
        options[CONF_ADDITIONAL_OPTIONS] = {CONF_AVAILABILITY: UNAVAILABLE}
    created = await async_run_helper_flow(
        hass,
        TEMPLATE_DOMAIN,
        [
            {"next_step_id": "sensor"},
            {CONF_NAME: name, CONF_STATE: state, **options},
        ],
        _failed,
    )
    await _async_let_render()
    return created


def _availability(hass: HomeAssistant, entry_id: str) -> Any:
    """Return the availability template of a helper, None without one."""
    entry = hass.config_entries.async_get_entry(entry_id)
    return helper_options(entry).get(CONF_AVAILABILITY) if entry is not None else None


def is_switched_off(hass: HomeAssistant, entry_id: str) -> bool:
    """Return True if the helper is switched off (`available=False`)."""
    return bool(_availability(hass, entry_id) == UNAVAILABLE)


def own_availability(hass: HomeAssistant, entry_id: str) -> str | None:
    """Return the availability template the user gave a helper, if any."""
    value = _availability(hass, entry_id)
    return value if isinstance(value, str) and value != UNAVAILABLE else None


async def async_update_template(
    hass: HomeAssistant,
    entry_id: str,
    state: str,
    *,
    available: bool = True,
    availability: str | None = None,
) -> None:
    """Rewrite the formula of a template helper; all other options stay.

    Runs the helper's options flow, so the entry reloads and the entity keeps
    its ID, unit, device class and state class. Not `available`, the helper is
    switched off (unavailable); the caller keeps the user's own availability
    (`own_availability`) and passes it back as `availability` when the helper
    is switched on again. Anything that fails raises `template_failed`.
    """
    changes: dict[str, Any] = {CONF_STATE: state}
    if not available:
        changes[CONF_AVAILABILITY] = UNAVAILABLE
    elif is_switched_off(hass, entry_id):
        changes[CONF_AVAILABILITY] = availability
    await async_change_helper_options(hass, entry_id, changes, _failed)
    await _async_let_render()
