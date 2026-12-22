"""Read and write Home Assistant's energy preferences.

This is the only module that uses internals of the `energy` integration. Every
write goes through the same schemas the energy settings page uses, and always
contains complete lists, because the energy manager replaces each key it gets.
"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Awaitable, Callable, Mapping
from copy import deepcopy
from typing import Any

import probatio as vol
from homeassistant.components.energy import data as energy_data
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError

from .const import DOMAIN
from .hierarchy import (
    KEY_DEVICES,
    KEY_DEVICES_GAS,
    KEY_DEVICES_WATER,
    KEY_SOURCES,
    prefs_hash,
)

_LOGGER = logging.getLogger(__name__)

# Longest wait for HA's check; a busy recorder must not keep the panel or the
# cards waiting, the messages are extra information.
VALIDATION_TIMEOUT = 10

# Failures already logged, so a validation that keeps failing (for example
# while the recorder starts) is reported once and not on every request.
_LOGGED: set[str] = set()

REQUIRED_NAMES = (
    "async_get_manager",
    "DEVICE_CONSUMPTION_SCHEMA",
    "ENERGY_SOURCE_SCHEMA",
)


class PrefsChangedError(Exception):
    """The preferences changed since they were read; nothing was written."""


def _empty_prefs() -> dict[str, Any]:
    empty: dict[str, Any] = {KEY_SOURCES: [], KEY_DEVICES: [], KEY_DEVICES_WATER: []}
    if gas_devices_supported():
        empty[KEY_DEVICES_GAS] = []
    return empty


def _prefs(manager: Any) -> dict[str, Any]:
    if manager.data is None:
        return _empty_prefs()
    return _empty_prefs() | deepcopy(dict(manager.data))


def unsupported_error() -> HomeAssistantError:
    """Return the error raised when the energy API does not fit."""
    return HomeAssistantError(
        translation_domain=DOMAIN, translation_key="unsupported_energy_api"
    )


def gas_devices_supported() -> bool:
    """Return True if this release has gas devices (2026.12 and newer)."""
    return "device_consumption_gas" in getattr(
        energy_data.EnergyPreferences, "__annotations__", {}
    )


def home_supported() -> bool:
    """Return True if this release knows the home meter (2026.11 and newer)."""
    return hasattr(energy_data, "HOME_SOURCE_SCHEMA")


async def async_is_supported(hass: HomeAssistant) -> bool:
    """Return True if this Home Assistant release has the expected energy API."""
    if any(not hasattr(energy_data, name) for name in REQUIRED_NAMES):
        return False
    manager = await energy_data.async_get_manager(hass)
    return hasattr(manager, "data") and callable(getattr(manager, "async_update", None))


async def async_get_prefs(hass: HomeAssistant) -> dict[str, Any]:
    """Return a fresh deep copy of the energy preferences.

    An energy dashboard that was never set up counts as empty configuration.
    """
    return _prefs(await energy_data.async_get_manager(hass))


async def async_listen_updates(
    hass: HomeAssistant, listener: Callable[[], Awaitable[None]]
) -> None:
    """Await `listener` after every change of the energy settings, ours too.

    Home Assistant awaits it inside its own update, so it must return quickly.
    There is no way to stop listening: a listener must check itself whether
    it is still wanted. A manager without listeners is left alone.
    """
    manager = await energy_data.async_get_manager(hass)
    listen = getattr(manager, "async_listen_updates", None)
    if callable(listen):
        listen(listener)


def validate(update: Mapping[str, list[Any]]) -> dict[str, Any]:
    """Check complete lists with Home Assistant's own schemas.

    Returns the validated lists, or raises when Home Assistant rejects them.
    """
    device_list = vol.Schema([energy_data.DEVICE_CONSUMPTION_SCHEMA])
    schemas: dict[str, Callable[[Any], Any]] = {
        KEY_SOURCES: energy_data.ENERGY_SOURCE_SCHEMA,
        KEY_DEVICES: device_list,
        KEY_DEVICES_WATER: device_list,
        KEY_DEVICES_GAS: device_list,
    }
    validated: dict[str, Any] = {}
    for key, value in update.items():
        try:
            validated[key] = schemas[key](deepcopy(value))
        except vol.Invalid as err:
            raise HomeAssistantError(
                translation_domain=DOMAIN,
                translation_key="rejected_by_home_assistant",
                translation_placeholders={"error": str(err)},
            ) from err
    return validated


def schema_error(update: Mapping[str, list[Any]]) -> str | None:
    """Return Home Assistant's (English) message if it rejects the lists."""
    try:
        validate(update)
    except HomeAssistantError as err:
        return (err.translation_placeholders or {}).get("error", str(err))
    return None


async def async_write(
    hass: HomeAssistant,
    update: Mapping[str, list[Any]],
    expected_hash: str | None = None,
) -> None:
    """Validate complete lists with Home Assistant's own schemas and store them.

    With `expected_hash`, raise PrefsChangedError instead of writing when the
    current preferences no longer have that hash. Nothing awaits between that
    check and the start of the update.
    """
    validated = validate(update)
    manager = await energy_data.async_get_manager(hass)
    if expected_hash is not None and prefs_hash(_prefs(manager)) != expected_hash:
        raise PrefsChangedError
    await manager.async_update(validated)  # type: ignore[arg-type]


def _plain_issue(issue: Mapping[str, Any]) -> dict[str, Any]:
    return {
        "type": issue["type"],
        "affected_entities": sorted(
            ([entity, detail] for entity, detail in issue["affected_entities"]),
            key=lambda item: (str(item[0]), str(item[1])),
        ),
        "translation_placeholders": issue.get("translation_placeholders"),
    }


async def async_validation(hass: HomeAssistant) -> dict[str, Any] | None:
    """Return Home Assistant's own check of the energy dashboard, or None.

    The same as the energy settings page shows, per list and entry index,
    with lists instead of sets. Any failure gives None: the messages are
    extra information and must never break the panel or the card.
    """
    try:
        # Imported here: a release that moves HA's check must not stop the
        # integration from loading, it only loses these messages.
        from homeassistant.components.energy import (  # noqa: PLC0415
            validate as energy_validate,
        )

        async with asyncio.timeout(VALIDATION_TIMEOUT):
            result = (await energy_validate.async_validate(hass)).as_dict()
        return {
            key: [[_plain_issue(issue) for issue in issues] for issues in lists]
            for key, lists in result.items()
        }
    except Exception:
        if "validation" not in _LOGGED:
            _LOGGED.add("validation")
            # Usually the recorder is not ready yet after a restart; the
            # messages are extra information, so this is no warning.
            _LOGGER.debug(
                "Home Assistant's energy validation failed; its messages are not shown",
                exc_info=True,
            )
        return None
