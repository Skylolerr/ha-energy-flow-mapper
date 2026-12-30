"""Tests for the energy preferences format of Home Assistant 2027.1."""

from __future__ import annotations

from copy import deepcopy
from typing import Any

import pytest

from custom_components.energy_flow_mapper.energy_format import (
    list_to_native,
    merge_update,
    prefs_from_native,
    validation_from_native,
)

NATIVE: dict[str, Any] = {
    "sources": [
        {
            "resource": "electricity",
            "type": "meter",
            "stat_energy_from": "sensor.grid_import",
            "stat_energy_to": None,
            "stat_rate": "sensor.energy_grid_power",
            "rate_config": {"stat_rate_inverted": "sensor.grid_power"},
        },
        {"resource": "heat", "type": "meter", "stat_energy_from": "sensor.heat"},
        {
            "resource": "electricity",
            "type": "production",
            "stat_energy_from": "sensor.solar",
            "name": "Roof",
        },
        {
            "resource": "electricity",
            "type": "storage",
            "stat_energy_from": "sensor.battery_out",
            "stat_energy_to": "sensor.battery_in",
        },
        {
            "resource": "electricity",
            "type": "home",
            "stat_energy_to": "sensor.home",
        },
        {"resource": "gas", "type": "meter", "stat_energy_from": "sensor.gas"},
        {"resource": "water", "type": "meter", "stat_energy_from": "sensor.water"},
        {"resource": "water", "type": "storage", "stat_energy_from": "sensor.tank"},
    ],
    "devices": [
        {"resource": "electricity", "stat_consumption": "sensor.main", "name": "Main"},
        {"resource": "heat", "stat_consumption": "sensor.radiator"},
        {
            "resource": "electricity",
            "stat_consumption": "sensor.kitchen",
            "included_in_stat": "sensor.main",
        },
        {"resource": "water", "stat_consumption": "sensor.shower"},
        {"resource": "gas", "stat_consumption": "sensor.boiler"},
    ],
    "fixed_costs": [{"id": "a", "resource": "electricity", "name": "Fee"}],
}

LEGACY: dict[str, Any] = {
    "energy_sources": [
        {
            "type": "grid",
            "stat_energy_from": "sensor.grid_import",
            "stat_energy_to": None,
            "stat_rate": "sensor.energy_grid_power",
            "power_config": {"stat_rate_inverted": "sensor.grid_power"},
        },
        {"type": "solar", "stat_energy_from": "sensor.solar", "name": "Roof"},
        {
            "type": "battery",
            "stat_energy_from": "sensor.battery_out",
            "stat_energy_to": "sensor.battery_in",
        },
        {"type": "home", "stat_energy_to": "sensor.home"},
        {"type": "gas", "stat_energy_from": "sensor.gas"},
        {"type": "water", "stat_energy_from": "sensor.water"},
    ],
    "device_consumption": [
        {"stat_consumption": "sensor.main", "name": "Main"},
        {"stat_consumption": "sensor.kitchen", "included_in_stat": "sensor.main"},
    ],
    "device_consumption_water": [{"stat_consumption": "sensor.shower"}],
    "device_consumption_gas": [{"stat_consumption": "sensor.boiler"}],
}


def _native_update(update: dict[str, Any]) -> dict[str, Any]:
    return {key: list_to_native(key, value) for key, value in update.items()}


def test_prefs_from_native() -> None:
    """The lists look as before; what the integration does not know is left out."""
    native = deepcopy(NATIVE)
    assert prefs_from_native(native) == LEGACY
    assert native == NATIVE


def test_round_trip_keeps_everything() -> None:
    """Writing all lists back unchanged loses nothing, heat and unknown roles too."""
    merged = merge_update(_native_update(LEGACY), NATIVE)
    assert set(merged) == {"sources", "devices"}
    for key in ("sources", "devices"):
        assert len(merged[key]) == len(NATIVE[key])
        assert all(entry in merged[key] for entry in NATIVE[key])
    assert prefs_from_native(merged) == LEGACY


