// The checks of the panel's sum dialog ("Add up into a new meter"): which
// sensors a sum may hold and add, which a helper can add up, what blocks it
// and what it would replace. Pure functions over the draft; creating the
// helper and putting it into the draft stay in the panel.

import { sourceRows, subtree } from "./draft";
import type { Translate } from "./diagram-text";
import { evidenceText } from "./evidence";
import { groupDevices } from "./groups";
import type { Device, DeviceKind, Group, HomeAssistant, Source, StatInfo, StatsEvidence, Tab } from "./types";

/** State classes of meters a sensor group can add up (as `create_sum_meter` checks). */
const METER_STATE_CLASSES = ["total", "total_increasing"];

/** What the checks read of the panel: the draft and the last load. */
export interface SumContext {
  hass: HomeAssistant | undefined;
  t: Translate;
  tab: Tab;
  /** What the tab's devices count (gas by energy or by volume). */
  kind: DeviceKind;
  /** The draft's devices, groups and sources. */
  devices: Device[];
  groups: Group[];
  sources: Source[];
  /** The sources as saved: the backend judged those. */
  savedSources: Source[];
  /** The sensors each meter is made of, as the backend read them. */
  inputs: Record<string, string[]>;
  /** What the backend judged a member: a solar (or part of one) or one that holds a solar. */
  solarHolds: Record<string, "solar" | "holder">;
  info: (stat: string) => StatInfo | undefined;
  /**
   * The rest devices of the tab: never in a sum. A sum that held one would
   * become its parent, and the rest would count the sum minus itself.
   */
  rests?: ReadonlySet<string>;
}

/** The members a sum dialog opens with or adds. */
export interface SumMembersOf {
  group: string | null;
  origin: string | null;
  added: string[];
}

/**
 * The on-demand check of an open sum dialog's members for periodic meters,
 * per member (its evidence does not depend on the others): what was found,
 * what could not be checked (`failed`) and what is being checked (`pending`).
 */
export interface SumCheck {
  evidence: Record<string, StatsEvidence>;
  failed: string[];
  pending: string[];
}

/** A check of nothing yet. */
export function emptySumCheck(): SumCheck {
  return { evidence: {}, failed: [], pending: [] };
}

/** The sensors of a sum: every device of the group (fixed), then the added ones; no rest device. */
export function sumMembers(ctx: SumContext, dialog: SumMembersOf): { fixed: string[]; all: string[] } {
  const rest = (stat: string) => ctx.rests?.has(stat) === true;
  const fixed = dialog.group !== null ? groupDevices(ctx.groups, dialog.group).filter((stat) => !rest(stat)) : [];
  return { fixed, all: [...fixed, ...dialog.added.filter((stat) => !fixed.includes(stat) && !rest(stat))] };
}

/** The real parent of the new meter: the group's, or that of the device it was opened from. */
export function sumParent(ctx: SumContext, dialog: SumMembersOf): string | null {
  if (dialog.group !== null) {
    return ctx.groups.find((g) => g.id === dialog.group)?.parent ?? null;
  }
  return ctx.devices.find((d) => d.stat_consumption === dialog.origin)?.included_in_stat ?? null;
}

/**
 * Why a sensor group helper cannot add up `stat`, or null when it can: it
 * needs a sensor entity with the tab's device class and a meter state class
 * (as `create_sum_meter` checks).
 */
export function sumReason(ctx: SumContext, stat: string): string | null {
  const { t } = ctx;
  const info = ctx.info(stat);
  const entity = info ? info.entity_id : stat.includes(":") ? null : stat;
  if (entity === null) {
    return t("sum_reason_external");
  }
  if (!entity.startsWith("sensor.")) {
    return t("sum_reason_not_sensor");
  }
  const state = ctx.hass?.states[entity];
  if (state === undefined) {
    return t("sum_reason_unavailable");
  }
  const expected = ctx.kind === "electricity" ? "energy" : ctx.kind;
  if ((state.attributes.device_class ?? info?.device_class) !== expected) {
    return t("sum_reason_device_class", { device_class: expected });
  }
  if (!METER_STATE_CLASSES.includes(String(state.attributes.state_class))) {
    return t("sum_reason_state_class");
  }
  return null;
}

