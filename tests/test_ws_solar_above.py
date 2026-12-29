"""Tests for the meters above a solar over the WebSocket API.

The house of GitHub issue 4: the meters of the main panel and of the shop go
below 0 with the sun, the solar feeds into the shop.
"""

from __future__ import annotations

from collections.abc import Callable
from copy import deepcopy
from dataclasses import replace
from typing import Any

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util

from custom_components.energy_flow_mapper import solar_above
from custom_components.energy_flow_mapper.const import DOMAIN
from custom_components.energy_flow_mapper.device_rules import Method

from .common import MockConfigEntry, WebSocketGenerator
from .conftest import ENERGY_PREFS, _meter
from .test_solar_above import DAYS
from .test_solar_setup import (  # noqa: F401 - fixtures
    DAILY,
    Evidence,
    create,
    draft,
    evidence,
    lifetime,
    preview,
    send,
)
from .test_sum_meter import _template

SOLAR = "sensor.solar_energy"
SOLAR_POWER = "sensor.solar_power"
SOLAR_2 = "sensor.solar2_energy"
SOLAR_2_POWER = "sensor.solar2_power"
HOUSE = "sensor.house_energy"
PANEL = "sensor.panel_energy"
SHOP = "sensor.shop_energy"
LATHE = "sensor.lathe_energy"
KITCHEN = "sensor.oven_energy"
BARN = "sensor.barn_energy"


def _power(stat: str) -> str:
    return stat.replace("_energy", "_power")


def _device(stat: str, parent: str | None = None, **more: Any) -> dict[str, Any]:
    return {
        "stat_consumption": stat,
        "stat_rate": _power(stat),
        "name": stat.removeprefix("sensor.").removesuffix("_energy").title(),
        **({"included_in_stat": parent} if parent else {}),
        **more,
    }


def _solar(stat: str) -> dict[str, Any]:
    return {"type": "solar", "stat_energy_from": stat, "stat_rate": _power(stat)}


# House > Panel > Shop > Lathe, and an oven and a barn in the panel.
PREFS: dict[str, Any] = {
    **ENERGY_PREFS,
    "energy_sources": [ENERGY_PREFS["energy_sources"][0], _solar(SOLAR)],
    "device_consumption": [
        _device(HOUSE),
        _device(PANEL, HOUSE),
        _device(SHOP, PANEL),
        _device(LATHE, SHOP),
        _device(KITCHEN, PANEL),
        _device(BARN, PANEL),
    ],
}
TWO_SOLARS = {
    **PREFS,
    "energy_sources": [*PREFS["energy_sources"], _solar(SOLAR_2)],
}
# What each device uses at 1400 W of sun, with what is inside it.
USED = {LATHE: 700, SHOP: 750, KITCHEN: 400, BARN: 160, PANEL: 1330, HOUSE: 1500}

type Rows = dict[str, list[dict[str, float]]]
type SetPowers = Callable[..., None]

pytestmark = pytest.mark.usefixtures("evidence")
WITH_SOLAR = (
    "{{ states('sensor.lathe_energy') | float"
    " + states('sensor.solar_energy') | float }}"
)


@pytest.fixture
def energy_prefs(request: pytest.FixtureRequest) -> dict[str, Any]:
    """Return the house, unless a test names other settings."""
    return deepcopy(getattr(request, "param", PREFS))


@pytest.fixture
def rows(monkeypatch: pytest.MonkeyPatch) -> Rows:
    """Fake the hourly statistics the judgement reads."""
    found: Rows = {}

    async def fake(hass: HomeAssistant, ids: set[str], *_: Any) -> Rows:
        return {stat: found[stat] for stat in ids if stat in found}

    monkeypatch.setattr(solar_above, "async_statistics", fake)
    return found


