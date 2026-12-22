"""The Energy Flow Mapper integration."""

from __future__ import annotations

from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import issue_registry as ir
from homeassistant.helpers.typing import ConfigType

from . import energy_access, untracked_meter
from .backups import BackupStore
from .const import (
    CONF_MAX_BACKUPS,
    DEFAULT_MAX_BACKUPS,
    DOMAIN,
    ISSUE_UNSUPPORTED_ENERGY_API,
    LOGGER,
)
from .created_helpers import CreatedHelpers
from .frontend import (
    async_register_card,
    async_register_panel,
    async_register_static_path,
    async_unregister_card,
    async_unregister_panel,
)
from .group_store import GroupStore
from .models import EnergyFlowMapperConfigEntry, EnergyFlowMapperData
from .solar_places import SolarPlaceStore
from .suggestions import SuggestionStore
from .websocket import async_setup_websocket

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Register the WebSocket commands and serve the bundles (once per start)."""
    async_setup_websocket(hass)
    await async_register_static_path(hass)
    return True


async def async_setup_entry(
    hass: HomeAssistant, entry: EnergyFlowMapperConfigEntry
) -> bool:
    """Set up the integration.

    If the energy API of this Home Assistant release does not fit, the entry
    still loads and shows a repair issue; all commands then refuse to work.
    """
    supported = await energy_access.async_is_supported(hass)
    if supported:
        ir.async_delete_issue(hass, DOMAIN, ISSUE_UNSUPPORTED_ENERGY_API)
    else:
        LOGGER.error("The energy API of this Home Assistant release is not supported")
        ir.async_create_issue(
            hass,
            DOMAIN,
            ISSUE_UNSUPPORTED_ENERGY_API,
            is_fixable=False,
            severity=ir.IssueSeverity.ERROR,
            translation_key=ISSUE_UNSUPPORTED_ENERGY_API,
        )
    backups = BackupStore(
        hass, entry.options.get(CONF_MAX_BACKUPS, DEFAULT_MAX_BACKUPS)
    )
    await backups.async_load()
    helpers = CreatedHelpers(hass)
    await helpers.async_load()
    suggestions = SuggestionStore(hass)
    await suggestions.async_load()
    groups = GroupStore(hass)
    await groups.async_load()
    solar_places = SolarPlaceStore(hass)
    await solar_places.async_load()
    card_url = await async_register_card(hass)
    entry.runtime_data = EnergyFlowMapperData(
        backups=backups,
        helpers=helpers,
        suggestions=suggestions,
        groups=groups,
        solar_places=solar_places,
        supported=supported,
        card_url=card_url,
    )
    await async_register_panel(hass)
    if supported:
        await _async_keep_rests_in_line(hass, entry)
    return True


async def _async_keep_rests_in_line(
    hass: HomeAssistant, entry: EnergyFlowMapperConfigEntry
) -> None:
    """Sync the rest helpers now and after every change of the energy settings.

    The sync after setup resumes what waited before a restart. A change made
    on Home Assistant's energy page is followed without deleting anything;
    our own saves sync themselves, the second sync then finds nothing to do.
    Home Assistant awaits the listener inside its update, so the sync only
    runs as a task of the entry (it waits for the lock a save may hold). The
    listener cannot be removed again: once this load is over it does nothing.
    """
    runtime = entry.runtime_data

    def schedule() -> None:
        # Not eager: it starts once the entry is loaded.
        entry.async_create_background_task(
            hass,
            untracked_meter.async_resync(hass, runtime),
            f"{DOMAIN} rest devices",
            eager_start=False,
        )

    async def changed() -> None:
        if entry.state is ConfigEntryState.LOADED and entry.runtime_data is runtime:
            schedule()

    await energy_access.async_listen_updates(hass, changed)
    schedule()


async def async_unload_entry(
    hass: HomeAssistant, entry: EnergyFlowMapperConfigEntry
) -> bool:
    """Remove the panel and the card; backups are always saved immediately."""
    untracked_meter.async_cancel_rest_waits(entry.runtime_data)
    async_unregister_panel(hass)
    async_unregister_card(hass, entry.runtime_data.card_url)
    return True


async def async_remove_entry(
    hass: HomeAssistant, entry: EnergyFlowMapperConfigEntry
) -> None:
    """Delete the stores; energy preferences and created helpers stay."""
    await BackupStore(hass).async_remove()
    await CreatedHelpers(hass).async_remove()
    await SuggestionStore(hass).async_remove()
    await GroupStore(hass).async_remove()
    await SolarPlaceStore(hass).async_remove()
    ir.async_delete_issue(hass, DOMAIN, ISSUE_UNSUPPORTED_ENERGY_API)
