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

import asyncio

from homeassistant.core import HomeAssistant, valid_entity_id
from homeassistant.exceptions import ServiceValidationError

from .candidates import async_external_statistics
from .const import DOMAIN
from .created_helpers import CreatedHelpers
from .daily_reset import async_daily_resetting
from .hierarchy import (
    KEY_DEVICES,
    STAT,
    Prefs,
    RestInputs,
    Term,
    counting_rests,
    rest_inputs,
    rest_parent,
)
from .solar_setup import (
    ENERGY_DECIMALS,
    POWER_DECIMALS,
    _template,
    _Term,
    _value,
)
from .template_meter import async_create_template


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


def _refused(key: str) -> ServiceValidationError:
    return ServiceValidationError(translation_domain=DOMAIN, translation_key=key)


async def async_rest_inputs(
    hass: HomeAssistant, helpers: CreatedHelpers, prefs: Prefs, parent: str
) -> RestInputs:
    """Return the formula terms of the rest device of `parent`, as saved.

    External statistics among the inputs and children that reset every day
    are looked up first, so the answer is the one a formula can rely on.
    """
    rests = helpers.rests()
    first = rest_inputs(prefs, parent, rests)
    if first.energy is None:
        return first
    # The terms end up in a template: anything that is no entity ID is not
    # countable (like an external statistic), a power sensor of that kind is
    # no power sensor.
    if not all(valid_entity_id(stat) for stat, _ in first.energy):
        return RestInputs(None, None, "external", "external")
    external = await async_external_statistics(hass, [stat for stat, _ in first.energy])
    daily = await async_daily_resetting(
        hass, [stat for stat, sign in first.energy if sign < 0]
    )
    final = rest_inputs(prefs, parent, rests, external=set(external), daily=daily)
    if final.power is not None and not all(valid_entity_id(r) for r, _ in final.power):
        return RestInputs(final.energy, None, None, "no_power")
    return final


async def async_create_rest(  # noqa: PLR0913, PLR0917
    hass: HomeAssistant,
    helpers: CreatedHelpers,
    prefs: Prefs,
    parent: str,
    name: str,
    power_name: str,
) -> dict[str, str | None]:
    """Create the helpers of the rest device of `parent` (a statistic or `HOME`).

    Return `{"entity_id", "stat_rate"}`; `stat_rate` is None when a power
    sensor of the parent or a child is missing. The energy starts at 0: the
    offset is the negative of what the terms read now. Everything that can be
    refused is checked before a helper is made. If anything fails, a
    cancelled request too, the helpers made so far are removed again
    (shielded from a further cancel) and the error is raised.
    """
    if not name.strip() or not power_name.strip():
        raise _refused("rest_name_empty")
    if parent in counting_rests(prefs, helpers.rests()):
        raise _refused("rest_exists")
    inputs = await async_rest_inputs(hass, helpers, prefs, parent)
    if inputs.energy is None:
        raise _refused(f"rest_{inputs.energy_reason}")
    value = rest_value(hass, inputs.energy, energy=True)
    if value is None:
        raise _refused("rest_inputs_unavailable")
    offset = -value
    made: list[str] = []
    try:
        entry_id, entity_id = await async_create_template(
            hass, name, rest_energy_template(inputs.energy, offset), "energy"
        )
        made.append(entry_id)
        # The device is the parent's rest by its energy entity; the record
        # carries what the formula was built from.
        await helpers.async_add(
            entry_id,
            {
                "kind": "rest_energy",
                "stat": entity_id,
                "entity_id": entity_id,
                "offset": offset,
                "inputs": [list(term) for term in inputs.energy],
                "pending": False,
            },
        )
        stat_rate = None
        if inputs.power is not None:
            power_entry_id, stat_rate = await async_create_template(
                hass, power_name, rest_power_template(inputs.power), "power"
            )
            made.append(power_entry_id)
            await helpers.async_add(
                power_entry_id,
                {
                    "kind": "rest_power",
                    "stat": entity_id,
                    "entity_id": stat_rate,
                    "inputs": [list(term) for term in inputs.power],
                    "pending": False,
                },
            )
    except Exception, asyncio.CancelledError:
        await asyncio.shield(helpers.async_undo(hass, made))
        raise
    return {"entity_id": entity_id, "stat_rate": stat_rate}


async def async_add_rest_power(
    hass: HomeAssistant,
    helpers: CreatedHelpers,
    prefs: Prefs,
    stat: str,
    name: str,
) -> str:
    """Create the power helper of the recorded rest device `stat`; return its ID.

    For a rest whose parent or children have power sensors only now. The
    panel then sets `stat_rate` of the device in its draft.
    """
    if not name.strip():
        raise _refused("rest_name_empty")
    made = helpers.rest_helpers(stat)
    if "rest_energy" not in made:
        raise _refused("rest_unknown")
    if "rest_power" in made:
        raise _refused("rest_power_exists")
    device = next((d for d in prefs.get(KEY_DEVICES) or [] if d[STAT] == stat), None)
    if device is None:
        raise _refused("rest_unknown")
    inputs = await async_rest_inputs(hass, helpers, prefs, rest_parent(device))
    if inputs.power is None:
        raise _refused(f"rest_{inputs.power_reason}")
    entry_id, entity_id = await async_create_template(
        hass, name, rest_power_template(inputs.power), "power"
    )
    try:
        await helpers.async_add(
            entry_id,
            {
                "kind": "rest_power",
                "stat": stat,
                "entity_id": entity_id,
                "inputs": [list(term) for term in inputs.power],
                "pending": False,
            },
        )
    except Exception, asyncio.CancelledError:
        await asyncio.shield(helpers.async_undo(hass, [entry_id]))
        raise
    return entity_id