def test_update_of_one_list_keeps_the_other_devices() -> None:
    """Only the devices of the written list are replaced, sources are not sent."""
    merged = merge_update(
        _native_update({"device_consumption": [{"stat_consumption": "sensor.new"}]}),
        NATIVE,
    )
    assert merged == {
        "devices": [
            {"resource": "heat", "stat_consumption": "sensor.radiator"},
            {"resource": "water", "stat_consumption": "sensor.shower"},
            {"resource": "gas", "stat_consumption": "sensor.boiler"},
            {"resource": "electricity", "stat_consumption": "sensor.new"},
        ]
    }


def test_empty_list_removes_only_its_own_devices() -> None:
    """An empty list is written too, and only empties its resource."""
    merged = merge_update({"device_consumption_water": []}, NATIVE)
    assert [d["resource"] for d in merged["devices"]] == [
        "electricity",
        "heat",
        "electricity",
        "gas",
    ]


def test_sources_only() -> None:
    """Writing sources does not send devices and keeps the hidden sources."""
    merged = merge_update({"energy_sources": []}, NATIVE)
    assert [(s["resource"], s["type"]) for s in merged["sources"]] == [
        ("heat", "meter"),
        ("water", "storage"),
    ]
    assert "devices" not in merged


def test_update_without_previous_preferences() -> None:
    """The first write works on an energy dashboard that was never set up."""
    assert merge_update(
        _native_update({"device_consumption": [{"stat_consumption": "sensor.a"}]}), {}
    ) == {"devices": [{"resource": "electricity", "stat_consumption": "sensor.a"}]}
    assert merge_update({}, NATIVE) == {}


@pytest.mark.parametrize(
    "source",
    [
        "no source",
        {"stat_energy_from": "sensor.a"},
        {"type": ["grid"]},
        {"type": "heat", "stat_energy_from": "sensor.a"},
        {"type": "meter", "resource": "heat", "stat_energy_from": "sensor.a"},
    ],
)
def test_foreign_sources_get_no_resource(source: Any) -> None:
    """A malformed or unknown source stays invalid, so Home Assistant rejects it."""
    (native,) = list_to_native("energy_sources", [source])
    assert not isinstance(native, dict) or "resource" not in native


def test_malformed_lists_pass_unchanged() -> None:
    """What is no list or no device is left for Home Assistant's schemas."""
    assert list_to_native("energy_sources", "x") == "x"
    assert list_to_native("device_consumption", None) is None
    assert list_to_native("device_consumption", ["x"]) == ["x"]


def test_validation_from_native() -> None:
    """The messages follow the entries to the lists and positions used here."""
    result = {
        "sources": [[f"s{index}"] for index in range(len(NATIVE["sources"]))],
        "devices": [[f"d{index}"] for index in range(len(NATIVE["devices"]))],
        "fixed_costs": [["c0"]],
    }
    assert validation_from_native(result, NATIVE) == {
        "energy_sources": [["s0"], ["s2"], ["s3"], ["s4"], ["s5"], ["s6"]],
        "device_consumption": [["d0"], ["d2"]],
        "device_consumption_water": [["d3"]],
        "device_consumption_gas": [["d4"]],
    }


def test_validation_of_other_preferences_is_refused() -> None:
    """A result that does not fit the entries must not be shown at wrong blocks."""
    with pytest.raises(ValueError, match="shorter"):
        validation_from_native({"sources": [], "devices": []}, NATIVE)


def test_entries_without_a_resource_are_kept() -> None:
    """An entry Home Assistant left untagged is not shown and not lost."""
    source = {"type": "meter", "stat_energy_from": "sensor.odd"}
    device = {"stat_consumption": "sensor.odd"}
    data = {"sources": [source], "devices": [device]}
    assert prefs_from_native(data)["energy_sources"] == []
    assert prefs_from_native(data)["device_consumption"] == []
    assert merge_update({"energy_sources": [], "device_consumption": []}, data) == data
