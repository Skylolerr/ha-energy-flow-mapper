"""Tests for the list of helpers created by the panel."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from custom_components.energy_flow_mapper.const import (
    HELPER_RECORDS_STORAGE_KEY,
    HELPERS_STORAGE_KEY,
)
from custom_components.energy_flow_mapper.created_helpers import CreatedHelpers

from .common import MockConfigEntry, async_fire_time_changed


def _file(key: str, data: dict[str, Any], minor: int = 1) -> dict[str, Any]:
    """Return a store file as Home Assistant writes it."""
    return {"version": 1, "minor_version": minor, "key": key, "data": data}


async def test_add_reload_and_remove(
    hass: HomeAssistant, hass_storage: dict[str, Any]
) -> None:
    """IDs are saved at once, kept unique, reloaded and deleted with the store."""
    store = CreatedHelpers(hass)
    await store.async_load()
    assert store.entries() == []
    await store.async_add("a")
    await store.async_add("a")
    await store.async_add("b", {"kind": "x"})
    assert hass_storage[HELPERS_STORAGE_KEY]["data"] == {"entries": ["a", "b"]}

    reloaded = CreatedHelpers(hass)
    await reloaded.async_load()
    assert reloaded.entries() == ["a", "b"]

    await reloaded.async_remove()
    assert reloaded.entries() == []
    assert reloaded.records() == {}
    assert HELPERS_STORAGE_KEY not in hass_storage
    assert HELPER_RECORDS_STORAGE_KEY not in hass_storage


async def test_discard_forgets_one_id(
    hass: HomeAssistant, hass_storage: dict[str, Any]
) -> None:
    """A discarded ID is saved away at once; an unknown one changes nothing."""
    store = CreatedHelpers(hass)
    await store.async_load()
    await store.async_add("a")
    await store.async_add("b")
    await store.async_discard("a")
    await store.async_discard("zzz")
    assert store.entries() == ["b"]
    assert hass_storage[HELPERS_STORAGE_KEY]["data"] == {"entries": ["b"]}
    # Helpers without a record never write the records file.
    assert HELPER_RECORDS_STORAGE_KEY not in hass_storage


async def test_records_kept_in_their_own_file(
    hass: HomeAssistant, hass_storage: dict[str, Any]
) -> None:
    """What a helper is for is saved in the records file, reloaded, forgotten."""
    store = CreatedHelpers(hass)
    await store.async_load()
    await store.async_add("a", {"kind": "solar_power", "power": "sensor.p"})
    await store.async_add("b")
    assert store.record("a") == {"kind": "solar_power", "power": "sensor.p"}
    assert store.record("b") is None
    assert hass_storage[HELPERS_STORAGE_KEY]["minor_version"] == 3
    assert hass_storage[HELPERS_STORAGE_KEY]["data"] == {"entries": ["a", "b"]}
    assert hass_storage[HELPER_RECORDS_STORAGE_KEY]["version"] == 1
    assert hass_storage[HELPER_RECORDS_STORAGE_KEY]["minor_version"] == 2
    assert hass_storage[HELPER_RECORDS_STORAGE_KEY]["data"] == {
        "records": {"a": {"kind": "solar_power", "power": "sensor.p"}},
        "removed_rests": [],
    }
    reloaded = CreatedHelpers(hass)
    await reloaded.async_load()
    assert reloaded.records() == {"a": {"kind": "solar_power", "power": "sensor.p"}}
    await reloaded.async_discard("a")
    assert reloaded.records() == {}
    assert reloaded.entries() == ["b"]
    assert hass_storage[HELPER_RECORDS_STORAGE_KEY]["data"] == {
        "records": {},
        "removed_rests": [],
    }
    assert hass_storage[HELPERS_STORAGE_KEY]["data"] == {"entries": ["b"]}


async def test_migrates_version_1_1(
    hass: HomeAssistant, hass_storage: dict[str, Any]
) -> None:
    """A file of version 1.1 (IDs only) loads with no records and is migrated."""
    hass_storage[HELPERS_STORAGE_KEY] = _file(HELPERS_STORAGE_KEY, {"entries": ["a"]})
    store = CreatedHelpers(hass)
    await store.async_load()
    assert store.entries() == ["a"]
    assert store.records() == {}
    assert hass_storage[HELPERS_STORAGE_KEY]["minor_version"] == 3
    assert hass_storage[HELPERS_STORAGE_KEY]["data"] == {"entries": ["a"]}
    assert HELPER_RECORDS_STORAGE_KEY not in hass_storage


async def test_migrates_version_1_2_records_to_their_own_file(
    hass: HomeAssistant, hass_storage: dict[str, Any]
) -> None:
    """The records of a 1.2 file move once to the records file; 1.3 has none."""
    records = {"a": {"kind": "gross_energy", "stat": "sensor.main_energy"}}
    hass_storage[HELPERS_STORAGE_KEY] = _file(
        HELPERS_STORAGE_KEY, {"entries": ["a", "b"], "records": records}, minor=2
    )
    store = CreatedHelpers(hass)
    await store.async_load()
    assert store.entries() == ["a", "b"]
    assert store.records() == records
    assert hass_storage[HELPERS_STORAGE_KEY]["minor_version"] == 3
    assert hass_storage[HELPERS_STORAGE_KEY]["data"] == {"entries": ["a", "b"]}
    assert hass_storage[HELPER_RECORDS_STORAGE_KEY]["data"] == {
        "records": records,
        "removed_rests": [],
    }

    reloaded = CreatedHelpers(hass)
    await reloaded.async_load()
    assert reloaded.records() == records


async def test_records_file_wins_and_others_are_merged(
    hass: HomeAssistant, hass_storage: dict[str, Any]
) -> None:
    """Both files with records: the records file wins, the rest is added."""
    hass_storage[HELPERS_STORAGE_KEY] = _file(
        HELPERS_STORAGE_KEY,
        {
            "entries": ["a", "b", "c"],
            "records": {"a": {"kind": "old"}, "b": {"kind": "only_here"}},
        },
        minor=3,
    )
    hass_storage[HELPER_RECORDS_STORAGE_KEY] = _file(
        HELPER_RECORDS_STORAGE_KEY,
        {"records": {"a": {"kind": "new"}, "c": {"kind": "kept"}}},
    )
    store = CreatedHelpers(hass)
    await store.async_load()
    expected = {"a": {"kind": "new"}, "b": {"kind": "only_here"}, "c": {"kind": "kept"}}
    assert store.records() == expected
    assert hass_storage[HELPER_RECORDS_STORAGE_KEY]["data"] == {
        "records": expected,
        "removed_rests": [],
    }
    assert hass_storage[HELPERS_STORAGE_KEY]["data"] == {"entries": ["a", "b", "c"]}


async def test_move_writes_the_records_file_first(
    hass: HomeAssistant,
    hass_storage: dict[str, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A crash before the helpers file loses its records loses nothing."""
    records = {"a": {"kind": "solar_energy", "power": "sensor.p"}}
    hass_storage[HELPERS_STORAGE_KEY] = _file(
        HELPERS_STORAGE_KEY, {"entries": ["a"], "records": records}, minor=2
    )
    original = Store.async_save

    async def crash(self: Store[Any], data: Any) -> None:
        if self.key == HELPERS_STORAGE_KEY and "records" not in data:
            raise OSError("power cut")
        await original(self, data)

    monkeypatch.setattr(Store, "async_save", crash)
    with pytest.raises(OSError, match="power cut"):
        await CreatedHelpers(hass).async_load()
    assert hass_storage[HELPER_RECORDS_STORAGE_KEY]["data"] == {
        "records": records,
        "removed_rests": [],
    }
    assert hass_storage[HELPERS_STORAGE_KEY]["data"]["records"] == records

    monkeypatch.undo()
    store = CreatedHelpers(hass)
    await store.async_load()
    assert store.records() == records
    assert hass_storage[HELPERS_STORAGE_KEY]["data"] == {"entries": ["a"]}


