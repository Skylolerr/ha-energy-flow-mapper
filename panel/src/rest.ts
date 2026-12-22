// The panel's part of rest devices (a device's or Home's untracked consumption
// as a device of its own): which devices are rest devices, and whether a rest
// device can be made for a parent of the draft. Pure functions; the dialog,
// its requests and the draft steps stay in the panel.

import { countingRests, restInputs, type RestInputs } from "./draft";
import type { StringKey } from "./localize";
import type { Device, Prefs, RestStatus, StatInfo } from "./types";

/** Why no rest device can be made: a reason of `restInputs`, or one exists already. */
export type RestReason = "no_parent" | "no_children" | "no_home" | "external" | "daily" | "exists";

/** The panel text of each reason. */
export const REST_REASON_KEYS: Record<RestReason, StringKey> = {
  no_parent: "rest_reason_no_parent",
  no_children: "rest_reason_no_children",
  no_home: "rest_reason_no_home",
  external: "rest_reason_external",
  daily: "rest_reason_daily",
  exists: "rest_reason_exists",
};

/** The electricity settings of the draft, as the rest rules read them. */
export type RestPrefs = Pick<Prefs, "energy_sources" | "device_consumption">;

/**
 * The rest devices the panel knows, in the backend's order: the recorded ones
 * in the saved settings, then the recorded ones the saved settings lack but
 * the draft's `devices` hold (created in this draft, not saved yet).
 */
export function restStats(status: RestStatus | undefined, devices: readonly Device[]): string[] {
  if (status === undefined) {
    return [];
  }
  const saved = Object.keys(status).filter((key) => key !== "removed_outside");
  const removed = Array.isArray(status.removed_outside) ? status.removed_outside : [];
  const inDraft = new Set(devices.map((d) => d.stat_consumption));
  return [...saved, ...removed.filter((stat) => inDraft.has(stat) && !saved.includes(stat))];
}

// An entity ID as Home Assistant's `valid_entity_id` accepts it.
const ENTITY_ID = /^(?!.+__)(?!_)[\da-z_]+(?<!_)\.(?!_)[\da-z_]+(?<!_)$/;

/** Whether a statistic is an entity a template helper can read. */
function readable(stat: string, info: (stat: string) => StatInfo | undefined): boolean {
  return ENTITY_ID.test(stat) && info(stat)?.stat_type !== "external";
}

/** The children a rest of `parent` subtracts (the energy terms with a minus), or none. */
export function restChildren(prefs: RestPrefs, parent: string, rests: readonly string[]): string[] {
  return (restInputs(prefs, parent, rests).energy ?? []).filter(([, sign]) => sign < 0).map(([stat]) => stat);
}

/**
 * What a rest of `parent` can count in the draft, as the backend checks it:
 * an input a helper cannot read is external, and `daily` are the children that
 * reset every day (default: those the last load knows as such). A power
 * sensor that is no entity gives no power.
 */
export function restCheck(
  prefs: RestPrefs,
  parent: string,
  rests: readonly string[],
  info: (stat: string) => StatInfo | undefined,
  daily?: readonly string[],
): RestInputs {
  const first = restInputs(prefs, parent, rests);
  if (first.energy === null) {
    return first;
  }
  const external = first.energy.map(([stat]) => stat).filter((stat) => !readable(stat, info));
  const resetting =
    daily ?? first.energy.filter(([stat, sign]) => sign < 0 && info(stat)?.daily_reset === true).map(([stat]) => stat);
  const inputs = restInputs(prefs, parent, rests, { external, daily: resetting });
  if (inputs.power !== null && !inputs.power.every(([stat]) => ENTITY_ID.test(stat))) {
    return { ...inputs, power: null, powerReason: "no_power" };
  }
  return inputs;
}

/** Why no rest device can be made for `parent` in the draft, or null. One that exists comes first. */
export function restBlocked(
  prefs: RestPrefs,
  parent: string,
  rests: readonly string[],
  info: (stat: string) => StatInfo | undefined,
  daily?: readonly string[],
): RestReason | null {
  if (countingRests(prefs, rests).has(parent)) {
    return "exists";
  }
  return restCheck(prefs, parent, rests, info, daily).energyReason as RestReason | null;
}