/** The state classes of the sensors; a sum needs them all equal. */
export function sumStateClasses(ctx: SumContext, stats: string[]): Set<string> {
  return new Set(stats.map((stat) => String(ctx.hass?.states[stat]?.attributes.state_class)));
}

/**
 * The rate sensors to add up as well, in the order of `stats`: each
 * device's power sensor. `rates` is empty unless every member has one;
 * `missing` are the members without. A source (grid and battery: the sign
 * depends on the direction; water, gas: no consumer; a solar is never in
 * a sum) gives no rates (`blockedBySource`).
 */
export function sumRates(
  ctx: SumContext,
  stats: string[],
): { rates: string[]; missing: string[]; blockedBySource: boolean } {
  const sources = sourceRows(ctx.sources, ctx.tab);
  const rates: string[] = [];
  const missing: string[] = [];
  let blockedBySource = false;
  for (const stat of stats) {
    if (sources.some((r) => r.stat === stat)) {
      blockedBySource = true;
      continue;
    }
    const rate = ctx.devices.find((d) => d.stat_consumption === stat)?.stat_rate;
    if (typeof rate === "string" && rate !== "") {
      // Two devices may share one power sensor: it counts once.
      if (!rates.includes(rate)) {
        rates.push(rate);
      }
    } else {
      missing.push(stat);
    }
  }
  return { rates: blockedBySource || missing.length ? [] : rates, missing, blockedBySource };
}

/**
 * The device a sum may replace: the only device of the sum, when the sum
 * also has a source. Below the new meter it would count twice. Null
 * otherwise.
 */
export function sumReplaceable(ctx: SumContext, all: string[]): string | null {
  const sources = new Set(sourceRows(ctx.sources, ctx.tab).map((r) => r.stat));
  const devices = all.filter((stat) => ctx.devices.some((d) => d.stat_consumption === stat));
  return devices.length === 1 && all.some((stat) => sources.has(stat)) ? devices[0] : null;
}

/** Whether `stat` is the meter of a solar source of `sources`. */
export function isSolarMeter(sources: Source[], stat: string): boolean {
  return sources.some((s) => s.type === "solar" && s.stat_energy_from === stat);
}

/**
 * The members whose solar changed in the draft only, so the backend (which
 * judges the saved settings) would see them otherwise; save first. The
 * meter of a saved solar source the draft no longer has, and a member
 * whose inputs hold a solar's meter or power sensor that only the draft has.
 */
export function sumSaveFirst(ctx: SumContext, all: string[]): string[] {
  const stats = (sources: Source[]) =>
    sources
      .filter((s) => s.type === "solar")
      .flatMap((s) => [s.stat_energy_from, s.stat_rate])
      .filter((stat): stat is string => typeof stat === "string" && stat !== "");
  const saved = stats(ctx.savedSources);
  const meters = ctx.savedSources
    .filter((s) => s.type === "solar" && typeof s.stat_energy_from === "string")
    .map((s) => s.stat_energy_from as string);
  const draftOnly = stats(ctx.sources).filter((stat) => !saved.includes(stat));
  return all.filter(
    (stat) =>
      !isSolarMeter(ctx.sources, stat) &&
      (meters.includes(stat) || (ctx.inputs[stat] ?? []).some((input) => draftOnly.includes(input))),
  );
}

/**
 * The members that hold a solar besides what they count themselves, as the
 * backend judged them (`solar_holds`, also with unknown signs), without
 * those to save first (`saveFirst`, see `sumSaveFirst`). The setup's own
 * gross meters are not among them: they sum like any meter.
 */
export function sumHolders(ctx: SumContext, all: string[], saveFirst: string[]): string[] {
  return all.filter((stat) => ctx.solarHolds[stat] === "holder" && !saveFirst.includes(stat));
}