@pytest.fixture
def house(hass: HomeAssistant, rows: Rows, evidence: Evidence) -> SetPowers:  # noqa: F811
    """Set every power, now and in the last two days.

    `net` are the meters that see the solar inside them only as less; the
    others count it. A meter of `net` below 0 is known to have a sign.
    """

    def set_powers(
        net: tuple[str, ...] = (HOUSE, PANEL, SHOP), *, solar2: bool = False
    ) -> None:
        suns = {SOLAR: (HOUSE, PANEL, SHOP)}
        if solar2:
            suns[SOLAR_2] = (HOUSE, PANEL, BARN)
        start = dt_util.utcnow().timestamp() - 3600 * len(DAYS)

        def at(stat: str, sun: float) -> float:
            missing = sum(stat in inside for inside in suns.values())
            return USED[stat] - (sun * missing if stat in net else 0)

        def meter(stat: str, now: float, hours: list[float]) -> None:
            _meter(
                hass,
                _power(stat),
                device_class="power",
                unit="W",
                state_class="measurement",
                state=str(now),
            )
            rows[_power(stat)] = [
                {"start": start + 3600 * i, "mean": w, "min": w, "max": w}
                for i, w in enumerate(hours)
            ]
            evidence[_power(stat)] = lifetime(went_negative=min(hours) < 0)

        for stat in USED:
            _meter(hass, stat, state_class="total", state="500", name=stat)
            meter(stat, at(stat, 1400), [at(stat, sun) for sun in DAYS])
            evidence[stat] = DAILY
        for solar in suns:
            _meter(hass, solar, name=solar)
            meter(solar, 1400, list(DAYS))

    set_powers()
    return set_powers


def by_stat(result: dict[str, Any]) -> dict[str, dict[str, Any]]:
    return {row["stat"]: row for row in result["above"]}


async def shown(
    client: WebSocketGenerator, hass: HomeAssistant, **msg: Any
) -> dict[str, Any]:
    response = await preview(client, hass, **({"stat": SHOP} | msg))
    assert response["success"], response
    result: dict[str, Any] = response["result"]
    return result


async def hints(
    client: WebSocketGenerator, hass: HomeAssistant
) -> dict[str, dict[str, Any]]:
    got = (await send(client, hass, type=f"{DOMAIN}/get"))["result"]
    return {h["stat"]: h["data"] for h in got["hints"] if h["code"] == "solar_above"}


def _unverified(real: Callable[..., Any]) -> Callable[..., Any]:
    """Return `async_plan` with no method known to fit."""

    async def fake(*args: Any) -> Any:
        plan = await real(*args)
        plan.statuses = [replace(status, verified=False) for status in plan.statuses]
        return plan

    return fake