async def test_damaged_records_are_left_out(
    hass: HomeAssistant, hass_storage: dict[str, Any]
) -> None:
    """Records of unknown helpers or of the wrong shape are dropped on load."""
    hass_storage[HELPERS_STORAGE_KEY] = _file(
        HELPERS_STORAGE_KEY,
        {
            "entries": ["a", "b", "d"],
            "records": {"a": {"kind": "x"}, "b": "nope", "c": {"kind": "y"}},
        },
        minor=2,
    )
    hass_storage[HELPER_RECORDS_STORAGE_KEY] = _file(
        HELPER_RECORDS_STORAGE_KEY,
        {"records": {"d": {"kind": "z"}, "e": {"kind": "gone"}, "b": 3}},
    )
    store = CreatedHelpers(hass)
    await store.async_load()
    assert store.records() == {"a": {"kind": "x"}, "d": {"kind": "z"}}


@pytest.mark.parametrize("data", [{"records": ["a"]}, ["a"], "x", 3])
async def test_damaged_records_file_is_read_as_empty(
    hass: HomeAssistant, hass_storage: dict[str, Any], data: Any
) -> None:
    """A records file without a records mapping gives no records, and loads."""
    hass_storage[HELPERS_STORAGE_KEY] = _file(
        HELPERS_STORAGE_KEY, {"entries": ["a"]}, minor=3
    )
    hass_storage[HELPER_RECORDS_STORAGE_KEY] = _file(HELPER_RECORDS_STORAGE_KEY, data)
    store = CreatedHelpers(hass)
    await store.async_load()
    assert store.entries() == ["a"]
    assert store.records() == {}


