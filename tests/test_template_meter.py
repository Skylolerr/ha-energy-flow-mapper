"""Tests for gross meters created as Home Assistant template helpers."""

from __future__ import annotations

from typing import Any

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import (
    FlowResultType,
    InvalidData,
    UnknownFlow,
    UnknownHandler,
)
from homeassistant.exceptions import HomeAssistantError

from custom_components.energy_flow_mapper import _flow
from custom_components.energy_flow_mapper._flow import helper_options
from custom_components.energy_flow_mapper.const import DOMAIN
from custom_components.energy_flow_mapper.template_meter import (
    async_create_template,
    async_update_template,
    is_switched_off,
    own_availability,
)

from .common import MockConfigEntry, with_availability
from .conftest import _meter

GROSS = (
    "{% set bezug = states('sensor.a') %}"
    "{% set zurueck = states('sensor.b') %}"
    "{% set solar = states('sensor.c') %}"
    "{% if bezug | is_number and zurueck | is_number and solar | is_number %}"
    "{{ (bezug | float - zurueck | float + solar | float) | round(3) }}"
    "{% else %}{{ none }}{% endif %}"
)


def _no_template_left(hass: HomeAssistant) -> None:
    assert hass.config_entries.async_entries("template") == []
    assert hass.config_entries.flow.async_progress_by_handler("template") == []


async def test_create_template_energy(hass: HomeAssistant) -> None:
    """An energy template is a kWh meter the energy dashboard accepts."""
    entry_id, entity_id = await async_create_template(
        hass, "F11 gross", "{{ 1.5 }}", "energy"
    )
    await hass.async_block_till_done()
    entry = hass.config_entries.async_get_entry(entry_id)
    assert entry is not None
    assert entry.domain == "template"
    assert entry.title == "F11 gross"
    assert entry.options["template_type"] == "sensor"
    assert entry.options["state"] == "{{ 1.5 }}"
    state = hass.states.get(entity_id)
    assert state is not None
    assert state.state == "1.5"
    assert state.attributes["unit_of_measurement"] == "kWh"
    assert state.attributes["device_class"] == "energy"
    # `total`: every change is booked 1:1, so a lag dip cancels (no reset).
    assert state.attributes["state_class"] == "total"
    assert entry.options["state_class"] == "total"


async def test_create_template_state_class_parameter(hass: HomeAssistant) -> None:
    """The state class of an energy template can be given."""
    entry_id, _ = await async_create_template(
        hass, "Meter", "{{ 1 }}", "energy", state_class="total_increasing"
    )
    entry = hass.config_entries.async_get_entry(entry_id)
    assert entry is not None
    assert entry.options["state_class"] == "total_increasing"


async def test_create_template_power(hass: HomeAssistant) -> None:
    """A power template measures watts."""
    entry_id, entity_id = await async_create_template(
        hass, "F11 gross power", "{{ 230 }}", "power"
    )
    await hass.async_block_till_done()
    entry = hass.config_entries.async_get_entry(entry_id)
    assert entry is not None
    assert entry.title == "F11 gross power"
    state = hass.states.get(entity_id)
    assert state is not None
    assert state.state == "230"
    assert state.attributes["unit_of_measurement"] == "W"
    assert state.attributes["device_class"] == "power"
    assert state.attributes["state_class"] == "measurement"


async def test_gross_template_follows_its_sensors(hass: HomeAssistant) -> None:
    """The gross formula adds solar to the net value and is unknown without input."""
    _meter(hass, "sensor.a", state="10.5")
    _meter(hass, "sensor.b", state="2.25")
    _meter(hass, "sensor.c", state="4.0")
    _, entity_id = await async_create_template(hass, "Gross", GROSS, "energy")
    await hass.async_block_till_done()
    state = hass.states.get(entity_id)
    assert state is not None
    assert float(state.state) == pytest.approx(12.25)

    hass.states.async_set("sensor.c", "unavailable")
    await hass.async_block_till_done()
    state = hass.states.get(entity_id)
    assert state is not None
    assert state.state == "unknown"


