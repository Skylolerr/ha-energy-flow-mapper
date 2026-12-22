// The panel's part of rest devices (a device's or Home's untracked consumption
// as a device of its own): which devices are rest devices, and whether a rest
// device can be made for a parent of the draft. Pure functions; the dialog,
// its requests and the draft steps stay in the panel.

import { countingRests, restInputs, type RestInputs, restParent, staleRests } from "./draft";
import type { StringKey } from "./localize";
import type { Change, Device, Prefs, RestStatus, StatInfo } from "./types";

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
  const saved = Object.keys(status).filter((key) => key !== "removed_outside" && key !== "unsaved");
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

/**
 * The devices a rest of `parent` subtracts (the energy terms with a minus that
 * are devices: Home's grid export or battery charge are none), or none.
 */
export function restChildren(prefs: RestPrefs, parent: string, rests: readonly string[]): string[] {
  const devices = new Set(prefs.device_consumption.map((device) => device.stat_consumption));
  return (restInputs(prefs, parent, rests).energy ?? [])
    .filter(([stat, sign]) => sign < 0 && devices.has(stat))
    .map(([stat]) => stat);
}

/**
 * Every energy input of a rest of `parent` (the parent's meter or Home's
 * sources, then the children), or none: what the dialog checks for daily
 * resets.
 */
export function restInputStats(prefs: RestPrefs, parent: string, rests: readonly string[]): string[] {
  return (restInputs(prefs, parent, rests).energy ?? []).map(([stat]) => stat);
}

/**
 * What a rest of `parent` can count in the draft, as the backend checks it:
 * an input a helper cannot read is external, and `daily` are the inputs that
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
    daily ?? first.energy.filter(([stat]) => info(stat)?.daily_reset === true).map(([stat]) => stat);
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

/**
 * The parent a rest device had before this draft, null for Home: the latest
 * `move` of it in the draft (a rest device is never moved by hand, so that is
 * a replace of its parent handing it to the new meter), else its parent in
 * the saved devices, else where the draft added it. Removing a parent hands
 * its children on to its own parent without a move, so the rest device keeps
 * the removed parent here.
 */
export function restOrigin(stat: string, saved: readonly Device[], changes: readonly Change[]): string | null {
  const own = changes.filter(
    (c): c is Extract<Change, { type: "add" | "move" }> =>
      (c.type === "add" || c.type === "move") && c.stat === stat && (c.kind ?? "electricity") === "electricity",
  );
  const moved = own.filter((c) => c.type === "move").at(-1);
  if (moved !== undefined) {
    return moved.parent ?? null;
  }
  const device = saved.find((d) => d.stat_consumption === stat);
  if (device !== undefined) {
    return device.included_in_stat ?? null;
  }
  return own.filter((c) => c.type === "add").at(-1)?.parent ?? null;
}

/**
 * Whether the rest device `stat` has a power sensor that its formula can no
 * longer calculate. Not for a rest device that lost its purpose
 * (`staleRests`): it goes as a whole, its power with it.
 */
export function restPowerLost(prefs: RestPrefs, stat: string, rests: readonly string[]): boolean {
  const device = (prefs.device_consumption ?? []).find((d) => d.stat_consumption === stat);
  return (
    !!device?.stat_rate &&
    restInputs(prefs, restParent(device), rests).power === null &&
    !staleRests(prefs, rests).includes(stat)
  );
}

/**
 * What a save adds by itself for the rest devices of the draft: the removal
 * of each rest device that lost its purpose (`removed`: `staleRests`, or its
 * parent before the draft left it) and of the power of each that can no
 * longer have one (`power`). Not undo steps: the save confirmation names them
 * and sends them with the draft.
 */
export interface RestAuto {
  changes: Change[];
  removed: string[];
  power: string[];
}

/** The `RestAuto` of the draft `prefs`, made by `changes` from the `saved` electricity devices. */
export function restAuto(
  prefs: RestPrefs,
  saved: readonly Device[],
  changes: readonly Change[],
  rests: readonly string[],
): RestAuto {
  const devices = prefs.device_consumption ?? [];
  const present = new Set(devices.map((d) => d.stat_consumption));
  const stale = new Set(staleRests(prefs, rests));
  const removed: string[] = [];
  const power: string[] = [];
  for (const stat of new Set(devices.map((d) => d.stat_consumption))) {
    if (!rests.includes(stat)) {
      continue;
    }
    const origin = restOrigin(stat, saved, changes);
    if (stale.has(stat) || (origin !== null && !present.has(origin))) {
      removed.push(stat);
    } else if (restPowerLost(prefs, stat, rests)) {
      power.push(stat);
    }
  }
  return {
    changes: [
      ...removed.map((stat): Change => ({ type: "remove", stat })),
      ...power.map((stat): Change => ({ type: "set_rate", stat, stat_rate: null })),
    ],
    removed,
    power,
  };
}
