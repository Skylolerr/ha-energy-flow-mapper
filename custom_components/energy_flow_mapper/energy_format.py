"""Translate the energy preferences of Home Assistant 2027.1 and newer.

Home Assistant 2027.1 keeps one list of `sources` and one of `devices`, each
entry tagged with its `resource`. Everything else in this integration (also
its backups, exports and the panel) uses the lists of the releases before.
This module translates between both; it needs no Home Assistant imports.

What the integration does not know, such as heat, is left out when reading
and kept as it is when writing.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any, Final

from .hierarchy import KEY_DEVICES, KEY_DEVICES_GAS, KEY_DEVICES_WATER, KEY_SOURCES

NATIVE_SOURCES: Final = "sources"
NATIVE_DEVICES: Final = "devices"

# Our source type -> Home Assistant's (resource, type)
_SOURCE_TYPES: Final[dict[str, tuple[str, str]]] = {
    "grid": ("electricity", "meter"),
    "solar": ("electricity", "production"),
    "battery": ("electricity", "storage"),
    "home": ("electricity", "home"),
    "gas": ("gas", "meter"),
    "water": ("water", "meter"),
}
_OWN_TYPES: Final[dict[tuple[Any, Any], str]] = {
    native: own for own, native in _SOURCE_TYPES.items()
}

_DEVICE_RESOURCES: Final[dict[str, str]] = {
    KEY_DEVICES: "electricity",
    KEY_DEVICES_WATER: "water",
    KEY_DEVICES_GAS: "gas",
}
_DEVICE_KEYS: Final = {resource: key for key, resource in _DEVICE_RESOURCES.items()}


def _own_type(source: Mapping[str, Any]) -> str | None:
    """Return our type of a source of Home Assistant, None if we have none."""
    return _OWN_TYPES.get((source.get("resource"), source.get("type")))


def _source_from_native(source: Mapping[str, Any], own_type: str) -> dict[str, Any]:
    own = {key: value for key, value in source.items() if key != "resource"}
    own["type"] = own_type
    if "rate_config" in own:
        own["power_config"] = own.pop("rate_config")
    return own


def _source_to_native(source: Any) -> Any:
    """Return a source in Home Assistant's format.

    A source without one of our types (a malformed import) gets no resource,
    so that Home Assistant's schema rejects it.
    """
    if not isinstance(source, Mapping):
        return source
    native = {key: value for key, value in source.items() if key != "resource"}
    own_type = source.get("type")
    if isinstance(own_type, str) and own_type in _SOURCE_TYPES:
        native["resource"], native["type"] = _SOURCE_TYPES[own_type]
    if "power_config" in native:
        native["rate_config"] = native.pop("power_config")
    return native


def list_to_native(key: str, entries: Any) -> Any:
    """Return one of our lists with its entries in Home Assistant's format.

    What is malformed stays so, Home Assistant's schemas report it.
    """
    if not isinstance(entries, list):
        return entries
    if key == KEY_SOURCES:
        return [_source_to_native(source) for source in entries]
    resource = _DEVICE_RESOURCES[key]
    return [
        {**device, "resource": resource} if isinstance(device, Mapping) else device
        for device in entries
    ]


def prefs_from_native(data: Mapping[str, Any]) -> dict[str, Any]:
    """Return our lists from Home Assistant's preferences."""
    prefs: dict[str, Any] = {key: [] for key in (KEY_SOURCES, *_DEVICE_RESOURCES)}
    for source in data.get(NATIVE_SOURCES, []):
        if (own_type := _own_type(source)) is not None:
            prefs[KEY_SOURCES].append(_source_from_native(source, own_type))
    for device in data.get(NATIVE_DEVICES, []):
        if (key := _DEVICE_KEYS.get(device.get("resource"))) is not None:
            prefs[key].append(
                {name: value for name, value in device.items() if name != "resource"}
            )
    return prefs


def merge_update(
    update: Mapping[str, list[Any]], current: Mapping[str, Any]
) -> dict[str, list[Any]]:
    """Return the complete lists to write to Home Assistant.

    `update` holds our keys with entries in Home Assistant's format already,
    `current` are its preferences. Home Assistant replaces a list as a whole,
    so everything `update` does not cover is taken from `current`.
    """
    merged: dict[str, list[Any]] = {}
    if KEY_SOURCES in update:
        hidden = [s for s in current.get(NATIVE_SOURCES, []) if _own_type(s) is None]
        merged[NATIVE_SOURCES] = [*update[KEY_SOURCES], *hidden]
    if keys := [key for key in _DEVICE_RESOURCES if key in update]:
        replaced = {_DEVICE_RESOURCES[key] for key in keys}
        merged[NATIVE_DEVICES] = [
            *(
                device
                for device in current.get(NATIVE_DEVICES, [])
                if device.get("resource") not in replaced
            ),
            *(device for key in keys for device in update[key]),
        ]
    return merged


def validation_from_native(
    result: Mapping[str, list[Any]], data: Mapping[str, Any]
) -> dict[str, list[Any]]:
    """Return Home Assistant's messages per entry of our lists.

    `data` are the preferences that were checked. Raises ValueError when the
    result has another number of entries: the messages would be shown at the
    wrong blocks.
    """
    issues: dict[str, list[Any]] = {
        key: [] for key in (KEY_SOURCES, *_DEVICE_RESOURCES)
    }
    for source, entry in zip(data[NATIVE_SOURCES], result[NATIVE_SOURCES], strict=True):
        if _own_type(source) is not None:
            issues[KEY_SOURCES].append(entry)
    for device, entry in zip(data[NATIVE_DEVICES], result[NATIVE_DEVICES], strict=True):
        if (key := _DEVICE_KEYS.get(device.get("resource"))) is not None:
            issues[key].append(entry)
    return issues