async def test_create_template_failure_leaves_nothing(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A flow that refuses to create the entry ends in `template_failed`."""

    async def no_entry(flow_id: str, user_input: Any = None) -> dict[str, Any]:
        return {"type": FlowResultType.FORM, "flow_id": flow_id}

    monkeypatch.setattr(hass.config_entries.flow, "async_configure", no_entry)
    with pytest.raises(HomeAssistantError) as err:
        await async_create_template(hass, "x", "{{ 1 }}", "energy")
    assert err.value.translation_domain == DOMAIN
    assert err.value.translation_key == "template_failed"
    _no_template_left(hass)


@pytest.mark.parametrize("step", [1, 2])
@pytest.mark.parametrize("error", [InvalidData, UnknownFlow])
async def test_flow_errors_are_mapped(
    hass: HomeAssistant,
    monkeypatch: pytest.MonkeyPatch,
    step: int,
    error: type[Exception],
) -> None:
    """Refused input and lost flows end in `template_failed`, leaving no flow."""
    flow = hass.config_entries.flow
    original = flow.async_configure
    calls = 0

    async def failing(flow_id: str, user_input: Any = None) -> Any:
        nonlocal calls
        calls += 1
        if calls < step:
            return await original(flow_id, user_input)
        raise (
            error("refused") if error is UnknownFlow else error("refused", [], None, {})
        )

    monkeypatch.setattr(flow, "async_configure", failing)
    with pytest.raises(HomeAssistantError) as err:
        await async_create_template(hass, "x", "{{ 1 }}", "power")
    assert err.value.translation_key == "template_failed"
    _no_template_left(hass)


async def test_invalid_template_is_refused(hass: HomeAssistant) -> None:
    """A template HA cannot parse is refused by the flow and leaves nothing."""
    with pytest.raises(HomeAssistantError) as err:
        await async_create_template(hass, "x", "{{ 1 +", "energy")
    assert err.value.translation_key == "template_failed"
    _no_template_left(hass)


async def test_missing_entity_removes_the_helper(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A helper without entity is removed again."""
    monkeypatch.setattr(
        _flow.er,
        "async_entries_for_config_entry",
        lambda registry, entry_id: [],
    )
    with pytest.raises(HomeAssistantError) as err:
        await async_create_template(hass, "x", "{{ 1 }}", "energy")
    assert err.value.translation_key == "template_failed"
    _no_template_left(hass)


async def test_update_template_changes_state(hass: HomeAssistant) -> None:
    """A rewritten formula renders at once; ID, unit and classes stay."""
    entry_id, entity_id = await async_create_template(
        hass, "Rest", "{{ 1.5 }}", "energy"
    )
    await hass.async_block_till_done()
    before = hass.states.get(entity_id)
    assert before is not None
    assert before.state == "1.5"

    await async_update_template(hass, entry_id, "{{ 2.5 }}")
    await hass.async_block_till_done()

    entry = hass.config_entries.async_get_entry(entry_id)
    assert entry is not None
    assert entry.title == "Rest"
    assert entry.options["state"] == "{{ 2.5 }}"
    assert entry.options["state_class"] == "total"
    state = hass.states.get(entity_id)
    assert state is not None
    assert state.state == "2.5"
    assert state.attributes["unit_of_measurement"] == "kWh"
    assert state.attributes["device_class"] == "energy"
    assert state.attributes["state_class"] == "total"
    assert hass.config_entries.options.async_progress() == []


async def test_update_template_keeps_power_options(hass: HomeAssistant) -> None:
    """The options of a power helper survive a rewrite."""
    entry_id, entity_id = await async_create_template(hass, "P", "{{ 5 }}", "power")
    await hass.async_block_till_done()
    await async_update_template(hass, entry_id, "{{ 7 }}")
    await hass.async_block_till_done()
    state = hass.states.get(entity_id)
    assert state is not None
    assert state.state == "7"
    assert state.attributes["unit_of_measurement"] == "W"
    assert state.attributes["device_class"] == "power"
    assert state.attributes["state_class"] == "measurement"


async def test_update_template_unknown_entry_raises(hass: HomeAssistant) -> None:
    """An entry that does not exist ends in `template_failed`."""
    with pytest.raises(HomeAssistantError) as err:
        await async_update_template(hass, "nope", "{{ 2 }}")
    assert err.value.translation_domain == DOMAIN
    assert err.value.translation_key == "template_failed"


async def test_update_template_invalid_template_raises(hass: HomeAssistant) -> None:
    """A formula HA cannot parse is refused and the helper stays as it was."""
    entry_id, _ = await async_create_template(hass, "Rest", "{{ 1 }}", "energy")
    await hass.async_block_till_done()
    with pytest.raises(HomeAssistantError) as err:
        await async_update_template(hass, entry_id, "{{ 2 +")
    assert err.value.translation_key == "template_failed"
    entry = hass.config_entries.async_get_entry(entry_id)
    assert entry is not None
    assert entry.options["state"] == "{{ 1 }}"
    assert hass.config_entries.options.async_progress() == []


async def test_update_template_unknown_handler_raises(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A helper whose options flow cannot start ends in `template_failed`."""
    entry_id, _ = await async_create_template(hass, "Rest", "{{ 1 }}", "energy")

    async def unknown(handler: str, **kwargs: Any) -> Any:
        raise UnknownHandler

    monkeypatch.setattr(hass.config_entries.options, "async_init", unknown)
    with pytest.raises(HomeAssistantError) as err:
        await async_update_template(hass, entry_id, "{{ 2 }}")
    assert err.value.translation_key == "template_failed"


async def test_update_template_not_a_form_raises(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    """An options flow that does not show a form ends in `template_failed`."""
    entry_id, _ = await async_create_template(hass, "Rest", "{{ 1 }}", "energy")

    async def abort(handler: str, **kwargs: Any) -> Any:
        return {"type": FlowResultType.ABORT, "flow_id": "x"}

    monkeypatch.setattr(hass.config_entries.options, "async_init", abort)
    with pytest.raises(HomeAssistantError) as err:
        await async_update_template(hass, entry_id, "{{ 2 }}")
    assert err.value.translation_key == "template_failed"


async def test_update_template_not_created_raises(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A last step that does not finish the flow ends in `template_failed`."""
    entry_id, _ = await async_create_template(hass, "Rest", "{{ 1 }}", "energy")

    async def again(flow_id: str, user_input: Any = None) -> dict[str, Any]:
        return {"type": FlowResultType.FORM, "flow_id": flow_id}

    monkeypatch.setattr(hass.config_entries.options, "async_configure", again)
    with pytest.raises(HomeAssistantError) as err:
        await async_update_template(hass, entry_id, "{{ 2 }}")
    assert err.value.translation_key == "template_failed"
    assert hass.config_entries.options.async_progress() == []


async def test_template_switched_off_is_unavailable(hass: HomeAssistant) -> None:
    """Switched off, a helper is unavailable even with its last state restored.

    Before 2027.1 a template helper keeps its old state across a reload while
    its formula renders `none`; the availability makes it unavailable instead.
    """
    entry_id, entity_id = await async_create_template(
        hass, "Rest", "{{ 1.5 }}", "energy"
    )
    await hass.async_block_till_done()
    await async_update_template(hass, entry_id, "{{ none }}")
    await hass.async_block_till_done()
    state = hass.states.get(entity_id)
    assert state is not None
    assert state.state in {"1.5", "unknown"}  # restored before 2027.1

    await async_update_template(hass, entry_id, "{{ none }}", available=False)
    await hass.async_block_till_done()
    state = hass.states.get(entity_id)
    assert state is not None
    assert state.state == "unavailable"

    await async_update_template(hass, entry_id, "{{ 2.5 }}")
    await hass.async_block_till_done()
    state = hass.states.get(entity_id)
    assert state is not None
    assert state.state == "2.5"
    entry = hass.config_entries.async_get_entry(entry_id)
    assert entry is not None
    assert "availability" not in helper_options(entry)


async def test_template_created_unavailable(hass: HomeAssistant) -> None:
    """A helper can start switched off; switching on keeps other options."""
    entry_id, entity_id = await async_create_template(
        hass, "Rest", "{{ 1 }}", "power", available=False
    )
    await hass.async_block_till_done()
    state = hass.states.get(entity_id)
    assert state is not None
    assert state.state == "unavailable"
    assert state.attributes["unit_of_measurement"] == "W"

    # An availability of the user's own is left alone.
    entry = hass.config_entries.async_get_entry(entry_id)
    assert entry is not None
    own = "{{ is_state('sensor.x', 'on') }}"
    hass.config_entries.async_update_entry(entry, options=with_availability(entry, own))
    await async_update_template(hass, entry_id, "{{ 3 }}")
    await hass.async_block_till_done()
    assert own_availability(hass, entry_id) == own


async def test_template_switched_on_gets_the_users_availability_back(
    hass: HomeAssistant,
) -> None:
    """Switched off and on, the availability the caller kept comes back."""
    entry_id, entity_id = await async_create_template(hass, "Rest", "{{ 1 }}", "energy")
    entry = hass.config_entries.async_get_entry(entry_id)
    assert entry is not None
    own = "{{ true }}"
    hass.config_entries.async_update_entry(entry, options=with_availability(entry, own))
    await hass.async_block_till_done()
    assert own_availability(hass, entry_id) == own
    assert not is_switched_off(hass, entry_id)
    await async_update_template(hass, entry_id, "{{ none }}", available=False)
    assert is_switched_off(hass, entry_id)
    assert own_availability(hass, entry_id) is None
    await async_update_template(hass, entry_id, "{{ 3 }}", availability=own)
    await hass.async_block_till_done()
    assert own_availability(hass, entry_id) == own
    state = hass.states.get(entity_id)
    assert state is not None
    assert state.state == "3"


@pytest.mark.parametrize(
    "options",
    [
        {"name": "Rest", "additional_options": {"availability": "{{ true }}"}},
        {"name": "Rest", "availability": "{{ true }}"},
    ],
)
def test_helper_options_without_sections(options: dict[str, Any]) -> None:
    """Options in a section (before 2027.1) and flat ones read the same."""
    entry = MockConfigEntry(domain="template", options=options)
    assert helper_options(entry) == {"name": "Rest", "availability": "{{ true }}"}


async def test_update_keeps_options_of_the_section(hass: HomeAssistant) -> None:
    """A new formula keeps the user's availability and the other options."""
    entry_id, _ = await async_create_template(hass, "Rest", "{{ 1 }}", "energy")
    entry = hass.config_entries.async_get_entry(entry_id)
    assert entry is not None
    hass.config_entries.async_update_entry(
        entry, options=with_availability(entry, "{{ true }}")
    )
    before = helper_options(entry)
    await async_update_template(hass, entry_id, "{{ 2 }}")
    assert helper_options(entry) == {**before, "state": "{{ 2 }}"}


async def test_state_is_new_right_after_a_change(hass: HomeAssistant) -> None:
    """Whoever reads the helper right after a change gets the new state."""
    entry_id, entity_id = await async_create_template(hass, "Rest", "{{ 1 }}", "energy")
    state = hass.states.get(entity_id)
    assert state is not None
    assert state.state == "1"
    await async_update_template(hass, entry_id, "{{ 2 }}")
    state = hass.states.get(entity_id)
    assert state is not None
    assert state.state == "2"
