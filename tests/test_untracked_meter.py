"""Tests for the templates of rest devices."""

from __future__ import annotations

import asyncio
from copy import deepcopy
from datetime import datetime, timedelta
from typing import Any

import pytest
from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.template import Template
from homeassistant.util import dt as dt_util

from custom_components.energy_flow_mapper import candidates as candidates_module
from custom_components.energy_flow_mapper import (
    energy_access,
    solar_setup,
    untracked_meter,
)
from custom_components.energy_flow_mapper._flow import helper_options
from custom_components.energy_flow_mapper.const import DOMAIN
from custom_components.energy_flow_mapper.device_rules import Method
from custom_components.energy_flow_mapper.models import RestGap
from custom_components.energy_flow_mapper.untracked_meter import (
    rest_energy_template,
    rest_power_template,
    rest_value,
)

from .common import (
    MockConfigEntry,
    WebSocketGenerator,
    async_fire_time_changed,
    with_availability,
)
from .conftest import ENERGY_PREFS, _meter
from .test_websocket import send

# The gross templates as they were before `_template` took a float offset;
# each is the table of kWh factors followed by this tail.
GROSS_TAILS = {
    ("em", 0): (
        "{% set meter = states('sensor.m') %}"
        "{% set meter_unit = state_attr('sensor.m', 'unit_of_measurement') %}"
        "{% set returned = states('sensor.r') %}"
        "{% set returned_unit = state_attr('sensor.r', 'unit_of_measurement')"
        " %}"
        "{% set solar = states('sensor.s') %}"
        "{% set solar_unit = state_attr('sensor.s', 'unit_of_measurement') %}"
        "{% if meter | is_number and meter_unit in kwh and returned |"
        " is_number and returned_unit in kwh and solar | is_number and"
        " solar_unit in kwh %}"
        "{{ (meter | float * kwh[meter_unit] - returned | float *"
        " kwh[returned_unit] + solar | float * kwh[solar_unit]) | round(3)"
        " }}{% else %}"
        "{{ none }}{% endif %}"
    ),
    ("em", 5): (
        "{% set meter = states('sensor.m') %}"
        "{% set meter_unit = state_attr('sensor.m', 'unit_of_measurement') %}"
        "{% set returned = states('sensor.r') %}"
        "{% set returned_unit = state_attr('sensor.r', 'unit_of_measurement')"
        " %}"
        "{% set solar = states('sensor.s') %}"
        "{% set solar_unit = state_attr('sensor.s', 'unit_of_measurement') %}"
        "{% if meter | is_number and meter_unit in kwh and returned |"
        " is_number and returned_unit in kwh and solar | is_number and"
        " solar_unit in kwh %}"
        "{{ (meter | float * kwh[meter_unit] - returned | float *"
        " kwh[returned_unit] + solar | float * kwh[solar_unit] + 5) | round(3)"
        " }}{% else %}"
        "{{ none }}{% endif %}"
    ),
    ("plug", 0): (
        "{% set meter = states('sensor.m') %}"
        "{% set meter_unit = state_attr('sensor.m', 'unit_of_measurement') %}"
        "{% set returned = states('sensor.r') %}"
        "{% set returned_unit = state_attr('sensor.r', 'unit_of_measurement')"
        " %}"
        "{% set solar = states('sensor.s') %}"
        "{% set solar_unit = state_attr('sensor.s', 'unit_of_measurement') %}"
        "{% if meter | is_number and meter_unit in kwh and returned |"
        " is_number and returned_unit in kwh and solar | is_number and"
        " solar_unit in kwh %}"
        "{{ (meter | float * kwh[meter_unit] - 2 * returned | float *"
        " kwh[returned_unit] + solar | float * kwh[solar_unit]) | round(3)"
        " }}{% else %}"
        "{{ none }}{% endif %}"
    ),
    ("plug", 5): (
        "{% set meter = states('sensor.m') %}"
        "{% set meter_unit = state_attr('sensor.m', 'unit_of_measurement') %}"
        "{% set returned = states('sensor.r') %}"
        "{% set returned_unit = state_attr('sensor.r', 'unit_of_measurement')"
        " %}"
        "{% set solar = states('sensor.s') %}"
        "{% set solar_unit = state_attr('sensor.s', 'unit_of_measurement') %}"
        "{% if meter | is_number and meter_unit in kwh and returned |"
        " is_number and returned_unit in kwh and solar | is_number and"
        " solar_unit in kwh %}"
        "{{ (meter | float * kwh[meter_unit] - 2 * returned | float *"
        " kwh[returned_unit] + solar | float * kwh[solar_unit] + 5) | round(3)"
        " }}{% else %}"
        "{{ none }}{% endif %}"
    ),
    ("net", 0): (
        "{% set meter = states('sensor.m') %}"
        "{% set meter_unit = state_attr('sensor.m', 'unit_of_measurement') %}"
        "{% set solar = states('sensor.s') %}"
        "{% set solar_unit = state_attr('sensor.s', 'unit_of_measurement') %}"
        "{% if meter | is_number and meter_unit in kwh and solar | is_number"
        " and solar_unit in kwh %}"
        "{{ (meter | float * kwh[meter_unit] + solar | float *"
        " kwh[solar_unit]) | round(3) }}{% else %}"
        "{{ none }}{% endif %}"
    ),
    ("net", 5): (
        "{% set meter = states('sensor.m') %}"
        "{% set meter_unit = state_attr('sensor.m', 'unit_of_measurement') %}"
        "{% set solar = states('sensor.s') %}"
        "{% set solar_unit = state_attr('sensor.s', 'unit_of_measurement') %}"
        "{% if meter | is_number and meter_unit in kwh and solar | is_number"
        " and solar_unit in kwh %}"
        "{{ (meter | float * kwh[meter_unit] + solar | float * kwh[solar_unit]"
        " + 5) | round(3) }}{% else %}"
        "{{ none }}{% endif %}"
    ),
}


def render(hass: HomeAssistant, template: str) -> Any:
    return Template(template, hass).async_render()


def _set(hass: HomeAssistant, entity: str, value: str, unit: str | None) -> None:
    attributes = {"unit_of_measurement": unit} if unit else {}
    hass.states.async_set(entity, value, attributes)


TERMS = [("sensor.p", 1), ("sensor.a", -1), ("sensor.b", -1)]


def _energy_states(hass: HomeAssistant) -> None:
    _set(hass, "sensor.p", "10", "kWh")
    _set(hass, "sensor.a", "3", "kWh")
    _set(hass, "sensor.b", "2", "kWh")


async def test_rest_template_renders_difference(hass: HomeAssistant) -> None:
    _energy_states(hass)
    assert render(hass, rest_energy_template(TERMS, -5)) == 0.0
    assert render(hass, rest_energy_template(TERMS, 0)) == 5.0
    assert render(hass, rest_energy_template(TERMS, 100)) == 105.0
    assert render(hass, rest_energy_template(TERMS, 0.5)) == 5.5


async def test_rest_template_converts_units(hass: HomeAssistant) -> None:
    _set(hass, "sensor.p", "10", "kWh")
    _set(hass, "sensor.a", "1000", "Wh")
    _set(hass, "sensor.b", "2", "kWh")
    assert render(hass, rest_energy_template(TERMS, 0)) == 7.0
    _set(hass, "sensor.p", "1.2", "kW")
    _set(hass, "sensor.a", "100", "W")
    _set(hass, "sensor.b", "0.1", "kW")
    assert render(hass, rest_power_template(TERMS)) == 1000.0


async def test_rest_template_none_without_number(hass: HomeAssistant) -> None:
    _energy_states(hass)
    _set(hass, "sensor.a", "unavailable", "kWh")
    assert render(hass, rest_energy_template(TERMS, 0)) is None
    _energy_states(hass)
    _set(hass, "sensor.b", "2", "furlong")
    assert render(hass, rest_energy_template(TERMS, 0)) is None
    _energy_states(hass)
    hass.states.async_remove("sensor.b")
    assert render(hass, rest_energy_template(TERMS, 0)) is None
    _set(hass, "sensor.b", "2", "kWh")
    assert render(hass, rest_energy_template(TERMS, 0)) == 5.0


@pytest.mark.parametrize(
    ("offset", "tail"),
    [
        (5, " + 5"),
        (5.0, " + 5"),
        (-5, " - 5"),
        (12.3454, " + 12.345"),
        (-12.3454, " - 12.345"),
    ],
)
async def test_rest_template_offset_text(
    hass: HomeAssistant, offset: float, tail: str
) -> None:
    text = rest_energy_template(TERMS, offset)
    assert f"{tail}) | round(3)" in text
    assert "+ -" not in text


async def test_rest_template_without_offset_has_no_tail() -> None:
    assert "round(3)" in rest_energy_template(TERMS, 0)
    assert "+ 0)" not in rest_energy_template(TERMS, 0)
    assert ") | round(1)" in rest_power_template(TERMS)


async def test_rest_templates_show_no_negative_zero(hass: HomeAssistant) -> None:
    """A difference that rounds to 0 from below reads 0.0, not -0.0."""
    _set(hass, "sensor.p", "0.3", "kWh")
    _set(hass, "sensor.a", "0.1", "kWh")
    _set(hass, "sensor.b", "0.2", "kWh")
    # 0.3 - 0.1 - 0.2 is a tiny negative number in floating point.
    text = Template(rest_energy_template(TERMS, 0), hass).async_render(
        parse_result=False
    )
    assert text == "0.0"
    _set(hass, "sensor.p", "0.3", "W")
    _set(hass, "sensor.a", "0.1", "W")
    _set(hass, "sensor.b", "0.2", "W")
    text = Template(rest_power_template(TERMS), hass).async_render(parse_result=False)
    assert text == "0.0"
    # Any other value reads as before.
    _energy_states(hass)
    assert render(hass, rest_energy_template(TERMS, -5.5)) == -0.5
    assert render(hass, rest_energy_template(TERMS, 0)) == 5.0


async def test_rest_value_matches_template(hass: HomeAssistant) -> None:
    _set(hass, "sensor.p", "10", "kWh")
    _set(hass, "sensor.a", "1000", "Wh")
    _set(hass, "sensor.b", "2.345", "kWh")
    value = rest_value(hass, TERMS, energy=True)
    assert value == render(hass, rest_energy_template(TERMS, 0)) == 6.655
    _set(hass, "sensor.p", "1.25", "kW")
    _set(hass, "sensor.a", "100", "W")
    _set(hass, "sensor.b", "0.05", "kW")
    assert rest_value(hass, TERMS, energy=False) == render(
        hass, rest_power_template(TERMS)
    )
    assert rest_value(hass, TERMS, energy=False) == 1100.0


async def test_rest_value_none_without_input(hass: HomeAssistant) -> None:
    _energy_states(hass)
    assert rest_value(hass, TERMS, energy=True) == 5.0
    _set(hass, "sensor.a", "unknown", "kWh")
    assert rest_value(hass, TERMS, energy=True) is None
    _energy_states(hass)
    _set(hass, "sensor.b", "2", "furlong")
    assert rest_value(hass, TERMS, energy=True) is None
    hass.states.async_remove("sensor.b")
    assert rest_value(hass, TERMS, energy=True) is None
    # A kWh input is no power.
    _energy_states(hass)
    assert rest_value(hass, TERMS, energy=False) is None


@pytest.mark.parametrize(("method", "offset"), list(GROSS_TAILS))
def test_gross_templates_unchanged(method: str, offset: int) -> None:
    returned = None if method == "net" else "sensor.r"
    text = solar_setup.gross_energy_template(
        Method(method), "sensor.m", "sensor.s", returned, offset=offset
    )
    table = solar_setup._table("kwh", solar_setup.KWH)
    assert text == table + GROSS_TAILS[(method, offset)]


# --- Creating rest devices -------------------------------------------------


def _prefs_with_power() -> dict[str, Any]:
    """Return prefs where the kitchen, below Main, has a power sensor, too."""
    prefs = deepcopy(ENERGY_PREFS)
    for device in prefs["device_consumption"]:
        if device["stat_consumption"] == "sensor.kitchen_energy":
            device["stat_rate"] = "sensor.kitchen_power"
    return prefs


@pytest.fixture
def energy_prefs() -> dict[str, Any] | None:
    """Return prefs where the kitchen has a power sensor, too."""
    return _prefs_with_power()


@pytest.fixture
def powered(hass: HomeAssistant, sensors: None) -> None:
    """Give the main and kitchen meters their power sensors and values."""
    _meter(hass, "sensor.main_energy", state="10.0")
    _meter(hass, "sensor.kitchen_energy", state="4.0")
    _meter(
        hass,
        "sensor.main_power",
        device_class="power",
        unit="W",
        state_class="measurement",
        state="500",
    )
    _meter(
        hass,
        "sensor.kitchen_power",
        device_class="power",
        unit="W",
        state_class="measurement",
        state="200",
    )


async def test_ws_create_rest_device(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    powered: None,
) -> None:
    """Energy and power helpers are made; the energy starts at 0."""
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/create_rest_device",
        parent="sensor.main_energy",
        name="Main rest",
        power_name="Main rest power",
    )
    assert response["success"], response
    result = response["result"]
    await hass.async_block_till_done()
    energy = hass.states.get(result["entity_id"])
    power = hass.states.get(result["stat_rate"])
    assert energy is not None
    assert float(energy.state) == 0.0
    assert energy.attributes["unit_of_measurement"] == "kWh"
    assert power is not None
    assert float(power.state) == 300.0
    helpers = loaded_entry.runtime_data.helpers
    assert helpers.rests() == [result["entity_id"]]
    made = helpers.rest_helpers(result["entity_id"])
    energy_record = helpers.record(made["rest_energy"])
    assert energy_record is not None
    assert energy_record["offset"] == pytest.approx(-6.0)
    assert energy_record["inputs"] == [
        ["sensor.main_energy", 1],
        ["sensor.kitchen_energy", -1],
    ]
    assert energy_record["stat"] == result["entity_id"]
    power_record = helpers.record(made["rest_power"])
    assert power_record is not None
    assert power_record["entity_id"] == result["stat_rate"]
    assert power_record["inputs"] == [
        ["sensor.main_power", 1],
        ["sensor.kitchen_power", -1],
    ]


