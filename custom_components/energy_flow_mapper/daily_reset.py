"""Recognise meters that reset every day (or week, or month).

A sum of meters where one member falls back to 0 every day jumps down once a
day; Home Assistant reads that as a meter reset and counts the whole value
again. Such meters are recognised from their statistics, at any time of day
(some inverters reset when they wake up in the morning, not at midnight),
and from utility meters with a cycle. The rule is the one of `stats_probe`,
so `get`, the hints and the setup agree.
"""

from __future__ import annotations

from collections.abc import Collection, Mapping

from homeassistant.core import HomeAssistant, valid_entity_id

from .stats_probe import async_probe, periodic_utility_meter


async def async_daily_resetting(
    hass: HomeAssistant,
    stats: Collection[str],
    days: int = 3,
    power_of: Mapping[str, str] | None = None,
) -> set[str]:
    """Return the statistics that reset periodically, as far as known.

    Reads the states of the last `days` days of all statistics at once
    (5-minute, hourly where needed), with the power sensors in `power_of`
    (energy statistic -> its power) that explain falls. External statistics
    and meters without data are not periodic; a utility meter with a cycle is
    periodic without statistics. Without a recorder, or when it fails or is
    too slow, only the utility meters are known: the flags are extra
    information and must not stop the panel.
    """
    daily = {stat for stat in stats if periodic_utility_meter(hass, stat)}
    ids = {stat for stat in stats if valid_entity_id(stat) and stat not in daily}
    if not ids or (evidence := await async_probe(hass, ids, days, power_of)) is None:
        return daily
    return daily | {stat for stat, found in evidence.items() if found.periodic}