@pytest.mark.usefixtures("loaded_entry", "house")
async def test_preview_lists_every_meter_above(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """The panel and the house miss the solar: the nearest first, both sure."""
    result = await shown(hass_ws_client, hass)
    assert [row["stat"] for row in result["above"]] == [PANEL, HOUSE]
    panel, house = result["above"]
    assert (panel["verdict"], panel["why"]) == ("needs", "fed_in")
    assert panel["preselect"] is True
    assert panel["also"] == []
    assert panel["plan"]["method"] == "power"
    assert panel["plan"]["live"] == {
        "circuit_w": -70.0,
        "solar_w": 1400.0,
        "gross_w": 1330.0,
    }
    # Shop with its solar, the oven and the barn.
    assert (panel["used_w"], panel["used_all"]) == (1310.0, True)
    assert house["preselect"] is True
    assert (house["used_w"], house["used_all"]) == (1330.0, True)


@pytest.mark.usefixtures("loaded_entry")
async def test_preview_leaves_out_meters_that_count_the_solar(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator, house: SetPowers
) -> None:
    """The house's meter counts it by the comparison, the panel's does not.

    It is listed all the same, unticked: a load that runs on the surplus and is
    no device looks the same.
    """
    house((PANEL, SHOP))
    result = by_stat(await shown(hass_ws_client, hass))
    assert list(result) == [PANEL, HOUSE]
    assert result[PANEL]["preselect"] is True
    assert (result[HOUSE]["verdict"], result[HOUSE]["why"]) == ("counts", "children")
    assert result[HOUSE]["preselect"] is False
    house((SHOP,))
    result = by_stat(await shown(hass_ws_client, hass))
    assert [row["verdict"] for row in result.values()] == ["counts", "counts"]


@pytest.mark.usefixtures("loaded_entry")
@pytest.mark.parametrize("rule", ["em", "plug"])
async def test_what_a_meter_is_says_more_than_a_comparison(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    house: SetPowers,
    monkeypatch: pytest.MonkeyPatch,
    rule: str,
) -> None:
    """An EM meter cannot count the solar, whatever its hours look like."""
    house((SHOP,))
    real = solar_above.classify_meter

    def fake(hass: HomeAssistant, stat: str, *args: Any) -> Any:
        found = real(hass, stat, *args)
        return replace(found, method=Method(rule)) if stat == PANEL else found

    monkeypatch.setattr(solar_above, "classify_meter", fake)
    row = by_stat(await shown(hass_ws_client, hass))[PANEL]
    assert (row["verdict"], row["why"]) == ("needs", "device")


@pytest.mark.usefixtures("loaded_entry")
@pytest.mark.parametrize("signed", [True, False])
async def test_a_power_without_a_known_sign_is_not_ticked(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    house: SetPowers,
    rows: Rows,
    monkeypatch: pytest.MonkeyPatch,
    signed: bool,
) -> None:
    """The panel misses the solar and never fed in lately; the year may tell."""
    house()
    for stat in (PANEL, BARN):
        for row in rows[_power(stat)]:
            row["mean"] += 3000
    evidence_free = solar_above.async_statistics

    async def fake(hass: HomeAssistant, ids: set[str], days: int, *args: Any) -> Any:
        if days == solar_above.SIGN_DAYS:
            return {_power(PANEL): [{"min": 100.0}, {"min": -900.0 if signed else 0}]}
        return await evidence_free(hass, ids, days, *args)

    monkeypatch.setattr(solar_above, "async_statistics", fake)
    monkeypatch.setattr(solar_above, "async_plan", _unverified(solar_above.async_plan))
    row = by_stat(await shown(hass_ws_client, hass))[PANEL]
    assert (row["verdict"], row["why"]) == ("needs", "children")
    assert row["signed"] is signed
    assert row["preselect"] is signed


@pytest.mark.usefixtures("loaded_entry", "house")
async def test_an_inverter_offline_at_night_is_no_sun(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator, rows: Rows
) -> None:
    """Without hours at night (unavailable) the comparison still works."""
    rows[SOLAR_POWER] = [row for row in rows[SOLAR_POWER] if row["mean"] > 0]
    hass.states.async_set(
        SOLAR_POWER, "unavailable", hass.states.get(SOLAR_POWER).attributes
    )
    result = by_stat(await shown(hass_ws_client, hass))
    assert [row["verdict"] for row in result.values()] == ["needs", "needs"]
    # What the devices use now is known as well: no sun, so nothing is added.
    assert result[PANEL]["used_all"] is True


@pytest.mark.usefixtures("loaded_entry", "house")
async def test_the_circuits_switch_counts_for_the_meters_above(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator, rows: Rows
) -> None:
    """*Turn the circuit's power around*: the panel is compared with it turned."""
    for row in rows[_power(SHOP)]:
        row["mean"] = -row["mean"]
    for stat in (PANEL, HOUSE):
        for row in rows[_power(stat)]:
            row["mean"] += 3000
    rows[_power(BARN)] = [
        {**row, "mean": row["mean"] + 3000} for row in rows[_power(BARN)]
    ]
    wrong = by_stat(await shown(hass_ws_client, hass, invert=False))[PANEL]
    assert wrong["verdict"] == "unclear"
    right = by_stat(await shown(hass_ws_client, hass, invert=True))[PANEL]
    assert (right["verdict"], right["why"]) == ("needs", "children")


@pytest.mark.usefixtures("loaded_entry", "house")
@pytest.mark.parametrize("made_of", [WITH_SOLAR, "{{ states('sensor.solar_energy') }}"])
async def test_preview_leaves_out_a_meter_made_with_the_solar(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator, rows: Rows, made_of: str
) -> None:
    """What a helper is made of is sure, without any statistics."""
    rows.clear()
    er.async_get(hass).async_remove(PANEL)
    hass.states.async_remove(PANEL)
    _template(hass, PANEL, made_of)
    assert list(by_stat(await shown(hass_ws_client, hass))) == [HOUSE]


@pytest.mark.usefixtures("loaded_entry", "house")
async def test_unclear_meters_are_listed_but_not_chosen(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator, rows: Rows
) -> None:
    """Without statistics nothing is guessed; the method can be chosen."""
    rows.clear()
    result = by_stat(await shown(hass_ws_client, hass, above={PANEL: "power"}))
    for row in result.values():
        assert (row["verdict"], row["why"]) == ("unclear", "unknown")
        assert row["preselect"] is False
        assert row["plan"]["method"] == "power"


@pytest.mark.usefixtures("loaded_entry")
async def test_an_unsure_method_is_not_chosen(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    house: SetPowers,
    evidence: Evidence,  # noqa: F811
) -> None:
    """The meter needs the solar, but the chosen method is not verified."""
    house()
    evidence[PANEL] = lifetime()
    row = by_stat(await shown(hass_ws_client, hass, above={PANEL: "net"}))[PANEL]
    assert row["verdict"] == "needs"
    assert row["plan"]["method"] == "net"
    assert row["preselect"] is False


@pytest.mark.usefixtures("loaded_entry", "house")
async def test_a_blocked_meter_says_why(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """Without a power the daily panel cannot be set up; the shop still can."""
    changes = await draft(
        hass_ws_client, hass, {"type": "set_rate", "stat": PANEL, "stat_rate": None}
    )
    result = await shown(hass_ws_client, hass, **changes)
    assert result["blocked"] is None
    row = by_stat(result)[PANEL]
    assert row["blocked"] == "daily_without_power"
    assert row["preselect"] is False


@pytest.mark.usefixtures("loaded_entry", "house")
async def test_a_refused_power_of_the_draft_blocks_only_its_meter(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    changes = await draft(
        hass_ws_client,
        hass,
        {"type": "set_rate", "stat": PANEL, "stat_rate": _power(KITCHEN)},
    )
    result = await shown(hass_ws_client, hass, **changes)
    row = by_stat(result)[PANEL]
    assert row["plan"] is None
    assert row["blocked"] == "not_offered"
    assert row["blocked_entity"] == _power(KITCHEN)
    assert row["preselect"] is False


@pytest.mark.usefixtures("house")
async def test_create_sets_up_the_chosen_meters(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """One request makes all; they share the solar's helper, the place stays."""
    before = set(hass.config_entries.async_entries())
    response = await create(
        hass_ws_client,
        hass,
        stat=SHOP,
        method="power",
        above=[
            {"stat": PANEL, "method": "power", "names": {"energy": "Panel brutto"}},
            {"stat": HOUSE, "method": "power"},
        ],
    )
    assert response["success"], response
    result = response["result"]
    assert result["entity_id"] == "sensor.shop_gross"
    assert result["above"] == [
        {
            "stat": PANEL,
            "entity_id": "sensor.panel_brutto",
            "stat_rate": "sensor.panel_gross_power",
        },
        {
            "stat": HOUSE,
            "entity_id": "sensor.house_gross",
            "stat_rate": "sensor.house_gross_power",
        },
    ]
    await hass.async_block_till_done()
    # The solar's held power once, a power and an energy per meter.
    made = set(hass.config_entries.async_entries()) - before
    assert len(made) == 1 + 3 * 2
    for power, watts in (("shop", 750), ("panel", 1330), ("house", 1500)):
        state = hass.states.get(f"sensor.{power}_gross_power")
        assert state is not None
        assert float(state.state) == watts
    places = loaded_entry.runtime_data.solar_places.places()
    assert places == {SOLAR: "sensor.shop_gross"}


@pytest.mark.usefixtures("house")
async def test_create_is_all_or_nothing(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """When the last meter fails, the helpers of the ones before go too."""
    before = {e.entry_id for e in hass.config_entries.async_entries()}
    recorded = dict(loaded_entry.runtime_data.helpers.records())
    real = solar_above.async_create

    async def fake(hass: HomeAssistant, helpers: Any, plan: Any, *args: Any) -> Any:
        if plan.stat == HOUSE:
            raise HomeAssistantError("boom")
        return await real(hass, helpers, plan, *args)

    monkeypatch.setattr(solar_above, "async_create", fake)
    response = await create(
        hass_ws_client,
        hass,
        stat=SHOP,
        method="power",
        above=[
            {"stat": PANEL, "method": "power"},
            {"stat": HOUSE, "method": "power"},
        ],
    )
    assert not response["success"]
    await hass.async_block_till_done()
    assert {e.entry_id for e in hass.config_entries.async_entries()} == before
    assert loaded_entry.runtime_data.helpers.records() == recorded
    assert loaded_entry.runtime_data.solar_places.places() == {}


@pytest.mark.usefixtures("house")
@pytest.mark.parametrize(
    "above",
    [
        [KITCHEN],
        [LATHE],
        [SHOP],
        ["sensor.unknown"],
        [PANEL, PANEL],
    ],
)
async def test_create_takes_only_meters_above(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    above: list[str],
) -> None:
    before = len(hass.config_entries.async_entries())
    response = await create(
        hass_ws_client,
        hass,
        stat=SHOP,
        method="power",
        offset=0,
        above=[{"stat": stat, "method": "power", "offset": 0} for stat in above],
    )
    assert response["error"]["translation_key"] == "not_offered"
    assert len(hass.config_entries.async_entries()) == before
    assert loaded_entry.runtime_data.solar_places.places() == {}


@pytest.mark.usefixtures("house")
async def test_create_refuses_a_meter_that_counts_the_solar(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """Never counted twice, whatever the panel sends; the shop goes as well."""
    er.async_get(hass).async_remove(PANEL)
    hass.states.async_remove(PANEL)
    _template(hass, PANEL, WITH_SOLAR)
    before = len(hass.config_entries.async_entries())
    response = await create(
        hass_ws_client,
        hass,
        stat=SHOP,
        method="power",
        offset=0,
        above=[{"stat": PANEL, "method": "power", "offset": 0}],
    )
    assert response["error"]["translation_key"] == "solar_already_in_meter"
    await hass.async_block_till_done()
    assert len(hass.config_entries.async_entries()) == before
    assert loaded_entry.runtime_data.solar_places.places() == {}


@pytest.mark.usefixtures("house")
async def test_hint_at_the_meters_above_a_placed_solar(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """Issue 4: the shop is set up, the meters above it get the hint."""
    assert await hints(hass_ws_client, hass) == {}
    places = loaded_entry.runtime_data.solar_places
    await places.async_set(SOLAR, SHOP)
    data = {
        "solar": SOLAR,
        "also": [],
        "placed_at": SHOP,
        "verdict": "needs",
        "why": "fed_in",
    }
    # The shop too: here it is only placed, its meter is still the net one.
    assert await hints(hass_ws_client, hass) == {SHOP: data, PANEL: data, HOUSE: data}
    # At the house connection it is in no circuit.
    await places.async_set(SOLAR, "home")
    assert await hints(hass_ws_client, hass) == {}
    # No longer a device.
    await places.async_set(SOLAR, "sensor.gone")
    assert await hints(hass_ws_client, hass) == {}


async def test_hint_at_a_circuit_that_does_not_count_its_solar(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    house: SetPowers,
    rows: Rows,
) -> None:
    """*My meter already counts the solar* was wrong: measured, not guessed."""
    house((SHOP,))
    await loaded_entry.runtime_data.solar_places.async_set(SOLAR, SHOP)
    assert await hints(hass_ws_client, hass) == {
        SHOP: {
            "solar": SOLAR,
            "also": [],
            "placed_at": SHOP,
            "verdict": "needs",
            "why": "fed_in",
        }
    }
    # It does count it, or nothing is known: the user said so.
    house(())
    assert await hints(hass_ws_client, hass) == {}
    rows.clear()
    assert SHOP not in await hints(hass_ws_client, hass)


async def test_no_hint_while_the_sun_is_missing(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    house: SetPowers,
    rows: Rows,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Dark days or a busy recorder: wait, instead of a hint that comes and goes."""
    house((SHOP,))
    await loaded_entry.runtime_data.solar_places.async_set(SOLAR, SHOP)
    for row in rows[SOLAR_POWER]:
        row["mean"] = 0
    assert await hints(hass_ws_client, hass) == {}
    row = by_stat(await shown(hass_ws_client, hass))[PANEL]
    assert (row["verdict"], row["why"]) == ("unclear", "dark")

    async def busy(*_: Any) -> None:
        return None

    monkeypatch.setattr(solar_above, "async_statistics", busy)
    assert await hints(hass_ws_client, hass) == {}


async def test_a_sum_with_our_gross_meter_counts_the_solar(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    house: SetPowers,
    rows: Rows,
) -> None:
    """Through our gross meter at any depth, as the setup itself looks."""
    house()
    first = await create(hass_ws_client, hass, stat=SHOP, method="power")
    assert first["success"], first
    await hass.async_block_till_done()
    rows.clear()
    er.async_get(hass).async_remove(PANEL)
    hass.states.async_remove(PANEL)
    _template(hass, PANEL, "{{ states('sensor.shop_gross') | float(0) + 1 }}")
    await loaded_entry.runtime_data.solar_places.async_set(SOLAR, SHOP)
    assert PANEL not in await hints(hass_ws_client, hass)
    assert PANEL not in by_stat(await shown(hass_ws_client, hass))


@pytest.mark.parametrize("energy_prefs", [TWO_SOLARS], indirect=True)
async def test_a_solar_placed_at_the_meter_is_not_missed_with_the_other(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    house: SetPowers,
) -> None:
    """The user said the panel counts the second solar: the hint is of the first."""
    house()
    places = loaded_entry.runtime_data.solar_places
    await places.async_set(SOLAR, SHOP)
    await places.async_set(SOLAR_2, PANEL)
    data = (await hints(hass_ws_client, hass))[PANEL]
    assert (data["solar"], data["also"]) == (SOLAR, [])


async def test_hint_is_gone_where_the_solar_is_counted(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    house: SetPowers,
) -> None:
    house((SHOP, PANEL))
    await loaded_entry.runtime_data.solar_places.async_set(SOLAR, SHOP)
    assert list(await hints(hass_ws_client, hass)) == [PANEL, SHOP]


async def test_setup_of_the_panel_from_its_hint(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    house: SetPowers,
) -> None:
    """Opened at the panel: it lists the house; the solar stays at the shop."""
    house()
    places = loaded_entry.runtime_data.solar_places
    await places.async_set(SOLAR, SHOP)
    assert list(by_stat(await shown(hass_ws_client, hass, stat=PANEL))) == [HOUSE]
    response = await create(
        hass_ws_client,
        hass,
        stat=PANEL,
        method="power",
        above=[{"stat": HOUSE, "method": "power"}],
    )
    assert response["success"], response
    assert places.places() == {SOLAR: SHOP}


@pytest.mark.parametrize("energy_prefs", [TWO_SOLARS], indirect=True)
async def test_two_solars_one_after_the_other(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    house: SetPowers,
) -> None:
    """The second solar is added to the gross panel of the first, unsaved.

    The panel then counts both, and nothing twice.
    """
    house(solar2=True, net=(HOUSE, PANEL, SHOP, BARN))
    await loaded_entry.runtime_data.solar_places.async_set(SOLAR_2, BARN)
    row = by_stat(await shown(hass_ws_client, hass))[PANEL]
    assert row["also"] == [SOLAR_2]
    first = await create(
        hass_ws_client,
        hass,
        stat=SHOP,
        method="power",
        above=[{"stat": PANEL, "method": "power"}],
    )
    assert first["success"], first
    await hass.async_block_till_done()
    gross = first["result"]["above"][0]
    # As the panel puts them in the draft, not saved yet.
    changes = await draft(
        hass_ws_client,
        hass,
        {
            "type": "add",
            "stat": gross["entity_id"],
            "parent": HOUSE,
            "stat_rate": gross["stat_rate"],
            "name": "Panel",
        },
        {"type": "move", "stat": BARN, "parent": gross["entity_id"]},
        {"type": "move", "stat": KITCHEN, "parent": gross["entity_id"]},
        {"type": "remove", "stat": PANEL},
    )
    second = {"stat": BARN, "solar": SOLAR_2, **changes}
    row = by_stat(await shown(hass_ws_client, hass, **second))[gross["entity_id"]]
    assert (row["verdict"], row["why"]) == ("needs", "gross")
    assert row["also"] == []
    assert row["preselect"] is True
    response = await create(
        hass_ws_client,
        hass,
        **second,
        method="power",
        above=[{"stat": gross["entity_id"], "method": "power"}],
    )
    assert response["success"], response
    await hass.async_block_till_done()
    both = hass.states.get(response["result"]["above"][0]["stat_rate"])
    assert both is not None
    # 1330 W used, two solars of 1400 W: -1470 + 1400 + 1400.
    assert float(both.state) == 1330.0
    got = (await send(hass_ws_client, hass, type=f"{DOMAIN}/get"))["result"]
    assert got["solar_counted"][response["result"]["above"][0]["entity_id"]] == [
        SOLAR_2,
        SOLAR,
    ]


@pytest.mark.parametrize("energy_prefs", [TWO_SOLARS], indirect=True)
async def test_another_solar_placed_at_a_replaced_meter_moves_along(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    house: SetPowers,
) -> None:
    """The house still misses both once the panel became a gross meter."""
    house(solar2=True, net=(HOUSE, PANEL, SHOP, BARN))
    places = loaded_entry.runtime_data.solar_places
    await places.async_set(SOLAR_2, PANEL)
    made = await create(
        hass_ws_client,
        hass,
        stat=SHOP,
        method="power",
        above=[{"stat": PANEL, "method": "power"}],
    )
    assert made["success"], made
    await hass.async_block_till_done()
    shop, panel = made["result"], made["result"]["above"][0]
    # Only the draft uses the gross meter so far.
    assert places.places()[SOLAR_2] == PANEL
    changes = await draft(
        hass_ws_client,
        hass,
        {
            "type": "add",
            "stat": panel["entity_id"],
            "parent": HOUSE,
            "stat_rate": panel["stat_rate"],
        },
        {
            "type": "add",
            "stat": shop["entity_id"],
            "parent": panel["entity_id"],
            "stat_rate": shop["stat_rate"],
        },
        *(
            {"type": "move", "stat": stat, "parent": panel["entity_id"]}
            for stat in (BARN, KITCHEN)
        ),
        {"type": "move", "stat": LATHE, "parent": shop["entity_id"]},
        {"type": "remove", "stat": SHOP},
        {"type": "remove", "stat": PANEL},
    )
    row = by_stat(await shown(hass_ws_client, hass, stat=shop["entity_id"], **changes))[
        HOUSE
    ]
    assert row["also"] == [SOLAR_2]
    saved = await send(hass_ws_client, hass, type=f"{DOMAIN}/save", **changes)
    assert saved["success"], saved
    assert places.places() == {
        SOLAR: shop["entity_id"],
        SOLAR_2: panel["entity_id"],
    }
    hint = (await hints(hass_ws_client, hass))[HOUSE]
    assert {hint["solar"], *hint["also"]} == {SOLAR, SOLAR_2}


@pytest.mark.usefixtures("loaded_entry")
async def test_a_gross_meter_of_ours_keeps_its_tick_with_more_evidence(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    house: SetPowers,
    rows: Rows,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The comparison says it as well now; what the meter is still counts."""
    house()
    for stat in (PANEL, BARN):
        for row in rows[_power(stat)]:
            row["mean"] += 3000
    monkeypatch.setattr(solar_above, "async_plan", _unverified(solar_above.async_plan))
    monkeypatch.setattr(
        solar_above, "is_gross_helper", lambda _h, _s, stat: stat == PANEL
    )
    row = by_stat(await shown(hass_ws_client, hass))[PANEL]
    assert (row["verdict"], row["why"]) == ("needs", "children")
    assert row["gross"] is True
    assert row["preselect"] is True


@pytest.mark.usefixtures("house")
async def test_a_rest_device_is_no_meter_above_and_no_device_below(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Untracked consumption fits every parent: it must not count as a device."""
    helpers = loaded_entry.runtime_data.helpers
    monkeypatch.setattr(helpers, "rest_entities", lambda: {KITCHEN, PANEL})
    result = await shown(hass_ws_client, hass)
    assert list(by_stat(result)) == [HOUSE]
    # The house's only device is a rest: nothing to compare with.
    assert result["above"][0]["used_w"] is None


@pytest.mark.usefixtures("loaded_entry", "house")
async def test_the_solars_place_in_the_preview_moves_with_the_block(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    loaded_entry: MockConfigEntry,
) -> None:
    """`place`: the solar no longer feeds into the inner shop."""
    await loaded_entry.runtime_data.solar_places.async_set(SOLAR, SHOP)
    kept = by_stat(await shown(hass_ws_client, hass, stat=PANEL))[HOUSE]
    moved = by_stat(await shown(hass_ws_client, hass, stat=PANEL, place=True))[HOUSE]
    # Either way the panel is the circuit being set up.
    assert kept["used_w"] == moved["used_w"] == 1330.0