/**
 * What makes a sum a gross meter of a circuit with a solar, which only the
 * guided setup builds: members that are a solar or part of one (`solars`,
 * never allowed: a solar source's meter in the draft, or what the backend
 * judged so), members that hold a solar and are not marked as gross meters
 * (`holders`; `grossOk` are the marked ones), and the other members that
 * are devices. `solar` is the solar source for the setup, if it is clear.
 * Null when the sum has no solar.
 */
export function sumSolar(
  ctx: SumContext,
  all: string[],
  grossOk: string[] = [],
): { solars: string[]; holders: string[]; devices: string[]; solar?: string } | null {
  const saveFirst = sumSaveFirst(ctx, all);
  const solars = all.filter(
    (stat) => isSolarMeter(ctx.sources, stat) || (ctx.solarHolds[stat] === "solar" && !saveFirst.includes(stat)),
  );
  const held = sumHolders(ctx, all, saveFirst);
  const holders = held.filter((stat) => !grossOk.includes(stat));
  if (solars.length === 0 && holders.length === 0) {
    return null;
  }
  // A marked gross meter holds its own solar already: no setup for it either.
  const devices = all.filter(
    (stat) =>
      !solars.includes(stat) &&
      !held.includes(stat) &&
      !saveFirst.includes(stat) &&
      ctx.devices.some((d) => d.stat_consumption === stat),
  );
  const sources = ctx.sources
    .filter((s) => s.type === "solar" && typeof s.stat_energy_from === "string")
    .map((s) => s.stat_energy_from as string);
  const solar = solars.find((stat) => sources.includes(stat)) ?? (sources.length === 1 ? sources[0] : undefined);
  return { solars, holders, devices, ...(solar ? { solar } : {}) };
}

/**
 * The members that start again at 0 now and then, each with its evidence:
 * from the check of the members, or, where it found nothing or could not
 * run, from the check of the last load (`daily_reset`).
 */
export function sumPeriodic(ctx: SumContext, check: SumCheck, all: string[]): { stat: string; evidence: string }[] {
  const found: { stat: string; evidence: string }[] = [];
  for (const stat of all) {
    const evidence = check.evidence[stat];
    const known = evidence !== undefined && evidence.periodic !== null;
    if (evidence?.periodic === true) {
      found.push({ stat, evidence: evidenceText(ctx.hass, evidence, ctx.info(stat)?.unit ?? null) });
    } else if (!known && (evidence !== undefined || check.failed.includes(stat)) && ctx.info(stat)?.daily_reset) {
      found.push({ stat, evidence: ctx.t("evidence_statistics") });
    }
  }
  return found;
}

/** The members the check found nothing about («nicht geprüft»), unless the last load knew. */
export function sumUnchecked(ctx: SumContext, check: SumCheck, all: string[]): string[] {
  return all.filter((stat) => check.evidence[stat]?.periodic === null && ctx.info(stat)?.daily_reset !== true);
}

/**
 * What can be added to a sum: devices and source sensors of the tab. Not
 * the new meter's parent or a device above it (a loop), and not a device
 * above or below one already in the sum (counted twice).
 */
export function sumOptions(ctx: SumContext, dialog: SumMembersOf): string[] {
  const { devices } = ctx;
  const { all } = sumMembers(ctx, dialog);
  const parent = sumParent(ctx, dialog);
  const inSum = all.filter((stat) => devices.some((d) => d.stat_consumption === stat));
  const fits = (stat: string) => {
    const below = subtree(devices, stat);
    return (
      !all.includes(stat) &&
      (parent === null || !below.has(parent)) &&
      inSum.every((member) => !below.has(member) && !subtree(devices, member).has(stat))
    );
  };
  const options = devices
    .map((d) => d.stat_consumption)
    .filter((stat) => ctx.rests?.has(stat) !== true && fits(stat));
  for (const row of sourceRows(ctx.sources, ctx.tab)) {
    if (row.role !== "home" && !all.includes(row.stat) && !options.includes(row.stat)) {
      options.push(row.stat);
    }
  }
  return options;
}
