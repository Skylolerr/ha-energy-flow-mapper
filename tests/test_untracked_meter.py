"""Tests for the templates of rest devices."""

from __future__ import annotations

from copy import deepcopy
from typing import Any

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers.template import Template

from custom_components.energy_flow_mapper import (
    energy_access,
    solar_setup,
    untracked_meter,
)
from custom_components.energy_flow_mapper.const import DOMAIN
from custom_components.energy_flow_mapper.device_rules import Method
from custom_components.energy_flow_mapper.untracked_meter import (
    rest_energy_template,
    rest_power_template,
    rest_value,
)

from .common import MockConfigEntry, WebSocketGenerator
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
    assert "+ 0" not in rest_energy_template(TERMS, 0)
    assert ") | round(1)" in rest_power_template(TERMS)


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