async def test_newer_minor_version_is_read_as_it_is(
    hass: HomeAssistant, hass_storage: dict[str, Any]
) -> None:
    """A file a newer release wrote (version 1.4) loads with what it knows."""
    hass_storage[HELPERS_STORAGE_KEY] = _file(
        HELPERS_STORAGE_KEY, {"entries": ["a"], "more": 1}, minor=4
    )
    hass_storage[HELPER_RECORDS_STORAGE_KEY] = _file(
        HELPER_RECORDS_STORAGE_KEY, {"records": {"a": {"kind": "x"}}}, minor=2
    )
    store = CreatedHelpers(hass)
    await store.async_load()
    assert store.entries() == ["a"]
    assert store.records() == {"a": {"kind": "x"}}


async def _save_as_0_10(hass: HomeAssistant, new_entry: str) -> None:
    """Do what release 0.10.x does with the helpers file.

    Its store is a plain `Store(hass, 1, key)` (version 1.1): it loads a file
    of the same major version as it is, and its own saves write the IDs only.
    """
    old: Store[dict[str, Any]] = Store(hass, 1, HELPERS_STORAGE_KEY)
    data = await old.async_load()
    entries = list(data["entries"]) if data else []
    entries.append(new_entry)
    await old.async_save({"entries": entries})


async def test_records_survive_a_downgrade_to_0_10(
    hass: HomeAssistant, hass_storage: dict[str, Any]
) -> None:
    """0.10.x saving the helpers file keeps the records; 0.11 finds them again."""
    new = CreatedHelpers(hass)
    await new.async_load()
    gross = {"kind": "gross_energy", "stat": "sensor.main_energy", "method": "em"}
    term = {"kind": "solar_energy", "power": "sensor.solar_power", "template": "t"}
    await new.async_add("gross1", gross)
    await new.async_add("term1", term)

    await _save_as_0_10(hass, "integral_made_in_0_10")
    assert hass_storage[HELPERS_STORAGE_KEY]["minor_version"] == 1
    assert hass_storage[HELPERS_STORAGE_KEY]["data"] == {
        "entries": ["gross1", "term1", "integral_made_in_0_10"]
    }

    again = CreatedHelpers(hass)  # back on 0.11
    await again.async_load()
    assert again.entries() == ["gross1", "term1", "integral_made_in_0_10"]
    assert again.records() == {"gross1": gross, "term1": term}
    assert hass_storage[HELPERS_STORAGE_KEY]["minor_version"] == 3


REC = {"kind": "gross_energy", "stat": "sensor.main_energy", "method": "em"}


def _failing(monkeypatch: pytest.MonkeyPatch, method: str, key: str) -> None:
    """Make `Store.<method>` raise for the file `key` (a full disk, a power cut)."""
    original = getattr(Store, method)

    async def fail(self: Store[Any], *args: Any) -> None:
        if self.key == key:
            raise OSError("power cut")
        await original(self, *args)

    monkeypatch.setattr(Store, method, fail)


