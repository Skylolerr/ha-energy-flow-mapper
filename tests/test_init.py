"""Tests for setting up and removing the integration."""

from __future__ import annotations

import asyncio
from typing import Any

import pytest
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.helpers import issue_registry as ir

from custom_components.energy_flow_mapper import energy_access, untracked_meter
from custom_components.energy_flow_mapper.const import (
    DOMAIN,
    GROUPS_STORAGE_KEY,
    HELPER_RECORDS_STORAGE_KEY,
    HELPERS_STORAGE_KEY,
    ISSUE_UNSUPPORTED_ENERGY_API,
    SOLAR_PLACES_STORAGE_KEY,
    STORAGE_KEY,
    SUGGESTIONS_STORAGE_KEY,
)

from .common import MockConfigEntry


async def test_setup_unload_and_remove(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    hass_storage: dict[str, Any],
) -> None:
    """The entry loads; removing it deletes the backups but not the energy prefs."""
    assert loaded_entry.state is ConfigEntryState.LOADED
    assert loaded_entry.runtime_data.supported
    assert loaded_entry.runtime_data.backups.entries() == []

    await loaded_entry.runtime_data.backups.async_add({}, None, None, {})
    await loaded_entry.runtime_data.helpers.async_add("helper", {"kind": "x"})
    await loaded_entry.runtime_data.suggestions.async_ignore(
        {"kind": "electricity", "stat": "a", "parent": "b"},
        {("electricity", "a"), ("electricity", "b")},
    )
    await loaded_entry.runtime_data.groups.async_save(
        {
            "electricity": [
                {
                    "id": "g",
                    "name": "K",
                    "parent": None,
                    "group": None,
                    "members": ["a"],
                }
            ],
            "water": [],
        }
    )
    await loaded_entry.runtime_data.solar_places.async_set("sensor.s", "sensor.m")
    assert STORAGE_KEY in hass_storage
    assert SOLAR_PLACES_STORAGE_KEY in hass_storage
    assert GROUPS_STORAGE_KEY in hass_storage
    assert HELPERS_STORAGE_KEY in hass_storage
    assert HELPER_RECORDS_STORAGE_KEY in hass_storage
    assert SUGGESTIONS_STORAGE_KEY in hass_storage

    assert await hass.config_entries.async_unload(loaded_entry.entry_id)
    assert loaded_entry.state is ConfigEntryState.NOT_LOADED
    # Unloading keeps every file; they are saved at once anyway.
    assert HELPERS_STORAGE_KEY in hass_storage
    assert HELPER_RECORDS_STORAGE_KEY in hass_storage
    assert SOLAR_PLACES_STORAGE_KEY in hass_storage

    await hass.config_entries.async_remove(loaded_entry.entry_id)
    await hass.async_block_till_done()
    assert STORAGE_KEY not in hass_storage
    assert HELPERS_STORAGE_KEY not in hass_storage
    assert HELPER_RECORDS_STORAGE_KEY not in hass_storage
    assert SUGGESTIONS_STORAGE_KEY not in hass_storage
    assert GROUPS_STORAGE_KEY not in hass_storage
    assert SOLAR_PLACES_STORAGE_KEY not in hass_storage
    assert "energy" in hass_storage


async def test_backups_survive_reload(
    hass: HomeAssistant, loaded_entry: MockConfigEntry
) -> None:
    """Backups are loaded again after a reload."""
    backup_id = await loaded_entry.runtime_data.backups.async_add(
        {"device_consumption": []}, "user", "Admin", {"added": 1}
    )
    assert await hass.config_entries.async_reload(loaded_entry.entry_id)
    await hass.async_block_till_done()
    entries = loaded_entry.runtime_data.backups.entries()
    assert [entry["id"] for entry in entries] == [backup_id]


async def test_unsupported_energy_api_creates_repair_issue(
    hass: HomeAssistant,
    config_entry: MockConfigEntry,
    monkeypatch: pytest.MonkeyPatch,
    issue_registry: ir.IssueRegistry,
) -> None:
    """A missing energy API keeps the entry loaded but disabled with an issue."""
    monkeypatch.setattr(
        energy_access, "REQUIRED_NAMES", ("async_get_manager", "NOT_THERE")
    )
    config_entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await hass.async_block_till_done()
    assert config_entry.state is ConfigEntryState.LOADED
    assert not config_entry.runtime_data.supported
    issue = issue_registry.async_get_issue(DOMAIN, ISSUE_UNSUPPORTED_ENERGY_API)
    assert issue is not None
    assert issue.severity is ir.IssueSeverity.ERROR
    assert issue.translation_key == ISSUE_UNSUPPORTED_ENERGY_API

    # Once the API fits again, a reload removes the issue.
    monkeypatch.undo()
    assert await hass.config_entries.async_reload(config_entry.entry_id)
    await hass.async_block_till_done()
    assert config_entry.runtime_data.supported
    assert issue_registry.async_get_issue(DOMAIN, ISSUE_UNSUPPORTED_ENERGY_API) is None


async def test_manager_without_expected_methods(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A manager without `data`/`async_update` is not supported."""

    async def fake_manager(hass: HomeAssistant) -> object:
        return object()

    monkeypatch.setattr(energy_access.energy_data, "async_get_manager", fake_manager)
    assert not await energy_access.async_is_supported(hass)


async def test_rest_sync_on_setup_and_on_every_energy_change(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Setup syncs once; every change of the energy settings syncs again.

    A listener of an entry that was unloaded or loaded again does nothing.
    """
    calls: list[object] = []

    async def resync(hass: HomeAssistant, runtime: object) -> None:
        calls.append(runtime)

    monkeypatch.setattr(untracked_meter, "async_resync", resync)
    first = loaded_entry.runtime_data
    await energy_access.async_write(hass, {"device_consumption": []})
    await hass.async_block_till_done(wait_background_tasks=True)
    assert calls == [first]

    assert await hass.config_entries.async_reload(loaded_entry.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)
    second = loaded_entry.runtime_data
    assert calls == [first, second]
    await energy_access.async_write(hass, {"device_consumption": []})
    await hass.async_block_till_done(wait_background_tasks=True)
    assert calls == [first, second, second]

    assert await hass.config_entries.async_unload(loaded_entry.entry_id)
    await energy_access.async_write(hass, {"device_consumption": []})
    await hass.async_block_till_done(wait_background_tasks=True)
    assert calls == [first, second, second]


async def test_setup_syncs_rest_helpers_in_the_background(
    hass: HomeAssistant,
    config_entry: MockConfigEntry,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The first sync does not hold up the setup."""
    started = asyncio.Event()
    release = asyncio.Event()

    async def resync(hass: HomeAssistant, runtime: object) -> None:
        started.set()
        await release.wait()

    monkeypatch.setattr(untracked_meter, "async_resync", resync)
    config_entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    assert config_entry.state is ConfigEntryState.LOADED
    await started.wait()
    release.set()
    await hass.async_block_till_done(wait_background_tasks=True)


async def test_unsupported_energy_api_does_not_sync(
    hass: HomeAssistant,
    config_entry: MockConfigEntry,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Without a fitting energy API nothing listens and nothing syncs."""
    calls: list[object] = []

    async def resync(hass: HomeAssistant, runtime: object) -> None:
        calls.append(runtime)

    monkeypatch.setattr(untracked_meter, "async_resync", resync)
    monkeypatch.setattr(
        energy_access, "REQUIRED_NAMES", ("async_get_manager", "NOT_THERE")
    )
    config_entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await energy_access.async_write(hass, {"device_consumption": []})
    await hass.async_block_till_done(wait_background_tasks=True)
    assert calls == []
