"""Remember which helpers the panel created, so it can label and reuse them."""

from __future__ import annotations

import logging
from collections.abc import Collection, Mapping
from typing import Any, TypedDict

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.storage import Store

from .const import (
    HELPER_RECORDS_STORAGE_KEY,
    HELPER_RECORDS_STORAGE_MINOR_VERSION,
    HELPER_RECORDS_STORAGE_VERSION,
    HELPERS_STORAGE_KEY,
    HELPERS_STORAGE_MINOR_VERSION,
    HELPERS_STORAGE_VERSION,
)

_LOGGER = logging.getLogger(__name__)

type Record = dict[str, Any]

# The kinds of record of a rest device's helpers.
REST_KINDS = ("rest_energy", "rest_power")


class CreatedHelpersData(TypedDict):
    """Content of the helpers file (the one 0.10.x knows too)."""

    entries: list[str]


class RemovedRest(TypedDict):
    """What brings a rest device back that was removed from the energy settings."""

    stat: str  # the energy entity of the device (its key)
    name: str
    power_name: str
    energy_entity: str
    power_entity: str | None
    parent: str


class HelperRecordsData(TypedDict):
    """Content of the records file."""

    # Entry ID -> what the helper was made for (`kind` and its inputs).
    records: dict[str, Record]
    # Rest devices removed from the energy settings (from version 1.2).
    removed_rests: list[RemovedRest]


class _RecordsStore(Store[HelperRecordsData]):
    """Records file; version 1.2 adds `removed_rests`."""

    async def _async_migrate_func(
        self,
        old_major_version: int,
        old_minor_version: int,
        old_data: dict[str, Any],
    ) -> dict[str, Any]:
        """Add the empty list of removed rests (1.1 -> 1.2)."""
        if isinstance(old_data, dict) and old_minor_version < 2:
            return {**old_data, "removed_rests": []}
        return old_data


class _HelpersStore(Store[CreatedHelpersData]):
    """Helpers file; versions 1.1 and 1.2 load as they are.

    1.2 also held the records. `CreatedHelpers.async_load` moves them to the
    records file before this file is saved without them, so they are kept
    here until then.
    """

    async def _async_migrate_func(
        self,
        old_major_version: int,
        old_minor_version: int,
        old_data: dict[str, Any],
    ) -> dict[str, Any]:
        """Return the data unchanged (see the class)."""
        return old_data


def _records_of(data: object) -> dict[str, Record]:
    """Return the well-formed records of a loaded file (anything else: none)."""
    raw = data.get("records") if isinstance(data, Mapping) else None
    if not isinstance(raw, dict):
        return {}
    return {
        str(entry_id): dict(record)
        for entry_id, record in raw.items()
        if isinstance(record, dict)
    }


def _removed_rests_of(data: object) -> list[RemovedRest]:
    """Return the well-formed removed rests of a loaded file (else: none)."""
    raw = data.get("removed_rests") if isinstance(data, Mapping) else None
    if not isinstance(raw, list):
        return []
    return [
        RemovedRest(
            stat=item["stat"],
            name=item["name"],
            power_name=item["power_name"],
            energy_entity=item["energy_entity"],
            power_entity=item["power_entity"],
            parent=item["parent"],
        )
        for item in raw
        if isinstance(item, dict) and _is_removed_rest(item)
    ]


def _is_removed_rest(item: dict[str, Any]) -> bool:
    """Return True if `item` has all six keys with the right types."""
    power = item.get("power_entity", 0)  # a missing key is not None
    return all(
        isinstance(item.get(key), str)
        for key in ("stat", "name", "power_name", "energy_entity", "parent")
    ) and (power is None or isinstance(power, str))


