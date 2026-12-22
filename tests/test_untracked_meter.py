"""Tests for the templates of rest devices."""

from __future__ import annotations

from typing import Any

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.helpers.template import Template

from custom_components.energy_flow_mapper import solar_setup
from custom_components.energy_flow_mapper.device_rules import Method
from custom_components.energy_flow_mapper.untracked_meter import (
    rest_energy_template,
    rest_power_template,
    rest_value,
)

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