async def test_ws_create_rest_device_without_power(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    powered: None,
) -> None:
    """A child without a power sensor gives an energy helper only."""
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/create_rest_device",
        parent="sensor.kitchen_energy",
        name="Kitchen rest",
        power_name="Kitchen rest power",
    )
    assert response["success"], response
    assert response["result"]["stat_rate"] is None
    helpers = loaded_entry.runtime_data.helpers
    assert len(helpers.entries()) == 1


async def test_ws_create_rest_device_home(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    powered: None,
) -> None:
    """Home's rest is made of the calculated sources and the top devices."""
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/create_rest_device",
        parent="home",
        name="Home rest",
        power_name="Home rest power",
    )
    assert response["success"], response
    # Grid has no power sensor, so there is no power helper.
    assert response["result"]["stat_rate"] is None
    await hass.async_block_till_done()
    state = hass.states.get(response["result"]["entity_id"])
    assert state is not None
    assert float(state.state) == 0.0
    helpers = loaded_entry.runtime_data.helpers
    record = helpers.record(
        helpers.rest_helpers(response["result"]["entity_id"])["rest_energy"]
    )
    assert record is not None
    assert record["inputs"][0][1] in (1, -1)
    assert ["sensor.main_energy", -1] in record["inputs"]


async def test_ws_create_rest_device_home_with_a_recorder(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    powered: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Its inputs are entities: no external statistic is looked up for them.

    The recorder refuses a lookup by ID with a type when its cache misses an
    ID; the rest of Home has many inputs, so that crashed the create.
    """

    async def fake_list(hass: HomeAssistant, **kwargs: Any) -> list[dict[str, Any]]:
        if "statistic_ids" in kwargs and "statistic_type" in kwargs:
            raise ValueError("mutually exclusive of statistic_ids")
        return []

    async def no_daily(*args: Any, **kwargs: Any) -> set[str]:
        return set()

    monkeypatch.setattr(candidates_module, "async_list_statistic_ids", fake_list)
    monkeypatch.setattr(untracked_meter, "async_daily_resetting", no_daily)
    hass.config.components.add("recorder")
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/create_rest_device",
        parent="home",
        name="Home rest",
        power_name="Home rest power",
    )
    assert response["success"], response
    assert loaded_entry.runtime_data.helpers.rests() == [
        response["result"]["entity_id"]
    ]


@pytest.mark.parametrize(
    ("parent", "key"),
    [
        ("sensor.nobody", "rest_no_parent"),
        ("sensor.garage_energy", "rest_no_children"),
    ],
)
async def test_ws_create_rest_refused(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    powered: None,
    parent: str,
    key: str,
) -> None:
    """Each reason has its own key; nothing is created."""
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/create_rest_device",
        parent=parent,
        name="x",
        power_name="y",
    )
    assert response["error"]["translation_key"] == key
    assert hass.config_entries.async_entries("template") == []
    assert loaded_entry.runtime_data.helpers.entries() == []


@pytest.mark.parametrize(
    ("patch_target", "value", "key"),
    [
        ("async_external_statistics", {"sensor.kitchen_energy": {}}, "rest_external"),
        ("async_daily_resetting", {"sensor.kitchen_energy"}, "rest_daily"),
    ],
)
async def test_ws_create_rest_refused_for_inputs(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    powered: None,
    monkeypatch: pytest.MonkeyPatch,
    patch_target: str,
    value: Any,
    key: str,
) -> None:
    """External statistics and daily counters among the inputs are refused."""

    async def fake(*args: Any, **kwargs: Any) -> Any:
        return value

    monkeypatch.setattr(untracked_meter, patch_target, fake)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/create_rest_device",
        parent="sensor.main_energy",
        name="x",
        power_name="y",
    )
    assert response["error"]["translation_key"] == key
    assert loaded_entry.runtime_data.helpers.entries() == []


async def test_ws_create_rest_refused_without_home(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    hass_storage: dict[str, Any],
    config_entry: MockConfigEntry,
    powered: None,
) -> None:
    """Home without meter and sources has no rest."""
    prefs = _prefs_with_power()
    prefs["energy_sources"] = []
    hass_storage["energy"]["data"] = prefs
    config_entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/create_rest_device",
        parent="home",
        name="x",
        power_name="y",
    )
    assert response["error"]["translation_key"] == "rest_no_home"


async def test_ws_create_rest_exists_and_unavailable(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    powered: None,
) -> None:
    """An input without a number is refused; a parent with a rest is, too."""
    hass.states.async_set("sensor.kitchen_energy", "unavailable", {})
    msg = {
        "type": f"{DOMAIN}/create_rest_device",
        "parent": "sensor.main_energy",
        "name": "x",
        "power_name": "y",
    }
    response = await send(hass_ws_client, hass, **msg)
    assert response["error"]["translation_key"] == "rest_inputs_unavailable"
    assert loaded_entry.runtime_data.helpers.entries() == []

    # A recorded rest that is a saved child of the parent already counts.
    helpers = loaded_entry.runtime_data.helpers
    await helpers.async_add(
        "e1", {"kind": "rest_energy", "stat": "sensor.garage_energy"}
    )
    hass.states.async_set("sensor.kitchen_energy", "4.0", {})
    prefs = await energy_access.async_get_prefs(hass)
    prefs["device_consumption"][-1]["included_in_stat"] = "sensor.main_energy"
    await energy_access.async_write(
        hass, {"device_consumption": prefs["device_consumption"]}
    )
    response = await send(hass_ws_client, hass, **msg)
    assert response["error"]["translation_key"] == "rest_exists"


async def test_ws_create_rest_undoes_on_failure(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    powered: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """When the power helper fails, the energy helper is removed again."""
    original = untracked_meter.async_create_template
    calls = 0

    async def second_fails(*args: Any, **kwargs: Any) -> tuple[str, str]:
        nonlocal calls
        calls += 1
        if calls == 2:
            raise HomeAssistantError("boom")
        return await original(*args, **kwargs)

    monkeypatch.setattr(untracked_meter, "async_create_template", second_fails)
    response = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/create_rest_device",
        parent="sensor.main_energy",
        name="x",
        power_name="y",
    )
    assert not response["success"]
    assert hass.config_entries.async_entries("template") == []
    assert loaded_entry.runtime_data.helpers.entries() == []


@pytest.mark.usefixtures("loaded_entry")
async def test_ws_rest_requires_admin(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    hass_read_only_access_token: str,
) -> None:
    """Only administrators create rest devices."""
    for msg in (
        {"type": f"{DOMAIN}/create_rest_device", "parent": "home", "name": "x"}
        | {"power_name": "y"},
        {"type": f"{DOMAIN}/add_rest_power", "stat": "sensor.x", "name": "x"},
    ):
        response = await send(hass_ws_client, hass, hass_read_only_access_token, **msg)
        assert response["error"]["code"] == "unauthorized"


async def test_ws_add_rest_power(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    powered: None,
    hass_storage: dict[str, Any],
) -> None:
    """The power helper is added to a rest that was saved without one."""
    helpers = loaded_entry.runtime_data.helpers
    created = await send(
        hass_ws_client,
        hass,
        type=f"{DOMAIN}/create_rest_device",
        parent="sensor.kitchen_energy",
        name="Kitchen rest",
        power_name="Kitchen rest power",
    )
    stat = created["result"]["entity_id"]
    msg = {"type": f"{DOMAIN}/add_rest_power", "stat": stat, "name": "Power"}

    # Not saved as a device yet.
    response = await send(hass_ws_client, hass, **msg)
    assert response["error"]["translation_key"] == "rest_unknown"

    prefs = await energy_access.async_get_prefs(hass)
    prefs["device_consumption"].append(
        {"stat_consumption": stat, "included_in_stat": "sensor.kitchen_energy"}
    )
    await energy_access.async_write(
        hass, {"device_consumption": prefs["device_consumption"]}
    )
    # The kitchen's child (the coffee machine) has no power sensor.
    response = await send(hass_ws_client, hass, **msg)
    assert response["error"]["translation_key"] == "rest_no_power"

    _meter(
        hass,
        "sensor.coffee_power",
        device_class="power",
        unit="W",
        state_class="measurement",
        state="50",
    )
    prefs = await energy_access.async_get_prefs(hass)
    for device in prefs["device_consumption"]:
        if device["stat_consumption"] == "sensor.coffee_energy":
            device["stat_rate"] = "sensor.coffee_power"
    await energy_access.async_write(
        hass, {"device_consumption": prefs["device_consumption"]}
    )
    response = await send(hass_ws_client, hass, **msg)
    assert response["success"], response
    assert hass.config_entries.async_entries("template")
    record = helpers.record(helpers.rest_helpers(stat)["rest_power"])
    assert record is not None
    assert record["entity_id"] == response["result"]["stat_rate"]
    assert record["inputs"] == [
        ["sensor.kitchen_power", 1],
        ["sensor.coffee_power", -1],
    ]

    # Undone in the draft and added again: the same helper, no second one.
    power = response["result"]["stat_rate"]
    response = await send(hass_ws_client, hass, **msg)
    assert response["success"], response
    assert response["result"]["stat_rate"] == power
    assert len(hass.config_entries.async_entries("template")) == 2

    # Saved as the device's power sensor, it exists.
    prefs = await energy_access.async_get_prefs(hass)
    for device in prefs["device_consumption"]:
        if device["stat_consumption"] == stat:
            device["stat_rate"] = power
    await energy_access.async_write(
        hass, {"device_consumption": prefs["device_consumption"]}
    )
    response = await send(hass_ws_client, hass, **msg)
    assert response["error"]["translation_key"] == "rest_power_exists"


EVIL = "sensor.x') }}{{ 1"


def test_read_refuses_what_is_no_entity_id() -> None:
    """An input that is no entity ID never reaches a template."""
    with pytest.raises(ValueError, match="not an entity ID"):
        solar_setup._read(solar_setup._Term("i0", EVIL, 1), "kwh")


async def test_create_rest_refuses_an_energy_term_that_is_no_entity_id(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """Such an energy term counts like an external statistic: refused."""
    prefs = await energy_access.async_get_prefs(hass)
    prefs["device_consumption"][1]["stat_consumption"] = EVIL
    with pytest.raises(ServiceValidationError) as err:
        await untracked_meter.async_create_rest(
            hass,
            loaded_entry.runtime_data.helpers,
            prefs,
            "sensor.main_energy",
            "a",
            "b",
        )
    assert err.value.translation_key == "rest_external"
    assert loaded_entry.runtime_data.helpers.entries() == []


async def test_create_rest_without_power_for_a_power_term_that_is_no_entity_id(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """Such a power term gives no power helper; the energy helper is made."""
    prefs = await energy_access.async_get_prefs(hass)
    prefs["device_consumption"][1]["stat_rate"] = EVIL
    result = await untracked_meter.async_create_rest(
        hass, loaded_entry.runtime_data.helpers, prefs, "sensor.main_energy", "a", "b"
    )
    assert result["stat_rate"] is None
    stat = result["entity_id"]
    helpers = loaded_entry.runtime_data.helpers
    prefs["device_consumption"].append(
        {"stat_consumption": stat, "included_in_stat": "sensor.main_energy"}
    )
    with pytest.raises(ServiceValidationError) as err:
        await untracked_meter.async_add_rest_power(hass, helpers, prefs, stat, "p")
    assert err.value.translation_key == "rest_no_power"


@pytest.mark.parametrize("command", ["create_rest_device", "add_rest_power"])
async def test_ws_rest_refuses_an_empty_name(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    powered: None,
    command: str,
) -> None:
    """A blank name is refused before anything is made."""
    msg: dict[str, Any] = {"type": f"{DOMAIN}/{command}", "name": "  "}
    if command == "create_rest_device":
        msg |= {"parent": "sensor.main_energy", "power_name": "p"}
    else:
        msg["stat"] = "sensor.x"
    response = await send(hass_ws_client, hass, **msg)
    assert response["error"]["translation_key"] == "rest_name_empty"
    assert loaded_entry.runtime_data.helpers.entries() == []


# --- Keeping rest helpers in line ------------------------------------------

MAIN = "sensor.main_energy"
REST = "sensor.main_rest"
REST_POWER = "sensor.main_rest_power"


def _number(hass: HomeAssistant, entity_id: str) -> float | None:
    state = hass.states.get(entity_id)
    assert state is not None, entity_id
    try:
        return float(state.state)
    except ValueError:
        return None


def _device(prefs: dict[str, Any], stat: str) -> dict[str, Any]:
    return next(d for d in prefs["device_consumption"] if d["stat_consumption"] == stat)


def _add_rest(
    prefs: dict[str, Any], made: dict[str, str | None], parent: str = MAIN
) -> None:
    device: dict[str, Any] = {
        "stat_consumption": made["entity_id"],
        "included_in_stat": parent,
    }
    if made["stat_rate"] is not None:
        device["stat_rate"] = made["stat_rate"]
    prefs["device_consumption"].append(device)


def _without(prefs: dict[str, Any], stat: str) -> dict[str, Any]:
    prefs = deepcopy(prefs)
    prefs["device_consumption"] = [
        d for d in prefs["device_consumption"] if d["stat_consumption"] != stat
    ]
    return prefs


async def _main_rest(
    hass: HomeAssistant, runtime: Any, name: str = "Main rest"
) -> tuple[dict[str, Any], dict[str, str | None]]:
    """Make the rest of Main (energy 0, power 300 W) and put it into the prefs.

    The meter then moves on to 12 kWh, so the rest reads 2 kWh.
    """
    prefs = await energy_access.async_get_prefs(hass)
    made = await untracked_meter.async_create_rest(
        hass, runtime.helpers, prefs, MAIN, name, f"{name} power"
    )
    _add_rest(prefs, made)
    _meter(hass, MAIN, state="12.0")
    await hass.async_block_till_done()
    assert _number(hass, str(made["entity_id"])) == 2.0
    return prefs, made


def _energy_record(runtime: Any, stat: str) -> dict[str, Any]:
    helpers = runtime.helpers
    record = helpers.record(helpers.rest_helpers(stat)["rest_energy"])
    assert record is not None
    return record


def _power_record(runtime: Any, stat: str) -> dict[str, Any]:
    helpers = runtime.helpers
    record = helpers.record(helpers.rest_helpers(stat)["rest_power"])
    assert record is not None
    return record


def _garage_below_main(prefs: dict[str, Any]) -> None:
    _device(prefs, "sensor.garage_energy")["included_in_stat"] = MAIN


async def _age(runtime: Any, stat: str, kind: str = "rest_energy") -> None:
    """Make a rest helper look older than a draft can be."""
    helpers = runtime.helpers
    old = (dt_util.utcnow() - timedelta(hours=25)).isoformat()
    await helpers.async_update_record(
        helpers.rest_helpers(stat)[kind], {"created": old}
    )


async def _sync(
    hass: HomeAssistant,
    runtime: Any,
    prefs: dict[str, Any],
    *,
    delete: bool = True,
    before: dict[str, Any] | None = None,
    written: dict[str, Any] | None = None,
) -> list[str]:
    """Sync as a write from `before` to `prefs` does (None: as a retry)."""
    async with runtime.lock:
        failed = await untracked_meter.async_sync(
            hass, runtime, prefs, delete=delete, before=before, written=written
        )
    await hass.async_block_till_done()
    return failed


async def test_sync_rewrites_after_child_added(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """A new child joins the formula; the state goes on without a step."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _main_rest(hass, runtime)
    assert await _sync(hass, runtime, prefs) == []
    assert _number(hass, REST) == 2.0

    _meter(hass, "sensor.garage_energy", state="3.0")
    _garage_below_main(prefs)
    assert await _sync(hass, runtime, prefs) == []
    assert _number(hass, REST) == 2.0
    record = _energy_record(runtime, REST)
    assert record["inputs"] == [
        [MAIN, 1],
        ["sensor.kitchen_energy", -1],
        ["sensor.garage_energy", -1],
    ]
    assert record["offset"] == pytest.approx(-3.0)
    assert record["pending"] is False
    assert untracked_meter.rest_status(runtime, prefs)[REST]["problem"] is None

    # It counts on from there: 1 kWh more on Main is 1 kWh more rest.
    _meter(hass, MAIN, state="13.0")
    await hass.async_block_till_done()
    assert _number(hass, REST) == 3.0
    _meter(hass, "sensor.garage_energy", state="3.5")
    await hass.async_block_till_done()
    assert _number(hass, REST) == 2.5


async def test_sync_follows_a_moved_rest_device(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """Moved below the kitchen, the rest is the kitchen's rest from then on."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _main_rest(hass, runtime)
    _device(prefs, REST)["included_in_stat"] = "sensor.kitchen_energy"
    assert await _sync(hass, runtime, prefs) == []
    assert _number(hass, REST) == 2.0
    assert _energy_record(runtime, REST)["inputs"] == [
        ["sensor.kitchen_energy", 1],
        ["sensor.coffee_energy", -1],
    ]
    status = untracked_meter.rest_status(runtime, prefs)
    assert status[REST]["parent"] == "sensor.kitchen_energy"
    assert status[REST]["power"] == REST_POWER
    _meter(hass, "sensor.kitchen_energy", state="5.0")
    await hass.async_block_till_done()
    assert _number(hass, REST) == 3.0


async def test_sync_waits_for_inputs_before_rebasing(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """Without a number of a new input it books nothing until it has one."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _main_rest(hass, runtime)
    _garage_below_main(prefs)
    _meter(hass, "sensor.garage_energy", state="unavailable")
    # The listener reads the saved settings when the input is back; the
    # energy settings' own listener syncs the write first.
    await energy_access.async_write(
        hass, {"device_consumption": prefs["device_consumption"]}
    )
    await hass.async_block_till_done(wait_background_tasks=True)
    assert await _sync(hass, runtime, prefs) == []
    assert _number(hass, REST) is None
    record = _energy_record(runtime, REST)
    assert record["pending"] is True
    assert record["last"] == 2.0
    assert record["inputs"][-1] == ["sensor.garage_energy", -1]
    assert REST in runtime.rest_waits
    assert untracked_meter.rest_status(runtime, prefs)[REST]["problem"] == "pending"

    # Another input changing is no reason yet.
    _meter(hass, MAIN, state="12.5")
    await hass.async_block_till_done()
    assert _number(hass, REST) is None
    assert REST in runtime.rest_waits

    _meter(hass, "sensor.garage_energy", state="3.0")
    await hass.async_block_till_done()
    assert _number(hass, REST) == 2.0
    record = _energy_record(runtime, REST)
    assert record["pending"] is False
    assert record["offset"] == pytest.approx(-3.5)
    assert not record.get("held")
    _meter(hass, MAIN, state="13.5")
    await hass.async_block_till_done()
    assert _number(hass, REST) == 3.0


async def test_cancel_rest_waits_stops_waiting(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """After the waits are cancelled (unload) an input coming back does nothing."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _main_rest(hass, runtime)
    _garage_below_main(prefs)
    _meter(hass, "sensor.garage_energy", state="unknown")
    assert await _sync(hass, runtime, prefs) == []
    assert REST in runtime.rest_waits
    untracked_meter.async_cancel_rest_waits(runtime)
    assert runtime.rest_waits == {}
    _meter(hass, "sensor.garage_energy", state="3.0")
    await hass.async_block_till_done()
    assert _number(hass, REST) is None
    assert _energy_record(runtime, REST)["pending"] is True


async def test_sync_deletes_rest_gone_from_settings(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """Gone from the settings, its helpers are deleted and remembered for undo."""
    runtime = loaded_entry.runtime_data
    helpers = runtime.helpers
    prefs, _ = await _main_rest(hass, runtime)
    backup_id = await runtime.backups.async_add(
        {"device_consumption": prefs["device_consumption"]}, None, None, {}
    )
    without = _without(prefs, REST)
    assert await _sync(hass, runtime, without, before=prefs) == []
    assert hass.config_entries.async_entries("template") == []
    assert hass.states.get(REST) is None
    assert helpers.rests() == []
    assert helpers.entries() == []
    assert helpers.removed_rests() == [
        {
            "stat": REST,
            "name": "Main rest",
            "power_name": "Main rest power",
            "energy_entity": REST,
            "power_entity": REST_POWER,
            "parent": MAIN,
        }
    ]
    # Once no backup holds the device any more, it is forgotten.
    await runtime.backups.async_discard(backup_id)
    assert await _sync(hass, runtime, without) == []
    assert helpers.removed_rests() == []


async def test_sync_without_delete_keeps_helpers(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """Outside the panel nothing is deleted; the status names the rest."""
    runtime = loaded_entry.runtime_data
    helpers = runtime.helpers
    prefs, _ = await _main_rest(hass, runtime)
    without = _without(prefs, REST)
    assert await _sync(hass, runtime, without, delete=False) == []
    assert len(hass.config_entries.async_entries("template")) == 2
    assert helpers.rests() == [REST]
    assert helpers.removed_rests() == []
    assert _number(hass, REST) == 2.0
    status = untracked_meter.rest_status(runtime, without)
    # Never saved, so a draft may hold it: no hint for it.
    assert status == {"removed_outside": [REST], "unsaved": [REST]}


async def test_sync_marks_a_rest_seen_in_the_settings_as_saved(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """Any sync that sees the rest in the settings marks it saved, delete or not."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _main_rest(hass, runtime)
    assert "saved" not in _energy_record(runtime, REST)
    assert await _sync(hass, runtime, prefs, delete=False) == []
    assert _energy_record(runtime, REST)["saved"] is True
    assert _number(hass, REST) == 2.0


async def test_sync_keeps_a_saved_rest_removed_outside(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """A later write that did not remove it keeps the helpers; the hint deletes them."""
    runtime = loaded_entry.runtime_data
    helpers = runtime.helpers
    prefs, _ = await _main_rest(hass, runtime)
    assert await _sync(hass, runtime, prefs, delete=False) == []
    without = _without(prefs, REST)
    # Removed on Home Assistant's energy page, then an unrelated panel save.
    assert await _sync(hass, runtime, without, delete=False) == []
    assert await _sync(hass, runtime, without, before=without) == []
    assert helpers.rests() == [REST]
    assert len(hass.config_entries.async_entries("template")) == 2
    assert helpers.removed_rests() == []
    assert untracked_meter.rest_status(runtime, without) == {
        "removed_outside": [REST],
        "unsaved": [],
    }
    # A retry knows no `before`: it keeps it too.
    assert await _sync(hass, runtime, without) == []
    assert helpers.rests() == [REST]

    async with runtime.lock:
        await untracked_meter.async_delete_removed_rest(hass, runtime, without, REST)
    await hass.async_block_till_done()
    assert helpers.rests() == []
    assert hass.config_entries.async_entries("template") == []
    assert [item["stat"] for item in helpers.removed_rests()] == [REST]


async def test_sync_keeps_an_unmarked_rest_a_backup_holds(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """A record from before `saved` counts as saved while a backup holds the rest."""
    runtime = loaded_entry.runtime_data
    helpers = runtime.helpers
    prefs, _ = await _main_rest(hass, runtime)
    await runtime.backups.async_add(
        {"device_consumption": prefs["device_consumption"]}, None, None, {}
    )
    without = _without(prefs, REST)
    assert await _sync(hass, runtime, without, before=without) == []
    assert helpers.rests() == [REST]
    assert "saved" not in _energy_record(runtime, REST)


async def test_sync_forgets_an_old_removal_of_a_rest_made_again(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """A new rest with the entity ID of a removed one is no removal begun."""
    runtime = loaded_entry.runtime_data
    helpers = runtime.helpers
    prefs, _ = await _main_rest(hass, runtime)
    await runtime.backups.async_add(
        {"device_consumption": prefs["device_consumption"]}, None, None, {}
    )
    without = _without(prefs, REST)
    assert await _sync(hass, runtime, without, before=prefs) == []
    assert [item["stat"] for item in helpers.removed_rests()] == [REST]

    made = await untracked_meter.async_create_rest(
        hass, helpers, without, MAIN, "Main rest", "Main rest power"
    )
    assert made["entity_id"] == REST
    again = deepcopy(without)
    _add_rest(again, made)
    assert await _sync(hass, runtime, again, before=without) == []
    assert helpers.removed_rests() == []
    # Removed outside later, an unrelated save keeps it.
    assert await _sync(hass, runtime, without, before=without) == []
    assert helpers.rests() == [REST]


@pytest.mark.parametrize("retry", [False, True])
async def test_sync_deletes_a_rest_that_was_never_saved(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None, retry: bool
) -> None:
    """Made for a draft that was discarded, it goes at a save (or retry) a day later."""
    runtime = loaded_entry.runtime_data
    helpers = runtime.helpers
    prefs, _ = await _main_rest(hass, runtime)
    without = _without(prefs, REST)
    await _age(runtime, REST)
    assert await _sync(hass, runtime, without, before=None if retry else without) == []
    assert helpers.rests() == []
    assert hass.config_entries.async_entries("template") == []
    # No setting and no backup ever held it: nothing to bring back.
    assert helpers.removed_rests() == []


async def test_sync_second_rest_does_not_count(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """Two rests of one parent: the older counts, the newer is unavailable."""
    runtime = loaded_entry.runtime_data
    helpers = runtime.helpers
    prefs = await energy_access.async_get_prefs(hass)
    first = await untracked_meter.async_create_rest(
        hass, helpers, prefs, MAIN, "Main rest", "Main rest power"
    )
    second = await untracked_meter.async_create_rest(
        hass, helpers, prefs, MAIN, "Second rest", "Second rest power"
    )
    _add_rest(prefs, first)
    _add_rest(prefs, second)
    assert await _sync(hass, runtime, prefs) == []
    newer = str(second["entity_id"])
    assert _number(hass, REST) == 0.0
    assert _number(hass, REST_POWER) == 300.0
    assert _number(hass, newer) is None
    assert _number(hass, str(second["stat_rate"])) is None
    record = _energy_record(runtime, newer)
    assert record["inputs"] == []
    assert record["pending"] is False
    assert record["last"] == 0.0
    assert _power_record(runtime, newer)["inputs"] == []
    status = untracked_meter.rest_status(runtime, prefs)
    assert status[newer]["problem"] == "not_counting"
    assert status[REST]["problem"] is None
    assert status["removed_outside"] == []

    # The older one gone, the newer one counts on from where it stopped.
    _meter(hass, MAIN, state="11.0")
    before, prefs = prefs, _without(prefs, REST)
    assert await _sync(hass, runtime, prefs, before=before) == []
    assert _number(hass, newer) == 0.0
    assert _number(hass, str(second["stat_rate"])) == 300.0
    assert untracked_meter.rest_status(runtime, prefs)[newer]["problem"] is None


async def test_sync_power_becomes_none_without_power(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """A child without a power sensor makes the power unavailable; energy goes on."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _main_rest(hass, runtime)
    _garage_below_main(prefs)
    assert await _sync(hass, runtime, prefs) == []
    assert _number(hass, REST_POWER) is None
    assert _power_record(runtime, REST)["inputs"] == []
    assert _number(hass, REST) == 2.0

    # With a power sensor of the garage the power is back.
    _meter(
        hass,
        "sensor.garage_power",
        device_class="power",
        unit="W",
        state_class="measurement",
        state="100",
    )
    _device(prefs, "sensor.garage_energy")["stat_rate"] = "sensor.garage_power"
    assert await _sync(hass, runtime, prefs) == []
    assert _number(hass, REST_POWER) == 200.0
    assert _power_record(runtime, REST)["inputs"][-1] == ["sensor.garage_power", -1]


async def test_sync_counts_nothing_for_a_daily_child(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A child that resets every day: the rest stays, its energy books nothing."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _main_rest(hass, runtime)
    daily: set[str] = {"sensor.garage_energy"}

    async def fake(hass: HomeAssistant, stats: Any) -> set[str]:
        return daily & set(stats)

    monkeypatch.setattr(untracked_meter, "async_daily_resetting", fake)
    _garage_below_main(prefs)
    assert await _sync(hass, runtime, prefs) == []
    assert _number(hass, REST) is None
    assert _number(hass, REST_POWER) is None
    record = _energy_record(runtime, REST)
    assert record["reason"] == "daily"
    assert record["last"] == 2.0
    assert untracked_meter.rest_status(runtime, prefs)[REST]["problem"] == "daily"

    daily.clear()
    assert await _sync(hass, runtime, prefs) == []
    assert _number(hass, REST) == 2.0
    assert _energy_record(runtime, REST)["reason"] is None
    assert untracked_meter.rest_status(runtime, prefs)[REST]["problem"] is None


@pytest.mark.parametrize(
    ("parent", "daily"),
    [
        # The device's own meter resets every day.
        (MAIN, "sensor.main_energy"),
        # Home without a home meter: the solar's daily yield.
        ("home", "sensor.solar_energy"),
        # An export or a battery charge counted with a minus sign.
        ("home", "sensor.grid_export"),
        ("home", "sensor.battery_in"),
    ],
)
async def test_create_rest_refused_for_any_daily_input(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    monkeypatch: pytest.MonkeyPatch,
    parent: str,
    daily: str,
) -> None:
    """Not only a child: any input that resets every day makes a rest refused."""

    async def fake(hass: HomeAssistant, stats: Any) -> set[str]:
        return {daily} & set(stats)

    monkeypatch.setattr(untracked_meter, "async_daily_resetting", fake)
    runtime = loaded_entry.runtime_data
    prefs = await energy_access.async_get_prefs(hass)
    with pytest.raises(ServiceValidationError) as err:
        await untracked_meter.async_create_rest(
            hass, runtime.helpers, prefs, parent, "Rest", "Rest power"
        )
    assert err.value.translation_key == "rest_daily"
    # The refusal names the meter, so it can be replaced.
    assert err.value.translation_placeholders == {"meters": daily}
    assert runtime.helpers.entries() == []


async def test_sync_counts_nothing_for_a_daily_parent(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The parent's meter resetting every day parks the rest as a child's would."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _main_rest(hass, runtime)

    async def fake(hass: HomeAssistant, stats: Any) -> set[str]:
        return {MAIN} & set(stats)

    monkeypatch.setattr(untracked_meter, "async_daily_resetting", fake)
    _meter(hass, "sensor.garage_energy", state="3.0")
    _garage_below_main(prefs)
    assert await _sync(hass, runtime, prefs) == []
    assert _number(hass, REST) is None
    record = _energy_record(runtime, REST)
    assert record["reason"] == "daily"
    assert record["inputs"] == []
    assert untracked_meter.rest_status(runtime, prefs)[REST]["problem"] == "daily"


async def test_sync_recreates_removed_rest(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Back in the settings, the helpers come back with the same entity IDs.

    The energy goes on from the last value the recorder holds.
    """
    runtime = loaded_entry.runtime_data
    helpers = runtime.helpers
    prefs, _ = await _main_rest(hass, runtime)
    await runtime.backups.async_add(
        {"device_consumption": prefs["device_consumption"]}, None, None, {}
    )
    assert await _sync(hass, runtime, _without(prefs, REST), before=prefs) == []
    assert hass.states.get(REST) is None
    # A new name makes Home Assistant pick another entity ID; it is renamed.
    item = await helpers.async_pop_removed(REST)
    assert item is not None
    await helpers.async_add_removed({**item, "name": "Renamed rest"})

    async def recorded(hass: HomeAssistant, entity_id: str) -> float | None:
        return {REST: 2.0}.get(entity_id)

    monkeypatch.setattr(untracked_meter, "_async_recorded_value", recorded)
    assert await _sync(hass, runtime, prefs) == []
    assert _number(hass, REST) == 2.0
    assert _number(hass, REST_POWER) == 300.0
    assert hass.states.get("sensor.renamed_rest") is None
    assert helpers.rests() == [REST]
    assert helpers.removed_rests() == []
    record = _energy_record(runtime, REST)
    assert record["entity_id"] == REST
    assert record["inputs"] == [[MAIN, 1], ["sensor.kitchen_energy", -1]]
    assert record["pending"] is False
    assert _power_record(runtime, REST)["entity_id"] == REST_POWER
    assert len(hass.config_entries.async_entries("template")) == 2
    _meter(hass, MAIN, state="13.0")
    await hass.async_block_till_done()
    assert _number(hass, REST) == 3.0


async def test_sync_recreated_rest_starts_at_zero_without_recorder(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """Without anything recorded the recreated energy starts at 0."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _main_rest(hass, runtime)
    await runtime.backups.async_add(
        {"device_consumption": prefs["device_consumption"]}, None, None, {}
    )
    assert await _sync(hass, runtime, _without(prefs, REST), before=prefs) == []
    # Without delete nothing comes back.
    assert await _sync(hass, runtime, prefs, delete=False) == []
    assert hass.states.get(REST) is None
    assert await _sync(hass, runtime, prefs) == []
    assert _number(hass, REST) == 0.0


async def test_recorded_value_reads_the_last_statistics(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The short-term statistics first, then the hourly ones; else None."""
    assert await untracked_meter._async_recorded_value(hass, REST) is None

    class Recorder:
        async def async_add_executor_job(self, func: Any, *args: Any) -> Any:
            return func(*args)

    short: dict[str, Any] = {}
    hourly: dict[str, Any] = {REST: [{"state": 4.5}]}
    monkeypatch.setattr(untracked_meter, "get_instance", lambda hass: Recorder())
    monkeypatch.setattr(
        untracked_meter, "get_last_short_term_statistics", lambda *a, **k: short
    )
    monkeypatch.setattr(untracked_meter, "get_last_statistics", lambda *a, **k: hourly)
    hass.config.components.add("recorder")
    assert await untracked_meter._async_recorded_value(hass, REST) == 4.5
    short[REST] = [{"state": 5.25}]
    assert await untracked_meter._async_recorded_value(hass, REST) == 5.25
    short.clear()
    hourly.clear()
    assert await untracked_meter._async_recorded_value(hass, REST) is None


async def test_sync_failure_is_reported_not_raised(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    """A rest that cannot be updated is logged and returned; it is tried again."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _main_rest(hass, runtime)
    energy_id = runtime.helpers.rest_helpers(REST)["rest_energy"]
    original = untracked_meter.async_update_template

    async def boom(
        hass: HomeAssistant, entry_id: str, *args: Any, **kwargs: Any
    ) -> None:
        if entry_id == energy_id:
            raise HomeAssistantError("boom")
        await original(hass, entry_id, *args, **kwargs)

    monkeypatch.setattr(untracked_meter, "async_update_template", boom)
    _garage_below_main(prefs)
    assert await _sync(hass, runtime, prefs) == [REST]
    # The power was switched off before the energy failed.
    assert _number(hass, REST_POWER) is None
    assert "sensor.main_rest" in caplog.text
    assert _energy_record(runtime, REST)["inputs"] == [
        [MAIN, 1],
        ["sensor.kitchen_energy", -1],
    ]
    monkeypatch.setattr(untracked_meter, "async_update_template", original)
    assert await _sync(hass, runtime, prefs) == []
    assert _number(hass, REST) == 2.0


async def test_sync_recreate_failure_is_undone(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A rest that cannot be made again leaves nothing and stays remembered."""
    runtime = loaded_entry.runtime_data
    helpers = runtime.helpers
    prefs, _ = await _main_rest(hass, runtime)
    await runtime.backups.async_add(
        {"device_consumption": prefs["device_consumption"]}, None, None, {}
    )
    assert await _sync(hass, runtime, _without(prefs, REST), before=prefs) == []
    original = untracked_meter.async_create_template

    async def power_fails(*args: Any, **kwargs: Any) -> tuple[str, str]:
        if args[3] == "power":
            raise HomeAssistantError("boom")
        return await original(*args, **kwargs)

    monkeypatch.setattr(untracked_meter, "async_create_template", power_fails)
    assert await _sync(hass, runtime, prefs) == [REST]
    assert hass.config_entries.async_entries("template") == []
    assert helpers.entries() == []
    assert [item["stat"] for item in helpers.removed_rests()] == [REST]


async def test_sync_finishes_a_removal_that_failed(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The next sync deletes what is left; the power helper stays known."""
    runtime = loaded_entry.runtime_data
    helpers = runtime.helpers
    prefs, _ = await _main_rest(hass, runtime)
    await runtime.backups.async_add(
        {"device_consumption": prefs["device_consumption"]}, None, None, {}
    )
    energy_id = helpers.rest_helpers(REST)["rest_energy"]
    original = hass.config_entries.async_remove

    async def energy_fails(entry_id: str) -> Any:
        if entry_id == energy_id:
            raise HomeAssistantError("boom")
        return await original(entry_id)

    monkeypatch.setattr(hass.config_entries, "async_remove", energy_fails)
    without = _without(prefs, REST)
    assert await _sync(hass, runtime, without, before=prefs) == [REST]
    assert helpers.rests() == [REST]
    monkeypatch.setattr(hass.config_entries, "async_remove", original)
    # Begun, the removal is finished even by a sync that knows no `before`.
    assert await _sync(hass, runtime, without) == []
    assert hass.config_entries.async_entries("template") == []
    [item] = helpers.removed_rests()
    assert item["power_entity"] == REST_POWER
    assert item["power_name"] == "Main rest power"


async def _unparked_at_40(
    hass: HomeAssistant,
    runtime: Any,
    monkeypatch: pytest.MonkeyPatch,
) -> dict[str, Any]:
    """Park the rest (daily child) at 2 kWh, count again, then read 40 kWh.

    The recorder is faked to hold 40 kWh as the rest's last value.
    """
    prefs, _ = await _main_rest(hass, runtime)
    daily: set[str] = {"sensor.garage_energy"}

    async def fake(hass: HomeAssistant, stats: Any) -> set[str]:
        return daily & set(stats)

    async def recorded(hass: HomeAssistant, entity_id: str) -> float | None:
        return {REST: 40.0}.get(entity_id)

    monkeypatch.setattr(untracked_meter, "async_daily_resetting", fake)
    monkeypatch.setattr(untracked_meter, "_async_recorded_value", recorded)
    _garage_below_main(prefs)
    assert await _sync(hass, runtime, prefs) == []
    assert _energy_record(runtime, REST)["last"] == 2.0
    daily.clear()
    assert await _sync(hass, runtime, prefs) == []
    assert _number(hass, REST) == 2.0
    assert _energy_record(runtime, REST)["last"] is None
    _meter(hass, "sensor.garage_energy", state="1.0")
    _meter(hass, MAIN, state="50.0")
    await hass.async_block_till_done()
    assert _number(hass, REST) == 40.0
    return prefs


async def test_sync_rebase_without_a_number_goes_on_from_the_recorder(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """An old input without a number: the new formula goes on from the recorder.

    Never from an old `last` (2 kWh), which would book a jump of -38 kWh.
    """
    runtime = loaded_entry.runtime_data
    prefs = await _unparked_at_40(hass, runtime, monkeypatch)
    _meter(hass, "sensor.kitchen_energy", state="unavailable")
    await hass.async_block_till_done()
    assert _number(hass, REST) is None
    _device(prefs, "sensor.kitchen_energy").pop("included_in_stat")
    assert await _sync(hass, runtime, prefs) == []
    assert _number(hass, REST) == 40.0
    assert _energy_record(runtime, REST)["inputs"] == [
        [MAIN, 1],
        ["sensor.garage_energy", -1],
    ]


async def test_sync_pending_without_a_number_goes_on_from_the_recorder(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Going pending without a number keeps no old `last`; the recorder's counts."""
    runtime = loaded_entry.runtime_data
    prefs = await _unparked_at_40(hass, runtime, monkeypatch)
    main = _number(hass, MAIN)
    _meter(hass, MAIN, state="unavailable")
    _meter(hass, "sensor.coffee_energy", state="2.0")
    _device(prefs, "sensor.coffee_energy")["included_in_stat"] = MAIN
    await energy_access.async_write(
        hass, {"device_consumption": prefs["device_consumption"]}
    )
    assert await _sync(hass, runtime, prefs) == []
    record = _energy_record(runtime, REST)
    assert record["pending"] is True
    assert record["last"] is None
    _meter(hass, MAIN, state=str(main))
    await hass.async_block_till_done()
    assert _number(hass, REST) == 40.0
    assert _energy_record(runtime, REST)["pending"] is False


async def test_sync_retries_a_failed_park(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A park whose write failed is written at the next sync."""
    runtime = loaded_entry.runtime_data
    helpers = runtime.helpers
    prefs = await energy_access.async_get_prefs(hass)
    first = await untracked_meter.async_create_rest(
        hass, helpers, prefs, MAIN, "Main rest", "Main rest power"
    )
    second = await untracked_meter.async_create_rest(
        hass, helpers, prefs, MAIN, "Second rest", "Second rest power"
    )
    _add_rest(prefs, first)
    _add_rest(prefs, second)
    newer = str(second["entity_id"])
    energy_id = helpers.rest_helpers(newer)["rest_energy"]
    original = untracked_meter.async_update_template

    async def boom(
        hass: HomeAssistant, entry_id: str, *args: Any, **kwargs: Any
    ) -> None:
        if entry_id == energy_id:
            raise HomeAssistantError("boom")
        await original(hass, entry_id, *args, **kwargs)

    monkeypatch.setattr(untracked_meter, "async_update_template", boom)
    assert await _sync(hass, runtime, prefs) == [newer]
    assert _number(hass, newer) == 0.0
    assert _energy_record(runtime, newer)["inputs"] == []
    monkeypatch.setattr(untracked_meter, "async_update_template", original)
    assert await _sync(hass, runtime, prefs) == []
    assert _number(hass, newer) is None
    assert _energy_record(runtime, newer)["last"] == 0.0


async def test_sync_keeps_the_users_availability(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """The user's own availability comes back when the helper counts again."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _main_rest(hass, runtime)
    power_id = runtime.helpers.rest_helpers(REST)["rest_power"]
    entry = hass.config_entries.async_get_entry(power_id)
    assert entry is not None
    own = "{{ true }}"
    hass.config_entries.async_update_entry(entry, options=with_availability(entry, own))
    await hass.async_block_till_done()
    _garage_below_main(prefs)
    assert await _sync(hass, runtime, prefs) == []
    assert _number(hass, REST_POWER) is None
    assert helper_options(entry)["availability"] == "{{ false }}"
    assert _power_record(runtime, REST)["availability"] == own

    _meter(
        hass,
        "sensor.garage_power",
        device_class="power",
        unit="W",
        state_class="measurement",
        state="100",
    )
    _device(prefs, "sensor.garage_energy")["stat_rate"] = "sensor.garage_power"
    assert await _sync(hass, runtime, prefs) == []
    assert _number(hass, REST_POWER) == 200.0
    assert helper_options(entry)["availability"] == own
    assert _power_record(runtime, REST)["availability"] is None


async def test_sync_deletes_power_helper_not_in_stat_rate(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """A save took its power: the power helper is deleted, energy goes on."""
    runtime = loaded_entry.runtime_data
    helpers = runtime.helpers
    prefs, _ = await _main_rest(hass, runtime)
    await runtime.backups.async_add(
        {"device_consumption": prefs["device_consumption"]}, None, None, {}
    )
    powered_prefs = deepcopy(prefs)
    del _device(prefs, REST)["stat_rate"]
    assert await _sync(hass, runtime, prefs, before=powered_prefs) == []
    assert hass.states.get(REST_POWER) is None
    assert list(helpers.rest_helpers(REST)) == ["rest_energy"]
    assert len(hass.config_entries.async_entries("template")) == 1
    assert _number(hass, REST) == 2.0
    assert untracked_meter.rest_status(runtime, prefs)[REST]["power"] is None

    # Removed and brought back without a power sensor: no power helper. The
    # deleted one stays known for a restore that brings the power back.
    assert await _sync(hass, runtime, _without(prefs, REST), before=prefs) == []
    assert helpers.removed_rests()[0]["power_entity"] == REST_POWER
    assert await _sync(hass, runtime, prefs) == []
    assert list(helpers.rest_helpers(REST)) == ["rest_energy"]


async def test_sync_without_delete_switches_off_power_not_in_stat_rate(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """Outside the panel the power helper only goes unavailable."""
    runtime = loaded_entry.runtime_data
    prefs, made = await _main_rest(hass, runtime)
    _device(prefs, REST)["stat_rate"] = "sensor.main_power"
    assert await _sync(hass, runtime, prefs, delete=False) == []
    assert _number(hass, REST_POWER) is None
    assert _power_record(runtime, REST)["inputs"] == []
    _device(prefs, REST)["stat_rate"] = made["stat_rate"]
    assert await _sync(hass, runtime, prefs, delete=False) == []
    assert _number(hass, REST_POWER) == 300.0


async def test_recreate_skips_power_not_in_stat_rate(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """A device brought back without its power sensor gets no power helper."""
    runtime = loaded_entry.runtime_data
    helpers = runtime.helpers
    prefs, _ = await _main_rest(hass, runtime)
    await runtime.backups.async_add(
        {"device_consumption": prefs["device_consumption"]}, None, None, {}
    )
    assert await _sync(hass, runtime, _without(prefs, REST), before=prefs) == []
    del _device(prefs, REST)["stat_rate"]
    assert await _sync(hass, runtime, prefs) == []
    assert list(helpers.rest_helpers(REST)) == ["rest_energy"]
    assert hass.states.get(REST_POWER) is None


async def test_resync_does_nothing_after_unload(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """A sync that was scheduled before the unload does not touch anything."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _main_rest(hass, runtime)
    _garage_below_main(prefs)
    _meter(hass, "sensor.garage_energy", state="unknown")
    await energy_access.async_write(
        hass, {"device_consumption": prefs["device_consumption"]}
    )
    await hass.async_block_till_done(wait_background_tasks=True)
    assert await _sync(hass, runtime, prefs) == []
    untracked_meter.async_cancel_rest_waits(runtime)
    assert await hass.config_entries.async_unload(loaded_entry.entry_id)
    _meter(hass, "sensor.garage_energy", state="3.0")
    await untracked_meter.async_resync(hass, runtime)
    await hass.async_block_till_done()
    assert _number(hass, REST) is None
    assert _energy_record(runtime, REST)["pending"] is True


async def test_sync_skips_devices_without_a_statistic(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """A device entry without `stat_consumption` breaks nothing."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _main_rest(hass, runtime)
    prefs["device_consumption"].append({"name": "broken"})
    assert await _sync(hass, runtime, prefs) == []
    assert untracked_meter.rest_status(runtime, prefs)[REST]["problem"] is None


async def test_setup_resumes_pending_rebase(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """A rebase that waited for its inputs goes on after a restart."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _main_rest(hass, runtime)
    _garage_below_main(prefs)
    _meter(hass, "sensor.garage_energy", state="unavailable")
    # Saved outside the panel: the listener's sync waits for the garage.
    await energy_access.async_write(
        hass, {"device_consumption": prefs["device_consumption"]}
    )
    await hass.async_block_till_done(wait_background_tasks=True)
    assert _energy_record(runtime, REST)["pending"] is True
    assert REST in runtime.rest_waits

    # Unloading stops the wait; the garage reports while the entry is down.
    assert await hass.config_entries.async_unload(loaded_entry.entry_id)
    assert runtime.rest_waits == {}
    _meter(hass, "sensor.garage_energy", state="3.0")
    await hass.async_block_till_done()
    assert _number(hass, REST) is None

    assert await hass.config_entries.async_setup(loaded_entry.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)
    runtime = loaded_entry.runtime_data
    assert _energy_record(runtime, REST)["pending"] is False
    assert _number(hass, REST) == 2.0
    _meter(hass, MAIN, state="13.0")
    await hass.async_block_till_done()
    assert _number(hass, REST) == 3.0


async def test_resync_logs_a_failure(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    """A sync of the listener or the setup that fails is logged, not raised."""

    async def boom(*args: Any, **kwargs: Any) -> list[str]:
        raise RuntimeError("boom")

    monkeypatch.setattr(untracked_meter, "async_sync", boom)
    await untracked_meter.async_resync(hass, loaded_entry.runtime_data)
    assert "Updating the rest devices failed" in caplog.text
    assert not loaded_entry.runtime_data.lock.locked()


# --- Power helpers a write deleted, renamed helpers, drafts -----------------


async def _saved_main_rest(
    hass: HomeAssistant, runtime: Any
) -> tuple[dict[str, Any], dict[str, str | None]]:
    """Make the rest of Main and let a sync see it saved, with its power."""
    prefs, made = await _main_rest(hass, runtime)
    assert await _sync(hass, runtime, prefs, delete=False) == []
    assert _power_record(runtime, REST)["saved"] is True
    return prefs, made


async def test_undo_brings_back_a_power_helper_a_save_deleted(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """A save took the power (deleted, remembered); undo makes it again, same ID."""
    runtime = loaded_entry.runtime_data
    helpers = runtime.helpers
    prefs, _ = await _saved_main_rest(hass, runtime)
    powerless = deepcopy(prefs)
    del _device(powerless, REST)["stat_rate"]
    for _ in range(2):
        # The save that drops `stat_rate` (a child without power, or the undo
        # of "Add power").
        assert await _sync(hass, runtime, powerless, before=prefs) == []
        assert hass.states.get(REST_POWER) is None
        assert list(helpers.rest_helpers(REST)) == ["rest_energy"]
        assert _energy_record(runtime, REST)["removed_power"] == {
            "name": "Main rest power",
            "entity_id": REST_POWER,
        }
        # Undo of that save: `stat_rate` names the deleted helper again.
        assert await _sync(hass, runtime, prefs, before=powerless) == []
        assert _number(hass, REST_POWER) == 300.0
        assert _power_record(runtime, REST)["entity_id"] == REST_POWER
        assert _energy_record(runtime, REST)["removed_power"] is None
        assert _number(hass, REST) == 2.0


async def test_power_of_a_failed_removal_comes_back_with_the_device(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Only the power went before a removal failed; undo then brings it back."""
    runtime = loaded_entry.runtime_data
    helpers = runtime.helpers
    prefs, _ = await _saved_main_rest(hass, runtime)
    # The save's backup holds the device.
    await runtime.backups.async_add(
        {"device_consumption": prefs["device_consumption"]}, None, None, {}
    )
    energy_id = helpers.rest_helpers(REST)["rest_energy"]
    original = hass.config_entries.async_remove

    async def energy_fails(entry_id: str) -> Any:
        if entry_id == energy_id:
            raise HomeAssistantError("boom")
        return await original(entry_id)

    monkeypatch.setattr(hass.config_entries, "async_remove", energy_fails)
    without = _without(prefs, REST)
    assert await _sync(hass, runtime, without, before=prefs) == [REST]
    assert hass.states.get(REST_POWER) is None
    monkeypatch.setattr(hass.config_entries, "async_remove", original)
    # The device is back (undo) before the removal was finished.
    assert await _sync(hass, runtime, prefs, before=without) == []
    assert helpers.removed_rests() == []
    assert _number(hass, REST_POWER) == 300.0
    assert _power_record(runtime, REST)["entity_id"] == REST_POWER


async def test_power_helper_renamed_and_fixed_outside_is_kept(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """Renamed, and `stat_rate` fixed on HA's page: an unrelated save keeps it."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _saved_main_rest(hass, runtime)
    er.async_get(hass).async_update_entity(
        REST_POWER, new_entity_id="sensor.main_rest_watts"
    )
    await hass.async_block_till_done()
    _device(prefs, REST)["stat_rate"] = "sensor.main_rest_watts"
    assert await _sync(hass, runtime, prefs, delete=False) == []
    assert await _sync(hass, runtime, prefs, before=prefs) == []
    assert _power_record(runtime, REST)["entity_id"] == "sensor.main_rest_watts"
    assert _number(hass, "sensor.main_rest_watts") == 300.0
    assert untracked_meter.rest_status(runtime, prefs)[REST]["power_unused"] is False


async def test_power_cleared_outside_is_switched_off_not_deleted(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """`stat_rate` cleared on HA's page: a later save keeps it; the hint deletes it."""
    runtime = loaded_entry.runtime_data
    helpers = runtime.helpers
    prefs, _ = await _saved_main_rest(hass, runtime)
    cleared = deepcopy(prefs)
    del _device(cleared, REST)["stat_rate"]
    assert await _sync(hass, runtime, cleared, delete=False) == []
    # An unrelated panel save and a retry.
    assert await _sync(hass, runtime, cleared, before=cleared) == []
    assert await _sync(hass, runtime, cleared) == []
    assert _number(hass, REST_POWER) is None
    assert "rest_power" in helpers.rest_helpers(REST)
    status = untracked_meter.rest_status(runtime, cleared)[REST]
    assert (status["power"], status["power_unused"]) == (REST_POWER, True)

    # Refused while it is the device's power sensor, or for no rest.
    for target, stat in ((prefs, REST), (cleared, "sensor.garage_energy")):
        with pytest.raises(ServiceValidationError) as err:
            async with runtime.lock:
                await untracked_meter.async_delete_unused_power(
                    hass, runtime, target, stat
                )
        assert err.value.translation_key == "rest_power_in_use"
    async with runtime.lock:
        await untracked_meter.async_delete_unused_power(hass, runtime, cleared, REST)
    await hass.async_block_till_done()
    assert list(helpers.rest_helpers(REST)) == ["rest_energy"]
    assert hass.states.get(REST_POWER) is None
    # A restore with the power sensor brings it back.
    assert await _sync(hass, runtime, prefs, before=cleared) == []
    assert _number(hass, REST_POWER) == 300.0


async def test_add_power_takes_back_a_power_helper_cleared_outside(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """`stat_rate` cleared on HA's page: Add power switches the old helper on."""
    runtime = loaded_entry.runtime_data
    helpers = runtime.helpers
    prefs, _ = await _saved_main_rest(hass, runtime)
    cleared = deepcopy(prefs)
    del _device(cleared, REST)["stat_rate"]
    assert await _sync(hass, runtime, cleared, delete=False) == []
    assert _number(hass, REST_POWER) is None
    assert _power_record(runtime, REST)["inputs"] == []
    entity_id = await untracked_meter.async_add_rest_power(
        hass, helpers, cleared, REST, "Other name"
    )
    await hass.async_block_till_done()
    assert entity_id == REST_POWER
    assert list(helpers.rest_helpers(REST)) == ["rest_energy", "rest_power"]
    assert _number(hass, REST_POWER) == 300.0
    assert _power_record(runtime, REST)["inputs"] == [
        ["sensor.main_power", 1],
        ["sensor.kitchen_power", -1],
    ]
    assert _energy_record(runtime, REST).get("removed_power") is None
    # Saved with it again, it is in line.
    assert await _sync(hass, runtime, prefs, before=cleared) == []
    assert _number(hass, REST_POWER) == 300.0
    assert untracked_meter.rest_status(runtime, prefs)[REST]["power_unused"] is False


async def test_add_power_restarts_the_grace_of_an_unsaved_power_helper(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """An old power helper no save used is taken back as made now (24 h again)."""
    runtime = loaded_entry.runtime_data
    helpers = runtime.helpers
    prefs, _ = await _main_rest(hass, runtime)
    unpowered = deepcopy(prefs)
    del _device(unpowered, REST)["stat_rate"]
    await _age(runtime, REST, "rest_power")
    assert (
        await untracked_meter.async_add_rest_power(
            hass, helpers, unpowered, REST, "Power"
        )
        == REST_POWER
    )
    # A save of another draft keeps it now.
    assert await _sync(hass, runtime, unpowered, before=unpowered) == []
    assert list(helpers.rest_helpers(REST)) == ["rest_energy", "rest_power"]


async def test_power_of_a_discarded_draft_goes_a_day_later(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """A power helper no saved setting used: kept while young, then deleted."""
    runtime = loaded_entry.runtime_data
    helpers = runtime.helpers
    prefs, _ = await _main_rest(hass, runtime)
    unpowered = deepcopy(prefs)
    del _device(unpowered, REST)["stat_rate"]
    assert await _sync(hass, runtime, unpowered, before=unpowered) == []
    assert "rest_power" in helpers.rest_helpers(REST)
    # Never saved: no hint for it.
    assert (
        untracked_meter.rest_status(runtime, unpowered)[REST]["power_unused"] is False
    )
    await _age(runtime, REST, "rest_power")
    assert await _sync(hass, runtime, unpowered, before=unpowered) == []
    assert list(helpers.rest_helpers(REST)) == ["rest_energy"]


async def test_energy_helper_renamed_and_fixed_outside(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """Renamed and fixed on HA's page: the records follow, nothing to delete."""
    runtime = loaded_entry.runtime_data
    helpers = runtime.helpers
    prefs, _ = await _saved_main_rest(hass, runtime)
    new = "sensor.main_other"
    er.async_get(hass).async_update_entity(REST, new_entity_id=new)
    await hass.async_block_till_done()
    _device(prefs, REST)["stat_consumption"] = new
    status = untracked_meter.rest_status(runtime, prefs)
    assert status["removed_outside"] == []
    assert status[new]["problem"] is None
    assert helpers.rests() == [new]
    assert _power_record(runtime, new)["stat"] == new
    with pytest.raises(ServiceValidationError):
        async with runtime.lock:
            await untracked_meter.async_delete_removed_rest(hass, runtime, prefs, REST)
    assert await _sync(hass, runtime, prefs, before=prefs) == []
    assert helpers.rests() == [new]
    assert _number(hass, new) == 2.0
    assert _number(hass, REST_POWER) == 300.0


async def test_renamed_energy_helper_is_not_rebased_from_zero(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """A formula change before the settings follow a rename books no drop."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _saved_main_rest(hass, runtime)
    new = "sensor.main_other"
    er.async_get(hass).async_update_entity(REST, new_entity_id=new)
    await hass.async_block_till_done()
    _meter(hass, "sensor.garage_energy", state="3.0")
    _garage_below_main(prefs)
    # The settings still name the old ID.
    assert await _sync(hass, runtime, prefs, delete=False) == []
    assert _number(hass, new) == 2.0
    _device(prefs, REST)["stat_consumption"] = new
    assert await _sync(hass, runtime, prefs, delete=False) == []
    assert _number(hass, new) == 2.0
    assert _energy_record(runtime, new)["inputs"][-1] == ["sensor.garage_energy", -1]


async def test_recreate_with_a_taken_entity_id_is_a_problem(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """Another entity took the old ID: no failure to retry, a problem to show."""
    runtime = loaded_entry.runtime_data
    helpers = runtime.helpers
    prefs, _ = await _saved_main_rest(hass, runtime)
    await runtime.backups.async_add(
        {"device_consumption": prefs["device_consumption"]}, None, None, {}
    )
    without = _without(prefs, REST)
    assert await _sync(hass, runtime, without, before=prefs) == []
    other = er.async_get(hass).async_get_or_create(
        "sensor", "other", "x", suggested_object_id="main_rest"
    )
    assert other.entity_id == REST
    assert await _sync(hass, runtime, prefs, before=without) == []
    assert helpers.rests() == []
    assert hass.config_entries.async_entries("template") == []
    assert [item["stat"] for item in helpers.removed_rests()] == [REST]
    status = untracked_meter.rest_status(runtime, prefs)
    assert status[REST] == {
        "parent": MAIN,
        "power": None,
        "power_unused": False,
        "problem": "id_taken",
    }
    # Once the ID is free again, the next sync makes it.
    er.async_get(hass).async_remove(REST)
    assert await _sync(hass, runtime, prefs) == []
    assert helpers.rests() == [REST]
    assert _number(hass, REST_POWER) == 300.0


async def test_a_young_rest_no_save_holds_stays(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """Another browser's save keeps a rest a draft made today; old, it goes."""
    runtime = loaded_entry.runtime_data
    helpers = runtime.helpers
    prefs, _ = await _main_rest(hass, runtime)
    record = _energy_record(runtime, REST)
    assert dt_util.parse_datetime(record["created"]) is not None
    without = _without(prefs, REST)
    assert await _sync(hass, runtime, without, before=without) == []
    assert helpers.rests() == [REST]
    assert untracked_meter.rest_status(runtime, without)["unsaved"] == [REST]
    # A record from before `created` counts as old.
    energy_id = helpers.rest_helpers(REST)["rest_energy"]
    await helpers.async_update_record(energy_id, {"created": None})
    assert await _sync(hass, runtime, without, before=without) == []
    assert helpers.rests() == []


async def test_sync_deletes_only_what_the_write_sent_without(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """Removed outside while the write ran: kept for the hint, not deleted."""
    runtime = loaded_entry.runtime_data
    helpers = runtime.helpers
    prefs, _ = await _saved_main_rest(hass, runtime)
    without = _without(prefs, REST)
    # The write sent the rest device; the settings read after it lack it.
    assert await _sync(hass, runtime, without, before=prefs, written=prefs) == []
    assert helpers.rests() == [REST]
    assert untracked_meter.rest_status(runtime, without)["removed_outside"] == [REST]
    # What the write did not send is deleted.
    assert await _sync(hass, runtime, without, before=prefs, written=without) == []
    assert helpers.rests() == []


# --- Child devices that are unavailable for a while --------------------------

KITCHEN = "sensor.kitchen_energy"


@pytest.fixture
def last_energy(monkeypatch: pytest.MonkeyPatch) -> dict[str, float]:
    """Return what the recorder holds: the last kWh of each meter."""
    known: dict[str, float] = {KITCHEN: 4.0}

    async def fake(hass: HomeAssistant, entity_id: str, *_: Any) -> float | None:
        return known.get(entity_id)

    async def until(hass: HomeAssistant, entity_id: str) -> datetime:
        return dt_util.utcnow()

    monkeypatch.setattr(untracked_meter, "_async_last_energy", fake)
    monkeypatch.setattr(untracked_meter, "_async_recorded_until", until)
    return known


async def _pass(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory, seconds: float
) -> None:
    """Let `seconds` pass, with the timers and syncs that are due."""
    freezer.tick(seconds)
    async_fire_time_changed(hass)
    await hass.async_block_till_done(wait_background_tasks=True)


async def _written_main_rest(
    hass: HomeAssistant, runtime: Any
) -> tuple[dict[str, Any], dict[str, str | None]]:
    """Make the rest of Main and write it to the settings; it reads 2 kWh."""
    prefs, made = await _main_rest(hass, runtime)
    await energy_access.async_write(
        hass, {"device_consumption": prefs["device_consumption"]}
    )
    await hass.async_block_till_done(wait_background_tasks=True)
    assert _energy_record(runtime, REST)["saved"] is True
    return prefs, made


async def _spin() -> None:
    """Let what is due run while a sync waits for the lock.

    `async_block_till_done` would wait for that sync, too.
    """
    for _ in range(20):
        await asyncio.sleep(0)


def _gone(hass: HomeAssistant, *entities: str) -> None:
    for entity in entities:
        hass.states.async_set(entity, "unavailable", {})


async def test_rest_energy_template_holds_a_missing_input(hass: HomeAssistant) -> None:
    """A held input reads its held value without a number, never less with one."""
    _energy_states(hass)
    held = {"sensor.a": 3.0}
    template = rest_energy_template(TERMS, -5, held)
    assert render(hass, template) == 0.0
    _gone(hass, "sensor.a")
    assert render(hass, template) == 0.0
    assert rest_value(hass, TERMS, energy=True, held=held) == 5.0
    # Back with more: what it counted meanwhile is no rest.
    _set(hass, "sensor.a", "3500", "Wh")
    assert render(hass, template) == -0.5
    assert rest_value(hass, TERMS, energy=True, held=held) == 4.5
    # Back from 0 (a meter that lost its count): no jump.
    _set(hass, "sensor.a", "0.1", "kWh")
    assert render(hass, template) == 0.0
    assert rest_value(hass, TERMS, energy=True, held=held) == 5.0
    # A number in a unit nobody knows, or another input missing: none.
    _set(hass, "sensor.a", "3", "bananas")
    assert render(hass, template) is None
    assert rest_value(hass, TERMS, energy=True, held=held) is None
    _gone(hass, "sensor.a", "sensor.b")
    assert render(hass, template) is None


async def test_rest_power_template_counts_a_missing_child_as_zero(
    hass: HomeAssistant,
) -> None:
    """As in the panel; without the parent's power there is none."""
    terms = [("sensor.p", 1), ("sensor.a", -1), ("sensor.b", -1)]
    _set(hass, "sensor.p", "500", "W")
    _set(hass, "sensor.a", "0.2", "kW")
    _set(hass, "sensor.b", "50", "W")
    template = rest_power_template(terms)
    assert render(hass, template) == 250.0
    _gone(hass, "sensor.a")
    assert render(hass, template) == 450.0
    _gone(hass, "sensor.p")
    assert render(hass, template) is None


async def test_missing_child_is_held_and_comes_back_without_a_jump(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
) -> None:
    """The rest counts on without the kitchen, and with it once it is back."""
    runtime = loaded_entry.runtime_data
    await _written_main_rest(hass, runtime)
    offset = _energy_record(runtime, REST)["offset"]

    _gone(hass, KITCHEN, "sensor.kitchen_power")
    await hass.async_block_till_done()
    assert _number(hass, REST_POWER) == 500.0
    assert _number(hass, REST) is None  # Only for the first minutes.
    await _pass(hass, freezer, 130)
    assert _number(hass, REST) == 2.0
    record = _energy_record(runtime, REST)
    assert record["held"] == {KITCHEN: 4.0}
    assert record["offset"] == offset
    assert record["pending"] is False

    # What Main uses meanwhile counts, also right after the outage began.
    _meter(hass, MAIN, state="13.0")
    await hass.async_block_till_done()
    assert _number(hass, REST) == 3.0

    # The kitchen counted 0.4 kWh meanwhile: that is no rest.
    _meter(hass, KITCHEN, state="4.4")
    await hass.async_block_till_done()
    assert _number(hass, REST) == 2.6
    await _pass(hass, freezer, 130)
    assert _number(hass, REST) == 2.6
    record = _energy_record(runtime, REST)
    assert not record["held"]
    assert record["offset"] == offset
    _meter(hass, KITCHEN, state="5.0")
    await hass.async_block_till_done()
    assert _number(hass, REST) == 2.0


async def test_child_that_lost_its_count_comes_back_without_a_jump(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
) -> None:
    """A plug that starts again at 0 after the outage books nothing."""
    runtime = loaded_entry.runtime_data
    await _written_main_rest(hass, runtime)
    _gone(hass, KITCHEN)
    await _pass(hass, freezer, 130)
    _meter(hass, KITCHEN, state="0.1")
    await hass.async_block_till_done()
    assert _number(hass, REST) == 2.0
    await _pass(hass, freezer, 130)
    assert _number(hass, REST) == 2.0
    assert not _energy_record(runtime, REST)["held"]
    _meter(hass, KITCHEN, state="0.6")
    await hass.async_block_till_done()
    assert _number(hass, REST) == 1.5


async def test_short_outage_changes_no_formula(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
) -> None:
    """A child back within the grace time leaves the helper as it is."""
    runtime = loaded_entry.runtime_data
    await _written_main_rest(hass, runtime)
    before = _energy_record(runtime, REST)
    _gone(hass, KITCHEN)
    await _pass(hass, freezer, 60)
    _meter(hass, KITCHEN, state="4.0")
    await _pass(hass, freezer, 130)
    assert _number(hass, REST) == 2.0
    assert _energy_record(runtime, REST) == before


async def test_missing_parent_gives_no_energy(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
) -> None:
    """The circuit's own meter is never replaced by an old value."""
    runtime = loaded_entry.runtime_data
    await _written_main_rest(hass, runtime)
    last_energy[MAIN] = 12.0
    _gone(hass, MAIN)
    await _pass(hass, freezer, 130)
    assert _number(hass, REST) is None
    assert not _energy_record(runtime, REST).get("held")
    _meter(hass, MAIN, state="12.5")
    await hass.async_block_till_done()
    assert _number(hass, REST) == 2.5


async def test_two_children_come_and_go(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
) -> None:
    """Each missing child is held for itself; the state never jumps."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _main_rest(hass, runtime)
    _meter(hass, "sensor.garage_energy", state="3.0")
    last_energy["sensor.garage_energy"] = 3.0
    _garage_below_main(prefs)
    await energy_access.async_write(
        hass, {"device_consumption": prefs["device_consumption"]}
    )
    await hass.async_block_till_done(wait_background_tasks=True)
    _gone(hass, KITCHEN)
    await _pass(hass, freezer, 130)
    _gone(hass, "sensor.garage_energy")
    await _pass(hass, freezer, 130)
    assert _energy_record(runtime, REST)["held"] == {
        KITCHEN: 4.0,
        "sensor.garage_energy": 3.0,
    }
    assert _number(hass, REST) == 2.0
    _meter(hass, KITCHEN, state="4.0")
    await _pass(hass, freezer, 130)
    assert _energy_record(runtime, REST)["held"] == {"sensor.garage_energy": 3.0}
    assert _number(hass, REST) == 2.0


async def test_missing_child_does_not_block_a_changed_formula(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
) -> None:
    """A device added while another one is unavailable: held at once."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _main_rest(hass, runtime)
    assert await _sync(hass, runtime, prefs) == []
    _gone(hass, KITCHEN)
    last_energy[REST] = 2.0
    _meter(hass, "sensor.garage_energy", state="3.0")
    _garage_below_main(prefs)

    async def recorded(hass: HomeAssistant, entity_id: str) -> float | None:
        return 2.0

    untracked = pytest.MonkeyPatch()
    untracked.setattr(untracked_meter, "_async_recorded_value", recorded)
    assert await _sync(hass, runtime, prefs) == []
    untracked.undo()
    assert _number(hass, REST) == 2.0
    record = _energy_record(runtime, REST)
    assert record["held"] == {KITCHEN: 4.0}
    assert record["pending"] is False


async def test_child_without_any_known_value_waits(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Without a last value nothing can be held; it is looked up again later."""
    runtime = loaded_entry.runtime_data
    await _written_main_rest(hass, runtime)
    last_energy.clear()
    _gone(hass, KITCHEN)
    await hass.async_block_till_done()
    # As after a restart: its count before was not seen.
    runtime.rest_gaps[REST][KITCHEN] = RestGap(dt_util.utcnow(), None)
    await _pass(hass, freezer, 130)
    assert _number(hass, REST) is None
    calls: list[str] = []
    resync = untracked_meter.async_resync

    async def count(*args: Any) -> None:
        calls.append("sync")
        await resync(*args)

    monkeypatch.setattr(untracked_meter, "async_resync", count)
    await _pass(hass, freezer, 300)
    assert calls == []
    # Its first statistics are there by the next try.
    last_energy[KITCHEN] = 4.0
    await _pass(hass, freezer, 310)
    assert calls == ["sync"]
    assert _number(hass, REST) == 2.0
    await _pass(hass, freezer, 3600)
    assert calls == ["sync"]


async def test_child_once_unknown_is_held_in_its_next_outage(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
) -> None:
    """A last count nobody knew says nothing about the next outage."""
    runtime = loaded_entry.runtime_data
    await _written_main_rest(hass, runtime)
    last_energy.clear()
    _gone(hass, KITCHEN)
    await _pass(hass, freezer, 60)
    runtime.rest_gaps[REST][KITCHEN] = RestGap(dt_util.utcnow(), None)
    await _pass(hass, freezer, 130)
    assert _number(hass, REST) is None
    _meter(hass, KITCHEN, state="4.0")
    await _pass(hass, freezer, 5)
    _gone(hass, KITCHEN)
    await _pass(hass, freezer, 130)
    assert _number(hass, REST) == 2.0


async def test_flapping_child_is_held_at_its_newest_count(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
) -> None:
    """A device that is back only for a moment does not fall back in time."""
    runtime = loaded_entry.runtime_data
    await _written_main_rest(hass, runtime)
    _gone(hass, KITCHEN)
    await _pass(hass, freezer, 130)
    _meter(hass, MAIN, state="42.0")
    await hass.async_block_till_done()
    assert _number(hass, REST) == 32.0
    for _ in range(3):
        _meter(hass, KITCHEN, state="34.0")
        await _pass(hass, freezer, 30)
        assert _number(hass, REST) == 2.0
        _gone(hass, KITCHEN)
        await _pass(hass, freezer, 130)
        # The statistics still say 4; it was seen at 34.
        assert _energy_record(runtime, REST)["held"] == {KITCHEN: 34.0}
        assert _number(hass, REST) == 2.0


async def test_child_that_restarts_quickly_at_0_makes_no_jump(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
) -> None:
    """A plug that reboots within seconds and lost its count books nothing."""
    runtime = loaded_entry.runtime_data
    await _written_main_rest(hass, runtime)
    _gone(hass, KITCHEN)
    await _pass(hass, freezer, 30)
    _meter(hass, KITCHEN, state="0.0")
    await hass.async_block_till_done(wait_background_tasks=True)
    assert _number(hass, REST) == 2.0
    # Whether the count is lost shows after a while; from then on it counts.
    _meter(hass, KITCHEN, state="0.5")
    await _pass(hass, freezer, 130)
    assert _number(hass, REST) == 2.0
    assert runtime.rest_gaps[REST] == {}
    assert not _energy_record(runtime, REST)["held"]
    _meter(hass, KITCHEN, state="0.8")
    await _pass(hass, freezer, 130)
    assert _number(hass, REST) == 1.7


@pytest.mark.parametrize("outage", [30, 130])
async def test_child_that_reads_0_for_a_moment_changes_nothing(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
    outage: int,
) -> None:
    """Some integrations report 0 after a reconnect, then the real count."""
    runtime = loaded_entry.runtime_data
    await _written_main_rest(hass, runtime)
    offset = _energy_record(runtime, REST)["offset"]
    for _ in range(2):
        _gone(hass, KITCHEN)
        await _pass(hass, freezer, outage)
        _meter(hass, KITCHEN, state="0")
        await _pass(hass, freezer, 2)
        assert _number(hass, REST) == 2.0
        _meter(hass, KITCHEN, state="4.0")
        await _pass(hass, freezer, 130)
        assert _number(hass, REST) == 2.0
        record = _energy_record(runtime, REST)
        assert record["offset"] == offset
        assert not record["held"]
        assert runtime.rest_gaps[REST] == {}


@pytest.mark.parametrize("back_first", [False, True])
async def test_child_that_lost_its_count_during_a_restart(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
    back_first: bool,
) -> None:
    """A power cut restarts Home Assistant and the plug, which starts at 0."""
    await _written_main_rest(hass, loaded_entry.runtime_data)
    assert await hass.config_entries.async_unload(loaded_entry.entry_id)
    _gone(hass, KITCHEN)
    if back_first:
        _meter(hass, KITCHEN, state="0.0")
    assert await hass.config_entries.async_setup(loaded_entry.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)
    await _pass(hass, freezer, 30)
    _meter(hass, KITCHEN, state="0.0")
    await _pass(hass, freezer, 1)
    assert _number(hass, REST) == 2.0
    await _pass(hass, freezer, 130)
    assert _number(hass, REST) == 2.0
    record = _energy_record(loaded_entry.runtime_data, REST)
    assert not record["held"]
    assert list(record["resets"]) == [KITCHEN]
    _meter(hass, KITCHEN, state="0.5")
    await hass.async_block_till_done()
    assert _number(hass, REST) == 1.5


async def test_count_before_a_known_reset_is_not_used_again(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """After a second restart the statistics may still say the old count."""
    runtime = loaded_entry.runtime_data
    await _written_main_rest(hass, runtime)
    _gone(hass, KITCHEN)
    await _pass(hass, freezer, 30)
    _meter(hass, KITCHEN, state="0.0")
    await _pass(hass, freezer, 1)
    await _pass(hass, freezer, 130)
    asked: list[datetime | None] = []
    reset = dt_util.parse_datetime(_energy_record(runtime, REST)["resets"][KITCHEN])

    async def stale(
        hass: HomeAssistant, entity_id: str, after: datetime | None = None
    ) -> float | None:
        asked.append(after)
        return None if after == reset else 4.0

    monkeypatch.setattr(untracked_meter, "_async_last_energy", stale)
    assert await hass.config_entries.async_unload(loaded_entry.entry_id)
    assert await hass.config_entries.async_setup(loaded_entry.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)
    await _pass(hass, freezer, 130)
    assert asked
    assert _number(hass, REST) == 2.0


async def test_changed_formula_takes_over_no_step(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
) -> None:
    """The child missing at the create is back before the save, with a new one."""
    runtime = loaded_entry.runtime_data
    _gone(hass, KITCHEN)
    prefs = await energy_access.async_get_prefs(hass)
    made = await untracked_meter.async_create_rest(
        hass, runtime.helpers, prefs, MAIN, "Main rest", "Main rest power"
    )
    _add_rest(prefs, made)
    _meter(hass, KITCHEN, state="34.0")
    _meter(hass, "sensor.garage_energy", state="3.0")
    await hass.async_block_till_done()
    assert _number(hass, REST) == -30.0  # Nothing watches a draft.
    _garage_below_main(prefs)
    assert await _sync(hass, runtime, prefs) == []
    assert _number(hass, REST) == 0.0


async def test_changed_formula_keeps_what_a_flapping_child_counted(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
) -> None:
    """A child back and gone while a save holds the lock is held at its new count."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _written_main_rest(hass, runtime)
    _gone(hass, KITCHEN)
    await _pass(hass, freezer, 130)
    _meter(hass, MAIN, state="42.0")
    async with runtime.lock:
        _meter(hass, KITCHEN, state="34.0")
        await _spin()
        _gone(hass, KITCHEN)
        await _spin()
        _meter(hass, "sensor.garage_energy", state="3.0")
        _garage_below_main(prefs)
        await untracked_meter.async_sync(hass, runtime, prefs, delete=False)
    await hass.async_block_till_done()
    assert _number(hass, REST) == 2.0
    assert _energy_record(runtime, REST)["held"] == {KITCHEN: 34.0}


async def test_child_back_and_gone_while_the_sync_waits(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
) -> None:
    """The count of its short return is the one it is held at."""
    runtime = loaded_entry.runtime_data
    await _written_main_rest(hass, runtime)
    _gone(hass, KITCHEN)
    await _pass(hass, freezer, 130)
    _meter(hass, MAIN, state="42.0")
    async with runtime.lock:
        _meter(hass, KITCHEN, state="34.0")
        await _spin()
        _gone(hass, KITCHEN)
        await _spin()
    await hass.async_block_till_done(wait_background_tasks=True)
    assert _number(hass, REST) == 2.0
    assert _energy_record(runtime, REST)["held"] == {KITCHEN: 34.0}


async def test_child_that_restarts_at_0_during_a_sync(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The watch listens until the next one takes over."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _written_main_rest(hass, runtime)
    bridge = untracked_meter._async_bridge_gaps

    async def slow(*args: Any) -> None:
        _gone(hass, KITCHEN)
        await _spin()
        _meter(hass, KITCHEN, state="0.0")
        await _spin()
        monkeypatch.setattr(untracked_meter, "_async_bridge_gaps", bridge)
        await bridge(*args)

    monkeypatch.setattr(untracked_meter, "_async_bridge_gaps", slow)
    assert await _sync(hass, runtime, prefs, delete=False) == []
    await _pass(hass, freezer, 1)
    assert _number(hass, REST) == 2.0
    await _pass(hass, freezer, 130)
    assert _number(hass, REST) == 2.0
    assert not _energy_record(runtime, REST)["held"]


async def test_correction_is_not_made_twice(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The record could not be saved after the formula was written."""
    runtime = loaded_entry.runtime_data
    await _written_main_rest(hass, runtime)
    _gone(hass, KITCHEN)
    await _pass(hass, freezer, 30)
    _meter(hass, KITCHEN, state="0.0")
    await _pass(hass, freezer, 1)
    update = runtime.helpers.async_update_record

    async def fail(*args: Any) -> None:
        await update(*args)
        raise OSError("disk full")

    monkeypatch.setattr(runtime.helpers, "async_update_record", fail)
    await _pass(hass, freezer, 130)
    monkeypatch.setattr(runtime.helpers, "async_update_record", update)
    await _pass(hass, freezer, 610)
    assert _number(hass, REST) == 2.0


async def test_deleted_power_helper_does_not_stop_the_energy(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
    caplog: pytest.LogCaptureFixture,
) -> None:
    """Deleted by hand under 0.14.0: nothing to write, the energy goes on."""
    runtime = loaded_entry.runtime_data
    await _written_main_rest(hass, runtime)
    helpers = runtime.helpers
    power_id = helpers.rest_helpers(REST)["rest_power"]
    record = {**helpers.record(power_id), "gaps": None}
    await hass.config_entries.async_remove(power_id)
    await hass.async_block_till_done()
    await helpers.async_add(power_id, record)
    _gone(hass, KITCHEN)
    await _pass(hass, freezer, 130)
    assert _number(hass, REST) == 2.0
    assert "could not be updated" not in caplog.text


async def test_failing_power_helper_does_not_stop_the_energy(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The energy is brought in line, and the failure is still reported."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _written_main_rest(hass, runtime)

    async def fail(*args: Any) -> None:
        raise RuntimeError("no")

    monkeypatch.setattr(untracked_meter, "_async_set_power", fail)
    _meter(hass, "sensor.garage_energy", state="3.0")
    _garage_below_main(prefs)
    assert await _sync(hass, runtime, prefs) == [REST]
    assert _number(hass, REST) == 2.0
    assert REST in runtime.rest_waits
    assert REST in runtime.rest_retries


async def test_restart_while_a_child_reads_less_than_before(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
) -> None:
    """Held at its last count; whether it started again is judged anew."""
    await _written_main_rest(hass, loaded_entry.runtime_data)
    _gone(hass, KITCHEN)
    await _pass(hass, freezer, 130)
    assert await hass.config_entries.async_unload(loaded_entry.entry_id)
    _meter(hass, KITCHEN, state="0.0")
    assert await hass.config_entries.async_setup(loaded_entry.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)
    runtime = loaded_entry.runtime_data
    await _pass(hass, freezer, 60)
    assert _energy_record(runtime, REST)["held"] == {KITCHEN: 4.0}
    await _pass(hass, freezer, 70)
    assert not _energy_record(runtime, REST)["held"]
    assert _number(hass, REST) == 2.0


async def test_child_back_in_an_unknown_unit_is_let_go(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
) -> None:
    """Nothing can be compared; the offset stays and the energy has no value."""
    runtime = loaded_entry.runtime_data
    await _written_main_rest(hass, runtime)
    offset = _energy_record(runtime, REST)["offset"]
    _gone(hass, KITCHEN)
    await _pass(hass, freezer, 130)
    _set(hass, KITCHEN, "3", "bananas")
    await _pass(hass, freezer, 5)
    record = _energy_record(runtime, REST)
    assert not record["held"]
    assert record["offset"] == offset
    assert _number(hass, REST) is None
    _meter(hass, KITCHEN, state="4.0")
    await hass.async_block_till_done()
    assert _number(hass, REST) == 2.0


def _total(hass: HomeAssistant, entity: str, state: str) -> None:
    """Set a meter that may count down."""
    hass.states.async_set(
        entity,
        state,
        {
            "device_class": "energy",
            "state_class": "total",
            "unit_of_measurement": "kWh",
        },
    )


@pytest.mark.parametrize("outage", [30, 130])
async def test_child_that_may_count_down_is_followed(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
    outage: int,
) -> None:
    """A circuit with solar counted down meanwhile: it did not start again."""
    runtime = loaded_entry.runtime_data
    _total(hass, KITCHEN, "4.0")
    await _written_main_rest(hass, runtime)
    _gone(hass, KITCHEN)
    await _pass(hass, freezer, outage)
    _meter(hass, MAIN, state="11.0")
    _total(hass, KITCHEN, "3.0")
    await _pass(hass, freezer, 1)
    await _pass(hass, freezer, 130)
    assert _number(hass, REST) == 2.0
    assert not _energy_record(runtime, REST)["held"]
    # Nearly nothing left: this one did start again.
    _gone(hass, KITCHEN)
    await _pass(hass, freezer, outage)
    _total(hass, KITCHEN, "0.0")
    await _pass(hass, freezer, 1)
    await _pass(hass, freezer, 130)
    assert _number(hass, REST) == 2.0


async def test_much_older_statistics_say_nothing(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The child's stopped long ago at 500; the rest never counted that."""
    await _written_main_rest(hass, loaded_entry.runtime_data)
    old = dt_util.utcnow() - timedelta(days=30)

    async def stale(
        hass: HomeAssistant, entity_id: str, after: datetime | None = None
    ) -> float | None:
        return 500.0 if after is None or after < old else None

    monkeypatch.setattr(untracked_meter, "_async_last_energy", stale)
    assert await hass.config_entries.async_unload(loaded_entry.entry_id)
    assert await hass.config_entries.async_setup(loaded_entry.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)
    await _pass(hass, freezer, 130)
    assert _number(hass, REST) == 2.0
    assert not _energy_record(loaded_entry.runtime_data, REST).get("resets")


async def test_new_rest_compares_nothing_with_the_statistics(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Its formula was just made from the live counts."""

    async def never(hass: HomeAssistant, entity_id: str) -> None:
        return None

    monkeypatch.setattr(untracked_meter, "_async_recorded_until", never)
    last_energy[KITCHEN] = 500.0
    await _written_main_rest(hass, loaded_entry.runtime_data)
    await _pass(hass, freezer, 130)
    assert _number(hass, REST) == 2.0


async def test_child_gone_again_while_its_restart_is_written(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The count before the restart is not taken off a second time."""
    runtime = loaded_entry.runtime_data
    await _written_main_rest(hass, runtime)
    _gone(hass, KITCHEN)
    await _pass(hass, freezer, 30)
    _meter(hass, KITCHEN, state="0.0")
    await _pass(hass, freezer, 1)
    write = untracked_meter.async_update_template

    async def slow(*args: Any, **kwargs: Any) -> None:
        await write(*args, **kwargs)
        _gone(hass, KITCHEN)
        await _spin()

    monkeypatch.setattr(untracked_meter, "async_update_template", slow)
    await _pass(hass, freezer, 125)
    monkeypatch.setattr(untracked_meter, "async_update_template", write)
    await _pass(hass, freezer, 130)
    _meter(hass, KITCHEN, state="0.0")
    await _pass(hass, freezer, 1)
    await _pass(hass, freezer, 130)
    assert _number(hass, REST) == 2.0


async def test_new_child_that_reads_0_and_is_gone_again(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
) -> None:
    """Missing at the create, its first real count still makes no step."""
    runtime = loaded_entry.runtime_data
    _gone(hass, KITCHEN)
    await _written_main_rest(hass, runtime)
    _meter(hass, KITCHEN, state="0.0")
    await _pass(hass, freezer, 5)
    _gone(hass, KITCHEN)
    await _pass(hass, freezer, 130)
    _meter(hass, KITCHEN, state="34.0")
    await _pass(hass, freezer, 5)
    assert _number(hass, REST) == 2.0


async def test_changing_kind_of_missing_does_not_restart_the_grace(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
) -> None:
    """`unknown` and `unavailable` in turn are one outage."""
    runtime = loaded_entry.runtime_data
    await _written_main_rest(hass, runtime)
    for state in ("unavailable", "unknown", "unavailable"):
        hass.states.async_set(KITCHEN, state, {})
        await _pass(hass, freezer, 50)
    assert _energy_record(runtime, REST)["held"] == {KITCHEN: 4.0}
    assert _number(hass, REST) == 2.0


async def test_failed_sync_is_tried_again(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A formula that could not be written once is written later."""
    runtime = loaded_entry.runtime_data
    await _written_main_rest(hass, runtime)
    write = untracked_meter.async_update_template

    async def fail(*args: Any, **kwargs: Any) -> None:
        raise RuntimeError("no")

    monkeypatch.setattr(untracked_meter, "async_update_template", fail)
    _gone(hass, KITCHEN)
    await _pass(hass, freezer, 130)
    assert _number(hass, REST) is None
    monkeypatch.setattr(untracked_meter, "async_update_template", write)
    await _pass(hass, freezer, 610)
    assert _number(hass, REST) == 2.0
    # And the watch goes on.
    _meter(hass, KITCHEN, state="4.5")
    await hass.async_block_till_done(wait_background_tasks=True)
    assert not _energy_record(runtime, REST)["held"]


async def test_child_missing_while_the_parent_is_waited_for(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
) -> None:
    """The parent back is enough; the child gone meanwhile is held."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _written_main_rest(hass, runtime)
    _gone(hass, MAIN)
    _meter(hass, "sensor.garage_energy", state="3.0")
    _garage_below_main(prefs)
    await energy_access.async_write(
        hass, {"device_consumption": prefs["device_consumption"]}
    )
    await hass.async_block_till_done(wait_background_tasks=True)
    assert _energy_record(runtime, REST)["pending"] is True
    _gone(hass, KITCHEN)
    await _pass(hass, freezer, 600)
    _meter(hass, MAIN, state="12.0")
    await hass.async_block_till_done(wait_background_tasks=True)
    record = _energy_record(runtime, REST)
    assert record["pending"] is False
    assert record["held"] == {KITCHEN: 4.0}
    assert _number(hass, REST) is not None


async def test_waiting_for_an_unknown_child_tries_again(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
) -> None:
    """Its first statistics end the wait, without a value of its own."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _main_rest(hass, runtime)
    _garage_below_main(prefs)
    _gone(hass, "sensor.garage_energy")
    await energy_access.async_write(
        hass, {"device_consumption": prefs["device_consumption"]}
    )
    await hass.async_block_till_done(wait_background_tasks=True)
    assert _energy_record(runtime, REST)["pending"] is True
    last_energy["sensor.garage_energy"] = 3.0
    await _pass(hass, freezer, 610)
    assert _energy_record(runtime, REST)["pending"] is False
    assert _number(hass, REST) == 2.0


async def test_unload_during_a_sync_leaves_no_watch(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """A sync that ends after the unload listens to nothing any more."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _written_main_rest(hass, runtime)
    assert REST in runtime.rest_waits
    assert await hass.config_entries.async_unload(loaded_entry.entry_id)
    await _sync(hass, runtime, prefs, delete=False)
    assert runtime.rest_waits == {}
    _garage_below_main(prefs)
    _gone(hass, "sensor.garage_energy")
    await _sync(hass, runtime, prefs, delete=False)
    assert runtime.rest_waits == {}


async def test_restart_keeps_holding_and_grants_the_grace_again(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    freezer: FrozenDateTimeFactory,
) -> None:
    """Devices that are slow after a restart do not rewrite the helper at once."""
    runtime = loaded_entry.runtime_data
    await _written_main_rest(hass, runtime)
    assert await hass.config_entries.async_unload(loaded_entry.entry_id)
    assert runtime.rest_waits == {}
    _gone(hass, KITCHEN)
    assert await hass.config_entries.async_setup(loaded_entry.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)
    runtime = loaded_entry.runtime_data
    assert not _energy_record(runtime, REST).get("held")
    await _pass(hass, freezer, 130)
    assert _energy_record(runtime, REST)["held"] == {KITCHEN: 4.0}
    assert _number(hass, REST) == 2.0

    # Back while Energy Flow Mapper is not running: the setup lets it go.
    assert await hass.config_entries.async_unload(loaded_entry.entry_id)
    _meter(hass, KITCHEN, state="4.5")
    assert await hass.config_entries.async_setup(loaded_entry.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)
    assert not _energy_record(loaded_entry.runtime_data, REST)["held"]
    assert _number(hass, REST) == 1.5


async def test_power_helper_of_an_older_version_learns_gaps(
    hass: HomeAssistant, loaded_entry: MockConfigEntry, powered: None
) -> None:
    """A power formula written by 0.14.0 is written again once."""
    runtime = loaded_entry.runtime_data
    prefs, _ = await _main_rest(hass, runtime)
    helpers = runtime.helpers
    power_id = helpers.rest_helpers(REST)["rest_power"]
    await helpers.async_update_record(power_id, {"gaps": None})
    await untracked_meter.async_update_template(hass, power_id, "{{ 7 }}")
    await hass.async_block_till_done()
    assert await _sync(hass, runtime, prefs) == []
    assert _number(hass, REST_POWER) == 300.0
    _gone(hass, "sensor.kitchen_power")
    await hass.async_block_till_done()
    assert _number(hass, REST_POWER) == 500.0


async def test_create_rest_with_a_missing_child(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
) -> None:
    """An unavailable plug does not block the create; it is held from the start."""
    runtime = loaded_entry.runtime_data
    _gone(hass, KITCHEN, "sensor.kitchen_power")
    prefs = await energy_access.async_get_prefs(hass)
    made = await untracked_meter.async_create_rest(
        hass, runtime.helpers, prefs, MAIN, "Main rest", "Main rest power"
    )
    await hass.async_block_till_done()
    assert _number(hass, REST) == 0.0
    assert _number(hass, str(made["stat_rate"])) == 500.0
    record = _energy_record(runtime, REST)
    assert record["held"] == {KITCHEN: 4.0}
    assert record["held_new"] == [KITCHEN]
    _add_rest(prefs, made)
    await energy_access.async_write(
        hass, {"device_consumption": prefs["device_consumption"]}
    )
    await hass.async_block_till_done(wait_background_tasks=True)
    # It went on counting, also before the rest was made: that is no rest.
    _meter(hass, KITCHEN, state="34.0")
    await hass.async_block_till_done(wait_background_tasks=True)
    assert _number(hass, REST) == 0.0
    record = _energy_record(runtime, REST)
    assert not record["held"]
    assert not record["held_new"]
    _meter(hass, KITCHEN, state="35.0")
    await hass.async_block_till_done()
    assert _number(hass, REST) == -1.0


@pytest.mark.parametrize(
    ("missing", "names"),
    [((MAIN,), "Main meter"), ((KITCHEN,), "Kitchen plug"), ((MAIN, KITCHEN), None)],
)
async def test_create_refusal_names_the_meters_without_a_value(
    hass: HomeAssistant,
    loaded_entry: MockConfigEntry,
    powered: None,
    last_energy: dict[str, float],
    missing: tuple[str, ...],
    names: str | None,
) -> None:
    """The user learns which meter to look at."""
    last_energy.clear()
    for entity, name in ((MAIN, "Main meter"), (KITCHEN, "Kitchen plug")):
        if entity in missing:
            hass.states.async_set(entity, "unavailable", {"friendly_name": name})
    prefs = await energy_access.async_get_prefs(hass)
    with pytest.raises(ServiceValidationError) as err:
        await untracked_meter.async_create_rest(
            hass, loaded_entry.runtime_data.helpers, prefs, MAIN, "x", "y"
        )
    assert err.value.translation_key == "rest_inputs_unavailable"
    assert err.value.translation_placeholders == {
        "meters": names or "Main meter, Kitchen plug"
    }


@pytest.mark.parametrize(("unit", "kwh"), [("kWh", 4.5), ("Wh", 0.0045), (None, None)])
async def test_last_energy_reads_the_statistics_in_kwh(
    hass: HomeAssistant,
    monkeypatch: pytest.MonkeyPatch,
    unit: str | None,
    kwh: float | None,
) -> None:
    """The last state of the statistics, converted by the unit they are kept in."""
    assert await untracked_meter._async_last_energy(hass, KITCHEN) is None

    class Recorder:
        async def async_add_executor_job(self, func: Any, *args: Any) -> Any:
            return func(*args)

    monkeypatch.setattr(untracked_meter, "get_instance", lambda hass: Recorder())
    monkeypatch.setattr(
        untracked_meter,
        "get_metadata",
        lambda hass, statistic_ids: {KITCHEN: (1, {"unit_of_measurement": unit})},
    )
    monkeypatch.setattr(
        untracked_meter, "get_last_short_term_statistics", lambda *a, **k: {}
    )
    monkeypatch.setattr(
        untracked_meter,
        "get_last_statistics",
        lambda *a, **k: {KITCHEN: [{"state": 4.5, "start": 0.0}]},
    )
    hass.config.components.add("recorder")
    assert await untracked_meter._async_last_energy(hass, KITCHEN) == kwh
    monkeypatch.setattr(untracked_meter, "get_metadata", lambda hass, statistic_ids: {})
    assert await untracked_meter._async_last_energy(hass, KITCHEN) is None


@pytest.mark.parametrize(
    ("after", "kwh"),
    [
        (None, 4.5),
        ("2026-12-23T09:59:00+00:00", 4.5),
        ("2026-12-23T10:04:00+00:00", 4.5),
        ("2026-12-23T10:05:00+00:00", None),
    ],
)
async def test_last_energy_from_before_a_reset_says_nothing(
    hass: HomeAssistant,
    monkeypatch: pytest.MonkeyPatch,
    after: str | None,
    kwh: float | None,
) -> None:
    """The row of 10:00 to 10:05 may hold the count after a reset within it."""

    class Recorder:
        async def async_add_executor_job(self, func: Any, *args: Any) -> Any:
            return func(*args)

    start = dt_util.parse_datetime("2026-12-23T10:00:00+00:00")
    assert start is not None
    monkeypatch.setattr(untracked_meter, "get_instance", lambda hass: Recorder())
    monkeypatch.setattr(
        untracked_meter,
        "get_metadata",
        lambda hass, statistic_ids: {KITCHEN: (1, {"unit_of_measurement": "kWh"})},
    )
    monkeypatch.setattr(
        untracked_meter,
        "get_last_short_term_statistics",
        lambda *a, **k: {KITCHEN: [{"state": 4.5, "start": start.timestamp()}]},
    )
    hass.config.components.add("recorder")
    since = dt_util.parse_datetime(after) if after is not None else None
    assert await untracked_meter._async_last_energy(hass, KITCHEN, since) == kwh
    assert await untracked_meter._async_recorded_until(
        hass, KITCHEN
    ) == start + timedelta(minutes=5)