class CreatedHelpers:
    """Config entry IDs of helpers created by Energy Flow Mapper.

    Only a label: the helpers belong to Home Assistant and stay when Energy
    Flow Mapper is removed. A helper can have a record of what it was made
    for; the solar setup reuses its solar terms by it, and the hints find
    the gross meters it made.

    The records live in a file of their own (`HELPER_RECORDS_STORAGE_KEY`):
    0.10.x loads and saves the helpers file with the IDs only, and so would
    drop records kept in it. It never touches the records file. Every save
    writes the records file first, then the helpers file; removing deletes
    the helpers file first, so a crash in between leaves only records whose
    IDs are on no list. Both files are written atomically.
    """

    def __init__(self, hass: HomeAssistant) -> None:
        """Create the stores; call async_load before use."""
        self._store = _HelpersStore(
            hass,
            HELPERS_STORAGE_VERSION,
            HELPERS_STORAGE_KEY,
            minor_version=HELPERS_STORAGE_MINOR_VERSION,
            atomic_writes=True,
        )
        self._records_store = _RecordsStore(
            hass,
            HELPER_RECORDS_STORAGE_VERSION,
            HELPER_RECORDS_STORAGE_KEY,
            minor_version=HELPER_RECORDS_STORAGE_MINOR_VERSION,
            atomic_writes=True,
        )
        self._hass = hass
        self._entries: list[str] = []
        self._records: dict[str, Record] = {}
        self._removed_rests: list[RemovedRest] = []

    async def async_load(self) -> None:
        """Load both files; records of IDs not on the list are left out.

        Records still in the helpers file (1.2) move once to the records
        file, which wins where both have one. The records file is saved
        before the helpers file loses them: a crash in between loses nothing.
        """
        data: Mapping[str, Any] | None = await self._store.async_load()
        stored: object = await self._records_store.async_load()
        self._entries = list(data["entries"]) if data else []
        merged = _records_of(data) | _records_of(stored)
        self._records = {
            entry_id: record
            for entry_id, record in merged.items()
            if entry_id in self._entries
        }
        self._removed_rests = _removed_rests_of(stored)
        if data is not None and "records" in data:
            await self._save_records()
            await self._save_entries()

    def entries(self) -> list[str]:
        """Return the config entry IDs."""
        return list(self._entries)

    def records(self) -> dict[str, Record]:
        """Return entry ID -> record, for the helpers that have one."""
        return {entry_id: dict(record) for entry_id, record in self._records.items()}

    def record(self, entry_id: str) -> Record | None:
        """Return the record of one helper, or None."""
        record = self._records.get(entry_id)
        return dict(record) if record is not None else None

    def rests(self) -> list[str]:
        """Return the energy entities of the recorded rest devices.

        In the order the helpers were added.
        """
        return [
            record["stat"]
            for entry_id in self._entries
            if (record := self._records.get(entry_id)) is not None
            and record.get("kind") == "rest_energy"
            and isinstance(record.get("stat"), str)
        ]

    def rest_entities(self) -> set[str]:
        """Return the entities of every recorded rest helper, energy and power.

        As the entity registry names them now (`async_refresh_rests`).
        """
        self.async_refresh_rests()
        return {
            record["entity_id"]
            for record in self._records.values()
            if record.get("kind") in REST_KINDS
            and isinstance(record.get("entity_id"), str)
        }

    def rest_helpers(self, stat: str) -> dict[str, str]:
        """Return kind -> entry ID of the rest helpers of the device `stat`."""
        return {
            record["kind"]: entry_id
            for entry_id in self._entries
            if (record := self._records.get(entry_id)) is not None
            and record.get("kind") in REST_KINDS
            and record.get("stat") == stat
        }

    @callback
    def async_refresh_rests(self) -> None:
        """Give the rest records the entity IDs the entity registry has now.

        A renamed helper keeps its config entry, but the records (and Home
        Assistant's energy settings) still hold the old ID. The energy
        entity is also the key (`stat`) of its rest device, in the power
        record and in a removal begun. Saved soon if anything changed.
        """
        registry = er.async_get(self._hass)
        renamed: dict[str, str] = {}
        changed = False
        for entry_id, record in self._records.items():
            if record.get("kind") not in REST_KINDS:
                continue
            now = next(
                (
                    entity.entity_id
                    for entity in er.async_entries_for_config_entry(registry, entry_id)
                ),
                None,
            )
            old = record.get("entity_id")
            if now is None or now == old:
                continue
            if record.get("kind") == "rest_energy" and isinstance(old, str):
                renamed[old] = now
            self._records[entry_id] = {**record, "entity_id": now}
            changed = True
        for entry_id, record in self._records.items():
            if record.get("kind") in REST_KINDS and record.get("stat") in renamed:
                self._records[entry_id] = {**record, "stat": renamed[record["stat"]]}
        for item in self._removed_rests:
            if (new := renamed.get(item["stat"])) is not None:
                item["stat"] = item["energy_entity"] = new
        if changed:
            self._records_store.async_delay_save(self._records_data, 0)

    async def async_update_record(
        self, entry_id: str, changes: Mapping[str, Any]
    ) -> None:
        """Merge `changes` into the record of a helper; saves the records file.

        Raises `KeyError` for an ID without a record.
        """
        record = self._records[entry_id]
        self._records[entry_id] = {**record, **changes}
        await self._save_records()

    def removed_rests(self) -> list[RemovedRest]:
        """Return the rest devices removed from the energy settings."""
        return [RemovedRest(**item) for item in self._removed_rests]

    async def async_add_removed(self, item: RemovedRest) -> None:
        """Remember a removed rest device (one per `stat`); save immediately."""
        self._removed_rests = [
            old for old in self._removed_rests if old["stat"] != item["stat"]
        ]
        self._removed_rests.append(RemovedRest(**item))
        await self._save_records()

    async def async_pop_removed(self, stat: str) -> RemovedRest | None:
        """Take the removed rest device `stat` off the list and return it."""
        for item in self._removed_rests:
            if item["stat"] == stat:
                self._removed_rests.remove(item)
                await self._save_records()
                return item
        return None

    async def async_prune_removed(self, keep: Collection[str]) -> None:
        """Drop the removed rests whose `stat` is not in `keep`."""
        kept = [item for item in self._removed_rests if item["stat"] in keep]
        if len(kept) != len(self._removed_rests):
            self._removed_rests = kept
            await self._save_records()

    async def _save_entries(self) -> None:
        await self._store.async_save({"entries": self._entries})

    def _records_data(self) -> HelperRecordsData:
        return {"records": self._records, "removed_rests": self._removed_rests}

    async def _save_records(self) -> None:
        await self._records_store.async_save(self._records_data())

    async def async_add(
        self, entry_id: str, record: Mapping[str, Any] | None = None
    ) -> None:
        """Remember a created helper (and what it is for); save immediately.

        Both are taken in memory before any save, so a failed save leaves
        nothing that `async_discard` cannot forget again.
        """
        if entry_id not in self._entries:
            self._entries.append(entry_id)
        if record is not None:
            self._records[entry_id] = dict(record)
            await self._save_records()
        await self._save_entries()

    async def async_discard(self, entry_id: str) -> None:
        """Forget one helper (it was removed again) and save immediately."""
        recorded = self._records.pop(entry_id, None) is not None
        listed = entry_id in self._entries
        if listed:
            self._entries.remove(entry_id)
        if recorded:
            await self._save_records()
        if listed:
            await self._save_entries()

    async def async_undo(self, hass: HomeAssistant, entry_ids: list[str]) -> None:
        """Remove helpers made by a failed request again, newest first.

        Every helper is tried, so one failure leaves no others behind. A helper
        that cannot be removed stays recorded: it still exists and was made here.
        """
        for entry_id in reversed(entry_ids):
            try:
                await hass.config_entries.async_remove(entry_id)
            except Exception:
                _LOGGER.exception("Helper %s could not be removed", entry_id)
                continue
            try:
                await self.async_discard(entry_id)
            except Exception:
                _LOGGER.exception("Forgetting the helper %s failed", entry_id)

    async def async_remove(self) -> None:
        """Delete both files, the helpers file first; the helpers themselves stay."""
        self._entries = []
        self._records = {}
        self._removed_rests = []
        await self._store.async_remove()
        await self._records_store.async_remove()
