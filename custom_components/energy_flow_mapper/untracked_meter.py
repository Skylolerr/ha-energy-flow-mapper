"""Rest devices: a device's untracked consumption as a child device.

A rest device stands for what a meter counts beyond its children: the meter
minus the energy of the devices below it. Home Assistant's energy settings
have no such value, so it is a template helper, built from the terms of
`hierarchy.rest_inputs`. The templates read every input in kWh or W with the
solar setup's builder, so they convert units at render time with Home
Assistant's own factors and are `none` (unknown) while an input has no number
or an unknown unit.
"""

from __future__ import annotations

from homeassistant.core import HomeAssistant

from .hierarchy import Term
from .solar_setup import (
    ENERGY_DECIMALS,
    POWER_DECIMALS,
    _template,
    _Term,
    _value,
)


def _terms(terms: list[Term]) -> list[_Term]:
    """Return the template inputs of `terms`, named i0, i1, ..."""
    return [_Term(f"i{n}", entity, sign) for n, (entity, sign) in enumerate(terms)]


def rest_energy_template(terms: list[Term], offset: float) -> str:
    """Return the template of a rest device's energy (kWh, 3 decimals).

    The signed sum of `terms` plus `offset` (kWh), which lifts the starting
    value; `none` while an input has no number or an unknown unit.
    """
    return _template(_terms(terms), energy=True, offset=offset)


def rest_power_template(terms: list[Term]) -> str:
    """Return the template of a rest device's power (W, 1 decimal)."""
    return _template(_terms(terms), energy=False)


def rest_value(hass: HomeAssistant, terms: list[Term], *, energy: bool) -> float | None:
    """Return the value of the terms now (kWh or W), as the template reads it.

    None when an input has no number or a unit the template does not know.
    """
    total = 0.0
    for entity, sign in terms:
        value = _value(hass, entity, "energy" if energy else "power")
        if value is None:
            return None
        total += sign * value
    return round(total, ENERGY_DECIMALS if energy else POWER_DECIMALS)