async def test_add_writes_the_records_file_first(
    hass: HomeAssistant,
    hass_storage: dict[str, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A crash before the helpers file is written finds the record saved."""
    store = CreatedHelpers(hass)
    await store.async_load()
    _failing(monkeypatch, "async_save", HELPERS_STORAGE_KEY)
    with pytest.raises(OSError, match="power cut"):
        await store.async_add("g", REC)
    assert hass_storage[HELPER_RECORDS_STORAGE_KEY]["data"] == {
        "records": {"g": REC},
        "removed_rests": [],
    }
    assert HELPERS_STORAGE_KEY not in hass_storage


async def test_discard_after_a_failed_records_save(
    hass: HomeAssistant,
    hass_storage: dict[str, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The setup's undo of a helper whose records save failed forgets it all."""
    store = CreatedHelpers(hass)
    await store.async_load()
    _failing(monkeypatch, "async_save", HELPER_RECORDS_STORAGE_KEY)
    with pytest.raises(OSError, match="power cut"):
        await store.async_add("g", REC)
    monkeypatch.undo()
    await store.async_discard("g")
    assert store.records() == {}
    assert store.entries() == []
    assert hass_storage[HELPER_RECORDS_STORAGE_KEY]["data"] == {
        "records": {},
        "removed_rests": [],
    }
    assert hass_storage[HELPERS_STORAGE_KEY]["data"] == {"entries": []}


async def test_discard_forgets_a_record_of_an_unlisted_id(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A record without its ID on the list is forgotten as well."""
    store = CreatedHelpers(hass)
    await store.async_load()
    await store.async_add("g", REC)
    monkeypatch.setattr(store, "_entries", [])
    await store.async_discard("g")
    assert store.records() == {}


async def test_remove_deletes_the_helpers_file_first(
    hass: HomeAssistant,
    hass_storage: dict[str, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A crash in between leaves only the records file, whose records are dead."""
    store = CreatedHelpers(hass)
    await store.async_load()
    await store.async_add("g", REC)
    _failing(monkeypatch, "async_remove", HELPER_RECORDS_STORAGE_KEY)
    with pytest.raises(OSError, match="power cut"):
        await store.async_remove()
    assert HELPERS_STORAGE_KEY not in hass_storage
    assert HELPER_RECORDS_STORAGE_KEY in hass_storage
    monkeypatch.undo()
    again = CreatedHelpers(hass)
    await again.async_load()
    assert again.entries() == []
    assert again.records() == {}


async def test_both_files_are_written_atomically(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A power cut during a write cannot leave a truncated file."""
    atomic: dict[str, bool] = {}
    original = Store.__init__

    def init(self: Store[Any], *args: Any, **kwargs: Any) -> None:
        original(self, *args, **kwargs)
        atomic[self.key] = kwargs.get("atomic_writes", False)

    monkeypatch.setattr(Store, "__init__", init)
    CreatedHelpers(hass)
    assert atomic == {HELPERS_STORAGE_KEY: True, HELPER_RECORDS_STORAGE_KEY: True}


def _rest(stat: str, **changes: Any) -> dict[str, Any]:
    """Return a record of a rest helper."""
    return {
        "kind": "rest_energy",
        "stat": stat,
        "entity_id": f"sensor.{stat}_rest",
        "offset": 0.0,
        "inputs": [["sensor.main", 1]],
        "pending": False,
    } | changes


def _removed(stat: str, **changes: Any) -> dict[str, Any]:
    """Return a removed rest device."""
    return {
        "stat": stat,
        "name": "Rest",
        "power_name": "Rest power",
        "energy_entity": f"sensor.{stat}_rest",
        "power_entity": f"sensor.{stat}_rest_power",
        "parent": "sensor.main",
    } | changes


async def test_rest_records_roundtrip(
    hass: HomeAssistant, hass_storage: dict[str, Any]
) -> None:
    """Rest records are listed in creation order, found by device and updated."""
    store = CreatedHelpers(hass)
    await store.async_load()
    await store.async_add("e1", _rest("sensor.d1"))
    await store.async_add("other", {"kind": "gross_energy", "stat": "sensor.d1"})
    await store.async_add("p1", _rest("sensor.d1", kind="rest_power"))
    await store.async_add("e2", _rest("sensor.d2"))
    await store.async_add("plain")
    assert store.rests() == ["sensor.d1", "sensor.d2"]
    assert store.rest_helpers("sensor.d1") == {
        "rest_energy": "e1",
        "rest_power": "p1",
    }
    assert store.rest_helpers("sensor.d2") == {"rest_energy": "e2"}
    assert store.rest_helpers("sensor.none") == {}

    await store.async_update_record("e1", {"offset": 1.5, "pending": True})
    updated = store.record("e1")
    assert updated is not None
    assert updated["offset"] == 1.5
    assert updated["pending"] is True
    assert updated["inputs"] == [["sensor.main", 1]]
    saved = hass_storage[HELPER_RECORDS_STORAGE_KEY]["data"]["records"]["e1"]
    assert saved["offset"] == 1.5

    with pytest.raises(KeyError):
        await store.async_update_record("plain", {"offset": 1})
    with pytest.raises(KeyError):
        await store.async_update_record("unknown", {"offset": 1})

    reloaded = CreatedHelpers(hass)
    await reloaded.async_load()
    assert reloaded.rests() == ["sensor.d1", "sensor.d2"]
    assert reloaded.rest_helpers("sensor.d1") == {
        "rest_energy": "e1",
        "rest_power": "p1",
    }
    await reloaded.async_discard("e1")
    assert reloaded.rests() == ["sensor.d2"]


async def test_removed_rests_roundtrip_and_prune(
    hass: HomeAssistant, hass_storage: dict[str, Any]
) -> None:
    """Removed rest devices are saved, replaced per device, popped and pruned."""
    store = CreatedHelpers(hass)
    await store.async_load()
    assert store.removed_rests() == []
    await store.async_add_removed(_removed("sensor.d1"))  # type: ignore[arg-type]
    await store.async_add_removed(_removed("sensor.d2"))  # type: ignore[arg-type]
    await store.async_add_removed(_removed("sensor.d1", name="New"))  # type: ignore[arg-type]
    assert [item["stat"] for item in store.removed_rests()] == [
        "sensor.d2",
        "sensor.d1",
    ]
    assert hass_storage[HELPER_RECORDS_STORAGE_KEY]["data"]["removed_rests"] == (
        store.removed_rests()
    )
    # Callers get copies.
    store.removed_rests()[0]["name"] = "changed"
    assert store.removed_rests()[0]["name"] == "Rest"

    reloaded = CreatedHelpers(hass)
    await reloaded.async_load()
    assert reloaded.removed_rests() == store.removed_rests()

    assert await reloaded.async_pop_removed("sensor.none") is None
    popped = await reloaded.async_pop_removed("sensor.d1")
    assert popped == _removed("sensor.d1", name="New")
    assert [item["stat"] for item in reloaded.removed_rests()] == ["sensor.d2"]
    assert await reloaded.async_pop_removed("sensor.d1") is None

    await reloaded.async_add_removed(_removed("sensor.d3"))  # type: ignore[arg-type]
    await reloaded.async_prune_removed({"sensor.d2", "sensor.zzz"})
    assert [item["stat"] for item in reloaded.removed_rests()] == ["sensor.d2"]
    saved = hass_storage[HELPER_RECORDS_STORAGE_KEY]["data"]["removed_rests"]
    assert [item["stat"] for item in saved] == ["sensor.d2"]

    # Nothing to drop: no save.
    del hass_storage[HELPER_RECORDS_STORAGE_KEY]
    await reloaded.async_prune_removed({"sensor.d2"})
    assert HELPER_RECORDS_STORAGE_KEY not in hass_storage

    await reloaded.async_remove()
    assert reloaded.removed_rests() == []
    assert HELPER_RECORDS_STORAGE_KEY not in hass_storage


async def test_records_migrate_to_minor_2(
    hass: HomeAssistant, hass_storage: dict[str, Any]
) -> None:
    """A records file of version 1.1 loads with no removed rests, saved as 1.2."""
    hass_storage[HELPERS_STORAGE_KEY] = _file(
        HELPERS_STORAGE_KEY, {"entries": ["a"]}, minor=3
    )
    hass_storage[HELPER_RECORDS_STORAGE_KEY] = _file(
        HELPER_RECORDS_STORAGE_KEY, {"records": {"a": {"kind": "x"}}}
    )
    store = CreatedHelpers(hass)
    await store.async_load()
    assert store.records() == {"a": {"kind": "x"}}
    assert store.removed_rests() == []
    await store.async_add_removed(_removed("sensor.d1"))  # type: ignore[arg-type]
    saved = hass_storage[HELPER_RECORDS_STORAGE_KEY]
    assert saved["version"] == 1
    assert saved["minor_version"] == 2
    assert saved["data"]["records"] == {"a": {"kind": "x"}}
    assert len(saved["data"]["removed_rests"]) == 1


@pytest.mark.parametrize(
    "raw",
    [
        None,
        "x",
        {"stat": "s"},
        [3, {"no": "stat"}, {"stat": 4}],
        [{k: v for k, v in _removed("s").items() if k != "parent"}],
        [{k: v for k, v in _removed("s").items() if k != "power_entity"}],
        [_removed("s", power_entity=5)],
        [_removed("s", name=None)],
    ],
)
async def test_damaged_removed_rests_are_left_out(
    hass: HomeAssistant, hass_storage: dict[str, Any], raw: Any
) -> None:
    """A removed_rests value of the wrong shape reads as empty."""
    hass_storage[HELPERS_STORAGE_KEY] = _file(
        HELPERS_STORAGE_KEY, {"entries": []}, minor=3
    )
    hass_storage[HELPER_RECORDS_STORAGE_KEY] = _file(
        HELPER_RECORDS_STORAGE_KEY, {"records": {}, "removed_rests": raw}, minor=2
    )
    store = CreatedHelpers(hass)
    await store.async_load()
    assert store.removed_rests() == []


async def test_refresh_rests_follows_renamed_entities(
    hass: HomeAssistant, hass_storage: dict[str, Any]
) -> None:
    """Renamed rest helpers: entity, `stat` and a removal begun take the new ID."""
    registry = er.async_get(hass)
    energy_entry = MockConfigEntry(domain="template", entry_id="energy")
    power_entry = MockConfigEntry(domain="template", entry_id="power")
    other_entry = MockConfigEntry(domain="template", entry_id="other")
    for entry in (energy_entry, power_entry, other_entry):
        entry.add_to_hass(hass)
    registry.async_get_or_create(
        "sensor", "template", "e", config_entry=energy_entry, suggested_object_id="r"
    )
    registry.async_get_or_create(
        "sensor", "template", "p", config_entry=power_entry, suggested_object_id="r_w"
    )
    registry.async_get_or_create(
        "sensor", "template", "o", config_entry=other_entry, suggested_object_id="o"
    )
    store = CreatedHelpers(hass)
    await store.async_load()
    await store.async_add(
        "energy", {"kind": "rest_energy", "stat": "sensor.r", "entity_id": "sensor.r"}
    )
    await store.async_add(
        "power", {"kind": "rest_power", "stat": "sensor.r", "entity_id": "sensor.r_w"}
    )
    await store.async_add("other", {"kind": "solar_power", "entity_id": "sensor.x"})
    await store.async_add("gone", {"kind": "rest_power", "stat": "sensor.r"})
    await store.async_add_removed(_removed("sensor.r", energy_entity="sensor.r"))  # type: ignore[arg-type]
    store.async_refresh_rests()
    assert store.rests() == ["sensor.r"]

    registry.async_update_entity("sensor.r", new_entity_id="sensor.kitchen_rest")
    registry.async_update_entity("sensor.r_w", new_entity_id="sensor.kitchen_rest_w")
    assert store.rest_entities() == {"sensor.kitchen_rest", "sensor.kitchen_rest_w"}
    assert store.rests() == ["sensor.kitchen_rest"]
    # A helper without an entity (deleted meanwhile) keeps its record.
    assert store.record("gone") == {"kind": "rest_power", "stat": "sensor.kitchen_rest"}
    assert store.record("power") == {
        "kind": "rest_power",
        "stat": "sensor.kitchen_rest",
        "entity_id": "sensor.kitchen_rest_w",
    }
    # Records of other kinds stay as they are.
    assert store.record("other") == {"kind": "solar_power", "entity_id": "sensor.x"}
    [removed] = store.removed_rests()
    assert (removed["stat"], removed["energy_entity"]) == (
        "sensor.kitchen_rest",
        "sensor.kitchen_rest",
    )
    # Saved soon, without waiting for another change.
    await hass.async_block_till_done()
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=1))
    await hass.async_block_till_done()
    saved = hass_storage[HELPER_RECORDS_STORAGE_KEY]["data"]
    assert saved["records"]["energy"]["entity_id"] == "sensor.kitchen_rest"
    assert saved["removed_rests"][0]["stat"] == "sensor.kitchen_rest"
