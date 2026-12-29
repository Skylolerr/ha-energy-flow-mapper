// Pure draft logic of the panel. It mirrors hierarchy.py so the tree can be
// shown and edited before anything is sent; the backend checks again on save.

import type {
  Change,
  ChildPair,
  Device,
  DeviceKind,
  HomeAssistant,
  Issue,
  PowerConfig,
  Prefs,
  Source,
  StatInfo,
  Tab,
  UnassignRole,
} from "./types";

/** A grid connection without costs, as the energy settings page creates it. */
export const NEW_GRID: Source = {
  type: "grid",
  stat_energy_from: null,
  stat_energy_to: null,
  stat_cost: null,
  entity_energy_price: null,
  number_energy_price: null,
  stat_compensation: null,
  entity_energy_price_export: null,
  number_energy_price_export: null,
  cost_adjustment_day: 0,
};

/** A water meter without costs, as the energy settings page creates it. */
export const NEW_WATER: Source = {
  type: "water",
  stat_energy_from: null,
  stat_cost: null,
  entity_energy_price: null,
  number_energy_price: null,
};

export interface TreeNode {
  stat: string;
  device: Device;
  children: TreeNode[];
  /** Set when the device is shown at the top because of a broken parent. */
  problem: "cycle" | "missing_parent" | null;
}

export type SourceRole =
  | "import"
  | "export"
  | "production"
  | "discharge"
  | "charge"
  | "gas"
  | "water"
  | "home"
  | "consumption"
  // A battery measured per direction (HA 2026.12), from the battery's view;
  // shown but not changed (they are no assign or unassign roles).
  | "from_grid"
  | "from_solar"
  | "to_home"
  | "to_grid";

export interface SourceRow {
  type: string;
  role: SourceRole;
  stat: string;
  name?: string;
  /** Home Assistant's power sensor of the source (signed for grid and battery). */
  stat_rate?: string;
  /** The grid or battery's `power_config`, when it has one. */
  power_config?: PowerConfig;
}

function setOptional(device: Device, key: string, value: unknown): void {
  const text = typeof value === "string" ? value.trim() : value;
  if (text) {
    device[key] = text;
  } else {
    delete device[key];
  }
}

type Of<T extends Change["type"]> = Extract<Change, { type: T }>;

const GROUP_CHANGE_TYPES: ReadonlySet<string> = new Set([
  "create_group",
  "rename_group",
  "set_group",
  "dissolve_group",
  "move_group",
]);

type SourceChange = Of<"assign_source"> | Of<"unassign_source"> | Of<"set_source_rate">;

/** Whether a change edits the sources rather than the devices. */
export function isSourceChange(change: Change): change is SourceChange {
  return (
    change.type === "assign_source" || change.type === "unassign_source" || change.type === "set_source_rate"
  );
}

/** The device list a change belongs to, or null for a source change. */
export function changeKind(change: Change): DeviceKind | null {
  if (isSourceChange(change)) {
    return null;
  }
  return change.type === "use_as_home_meter" ? "electricity" : (change.kind ?? "electricity");
}

/**
 * Apply the device changes of one list (`kind`) in order to a copy; changes
 * that do not fit are skipped. `sources` are the sources before the changes:
 * `use_as_home_meter` is skipped while there is a home meter (`home_exists`
 * in hierarchy.py), counting one assigned or removed earlier in `changes`.
 */
export function applyChanges(
  devices: Device[],
  changes: Change[],
  kind: DeviceKind = "electricity",
  sources: Source[] = [],
): Device[] {
  return applyDraft(devices, sources, changes, kind).devices;
}

/**
 * Apply the changes in order to copies of the devices of one list (`kind`)
 * and of the sources, so each change sees both as they are at that point:
 * a home meter made from a device takes the device's power sensor and name
 * as the draft has them, and only while there is no home meter.
 */
export function applyDraft(
  devices: Device[],
  sources: Source[],
  changes: Change[],
  kind: DeviceKind = "electricity",
): { devices: Device[]; sources: Source[] } {
  const result: Device[] = structuredClone(devices);
  const current: Source[] = structuredClone(sources);
  for (const change of changes) {
    if (isSourceChange(change)) {
      applySourceChange(current, change);
      continue;
    }
    // Group changes do not touch the devices; groups.ts applies them.
    if (changeKind(change) !== kind || GROUP_CHANGE_TYPES.has(change.type)) {
      continue;
    }
    if (!("stat" in change)) {
      continue;
    }
    const index = result.findIndex((d) => d.stat_consumption === change.stat);
    if (change.type === "add") {
      if (index !== -1) {
        continue;
      }
      const device: Device = { stat_consumption: change.stat };
      setOptional(device, "stat_rate", change.stat_rate);
      setOptional(device, "name", change.name);
      setOptional(device, "included_in_stat", change.parent);
      result.push(device);
      continue;
    }
    if (index === -1) {
      continue;
    }
    if (change.type === "move") {
      setOptional(result[index], "included_in_stat", change.parent);
    } else if (change.type === "rename") {
      setOptional(result[index], "name", change.name);
    } else if (change.type === "set_rate") {
      setOptional(result[index], "stat_rate", change.stat_rate);
    } else if (change.type === "remove" || change.type === "use_as_home_meter") {
      if (change.type === "use_as_home_meter") {
        if (current.some((s) => s.type === "home")) {
          continue;
        }
        const device = result[index];
        current.push({
          type: "home",
          stat_energy_to: change.stat,
          ...(device.stat_rate ? { stat_rate: device.stat_rate } : {}),
          ...(device.name ? { name: device.name } : {}),
        });
      }
      const [removed] = result.splice(index, 1);
      // Like hierarchy.py: a missing parent (an old error) or the child itself
      // (an old loop) is not inherited; the child goes to the top level.
      const present = new Set(result.map((d) => d.stat_consumption));
      for (const other of result) {
        if (other.included_in_stat === change.stat) {
          const parent = removed.included_in_stat;
          const keep = parent !== undefined && present.has(parent) && parent !== other.stat_consumption;
          setOptional(other, "included_in_stat", keep ? parent : undefined);
        }
      }
    }
  }
  return { devices: result, sources: current };
}

function parentMap(devices: Device[]): Map<string, string | null> {
  const parents = new Map<string, string | null>();
  for (const device of devices) {
    if (!parents.has(device.stat_consumption)) {
      parents.set(device.stat_consumption, device.included_in_stat ?? null);
    }
  }
  return parents;
}

function cycleMembers(parents: Map<string, string | null>): Set<string> {
  const members = new Set<string>();
  const visited = new Set<string>();
  for (const start of parents.keys()) {
    const path: string[] = [];
    const position = new Map<string, number>();
    let node: string | null = start;
    while (node !== null && parents.has(node) && !visited.has(node)) {
      const seen = position.get(node);
      if (seen !== undefined) {
        path.slice(seen).forEach((stat) => members.add(stat));
        break;
      }
      position.set(node, path.length);
      path.push(node);
      node = parents.get(node) ?? null;
    }
    path.forEach((stat) => visited.add(stat));
  }
  return members;
}

/** Top-level nodes in configuration order. */
export function buildTree(devices: Device[]): TreeNode[] {
  const nodes = new Map<string, TreeNode>();
  for (const device of devices) {
    if (!nodes.has(device.stat_consumption)) {
      nodes.set(device.stat_consumption, {
        stat: device.stat_consumption,
        device,
        children: [],
        problem: null,
      });
    }
  }
  const parents = parentMap(devices);
  const cycles = cycleMembers(parents);
  const roots: TreeNode[] = [];
  for (const [stat, node] of nodes) {
    const parent = parents.get(stat) ?? null;
    if (cycles.has(stat)) {
      node.problem = "cycle";
      roots.push(node);
    } else if (parent === null) {
      roots.push(node);
    } else if (!nodes.has(parent)) {
      node.problem = "missing_parent";
      roots.push(node);
    } else {
      nodes.get(parent)!.children.push(node);
    }
  }
  return roots;
}

/**
 * The changes that put `newStat` in the place of the device `oldStat` of one
 * list (`opts.kind`), in this order: add the new meter at the old one's
 * parent, with the old one's name only if the user set one and `newRate` as
 * its power sensor (the old meter's is never copied); put it into the old
 * one's group (`groupOf`, when set); move each child of the old meter to the
 * new one; remove the old one. Nothing for an unknown device or the same meter.
 */
export function replaceChanges(
  devices: Device[],
  groupOf: string | null,
  oldStat: string,
  newStat: string,
  opts: { kind: DeviceKind; newRate?: string | null },
): Change[] {
  const old = devices.find((d) => d.stat_consumption === oldStat);
  if (old === undefined || oldStat === newStat) {
    return [];
  }
  const kind = kindField(opts.kind);
  const children = devices
    .filter((d) => d.included_in_stat === oldStat && d.stat_consumption !== oldStat)
    .map((d) => d.stat_consumption);
  return [
    {
      type: "add",
      stat: newStat,
      parent: old.included_in_stat ?? null,
      ...(old.name ? { name: old.name } : {}),
      ...(opts.newRate ? { stat_rate: opts.newRate } : {}),
      ...kind,
    },
    ...(groupOf !== null ? [{ type: "set_group" as const, stat: newStat, group: groupOf, ...kind }] : []),
    ...children.map((stat) => ({ type: "move" as const, stat, parent: newStat, ...kind })),
    { type: "remove", stat: oldStat, ...kind },
  ];
}

/** All nodes depth-first. */
export function walk(nodes: TreeNode[]): TreeNode[] {
  return nodes.flatMap((node) => [node, ...walk(node.children)]);
}

/**
 * The devices `stat` is included in, the nearest first, as `devices_above` in
 * hierarchy.py. Empty for an unknown device; a parent that is no device, or a
 * loop, ends it.
 */
export function devicesAbove(devices: Device[], stat: string): string[] {
  const parents = new Map<string, string | null>();
  for (const device of devices) {
    if (!parents.has(device.stat_consumption)) {
      parents.set(device.stat_consumption, device.included_in_stat ?? null);
    }
  }
  const above: string[] = [];
  let current = parents.get(stat) ?? null;
  while (current !== null && parents.has(current) && current !== stat && !above.includes(current)) {
    above.push(current);
    current = parents.get(current) ?? null;
  }
  return above;
}

/**
 * The places of the solars (solar → meter) among `devices`: a place at a meter that is no device any
 * more moves to the device that stands in for it (`standsIn`: gross meter → the meter it was made for).
 */
export function followPlaces(
  devices: Device[],
  places: Record<string, string>,
  standsIn: ReadonlyMap<string, string>,
): Record<string, string> {
  const stats = devices.map((d) => d.stat_consumption);
  const replaces = (stat: string, place: string): boolean => {
    const seen = new Set([stat]);
    let current = standsIn.get(stat);
    while (current !== undefined && !seen.has(current) && current !== place) {
      seen.add(current);
      current = standsIn.get(current);
    }
    return current === place;
  };
  return Object.fromEntries(
    Object.entries(places).map(([solar, place]) => [
      solar,
      stats.includes(place) ? place : (stats.find((stat) => replaces(stat, place)) ?? place),
    ]),
  );
}

/** A device and everything below it. */
export function subtree(devices: Device[], stat: string): Set<string> {
  const found = new Set<string>([stat]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const device of devices) {
      const parent = device.included_in_stat;
      if (parent && found.has(parent) && !found.has(device.stat_consumption)) {
        found.add(device.stat_consumption);
        grew = true;
      }
    }
  }
  return found;
}

/**
 * Can `stat` be put under `target` (null: top level)? A device cannot go
 * under itself or one of its own children, and a no-op is not offered.
 */
export function canMove(devices: Device[], stat: string, target: string | null): boolean {
  const device = devices.find((d) => d.stat_consumption === stat);
  if (device === undefined) {
    return false;
  }
  if ((device.included_in_stat ?? null) === target) {
    return false;
  }
  return target === null || !subtree(devices, stat).has(target);
}

/**
 * The child device suggestions that still apply to a draft: same list, not
 * ignored, both devices present, not already below the parent (also through
 * another device), and a move that is allowed (no cycle).
 */
export function suggestionsFor(
  devices: Device[],
  pairs: ChildPair[],
  ignored: ChildPair[],
  kind: DeviceKind,
): ChildPair[] {
  const known = new Set(devices.map((d) => d.stat_consumption));
  const isIgnored = (p: ChildPair) =>
    ignored.some((i) => i.kind === p.kind && i.stat === p.stat && i.parent === p.parent);
  return pairs.filter(
    (p) =>
      p.kind === kind &&
      !isIgnored(p) &&
      known.has(p.stat) &&
      known.has(p.parent) &&
      !subtree(devices, p.parent).has(p.stat) &&
      canMove(devices, p.stat, p.parent),
  );
}

/** Devices `stat` can be moved under, in configuration order. */
export function moveTargets(devices: Device[], stat: string): string[] {
  return devices
    .map((d) => d.stat_consumption)
    .filter((target) => canMove(devices, stat, target));
}

/**
 * Display name: own name, then the energy name (with the entity part where
 * `ambiguous` says devices share a name), then the statistic's name or ID.
 */
export function displayName(
  stat: string,
  devices: Device[],
  stats: Record<string, StatInfo | undefined>,
  ambiguous: ReadonlySet<string> = new Set(),
): string {
  const device = devices.find((d) => d.stat_consumption === stat);
  const info = stats[stat];
  return (
    device?.name ||
    (ambiguous.has(stat) ? info?.energy_entity_name : null) ||
    info?.energy_name ||
    info?.name ||
    stat
  );
}

/**
 * The devices of one list whose name another device of the list shares, like
 * hierarchy.py's `ambiguous_devices`: they get the entity part, as Home
 * Assistant's energy dashboard does from 2026.11.2. Only device names take
 * part (a statistic with an `energy_entity_name`); an own name counts but
 * never gives way.
 */
export function ambiguousDevices(
  devices: Device[],
  stats: Record<string, StatInfo | undefined>,
  whenDistinct = false,
): Set<string> {
  const byLabel = new Map<string, Set<string>>();
  const named = new Set<string>();
  for (const device of devices) {
    const stat = device.stat_consumption;
    const info = stats[stat];
    const label = device.name || (info?.energy_entity_name ? info.energy_name : null);
    if (!label) {
      continue;
    }
    if (device.name) {
      named.add(stat);
    }
    const group = byLabel.get(label) ?? new Set<string>();
    group.add(stat);
    byLabel.set(label, group);
  }
  const result = new Set<string>();
  for (const group of byLabel.values()) {
    // HA 2026.12 (`whenDistinct`): devices that only share a name keep their
    // label when their entity part is the same too, unless a name set by
    // the user takes that label.
    const unnamed = [...group].filter((stat) => !named.has(stat));
    const distinct =
      !whenDistinct ||
      unnamed.length < group.size ||
      new Set(unnamed.map((stat) => stats[stat]?.energy_entity_name ?? null)).size > 1;
    if (group.size > 1 && distinct) {
      for (const stat of group) {
        if (!named.has(stat)) {
          result.add(stat);
        }
      }
    }
  }
  return result;
}

const POWER_FACTORS: Record<string, number> = { mW: 0.001, W: 1, kW: 1000, MW: 1e6, GW: 1e9, TW: 1e12 };

const GALLON = 3.785411784;
/** Flow units of Home Assistant, in L/min. */
const FLOW_FACTORS: Record<string, number> = {
  "mL/s": 0.06,
  "L/s": 60,
  "L/min": 1,
  "L/h": 1 / 60,
  "m³/s": 60000,
  "m³/min": 1000,
  "m³/h": 1000 / 60,
  "ft³/min": 28.316846592,
  "gal/min": GALLON,
  "gal/h": GALLON / 60,
  "gal/d": GALLON / 1440,
};

function stateValue(
  hass: HomeAssistant,
  entityId: string | undefined,
  factors: Record<string, number>,
  unit: string,
): number | null {
  const state = entityId ? hass.states[entityId] : undefined;
  if (state === undefined) {
    return null;
  }
  const value = Number.parseFloat(state.state);
  const factor = factors[state.attributes.unit_of_measurement ?? unit];
  if (!Number.isFinite(value) || factor === undefined) {
    return null;
  }
  return value * factor;
}

/** Current power of an entity in W, or null if unknown. */
export function powerInWatts(hass: HomeAssistant, entityId: string | undefined): number | null {
  return stateValue(hass, entityId, POWER_FACTORS, "W");
}

/** Current flow of an entity in L/min, or null if unknown. */
export function flowInLitresPerMinute(
  hass: HomeAssistant,
  entityId: string | undefined,
): number | null {
  return stateValue(hass, entityId, FLOW_FACTORS, "L/min");
}

/** Power in W (electricity) or flow in L/min (water, gas) of a rate sensor. */
export function rateValue(
  hass: HomeAssistant,
  entityId: string | undefined,
  kind: DeviceKind,
): number | null {
  return kind === "electricity" ? powerInWatts(hass, entityId) : flowInLitresPerMinute(hass, entityId);
}

/** What `sourcePower` needs of a source: its derived sensor and its `power_config`. */
export interface PowerSource {
  stat_rate?: unknown;
  power_config?: PowerConfig | null;
}

function sensorText(value: unknown): string | undefined {
  return typeof value === "string" && value ? value : undefined;
}

/**
 * The signed power of a source: its `stat_rate` (the sensor HA derives from
 * `power_config`), or, before HA has created that sensor, computed from the
 * config: minus the inverted sensor, or the from sensor minus the to sensor.
 * Null while a needed value is unknown.
 */
export function sourcePower(
  hass: HomeAssistant,
  source: PowerSource,
  kind: DeviceKind = "electricity",
): number | null {
  const rate = sensorText(source.stat_rate);
  if (rate !== undefined) {
    return rateValue(hass, rate, kind);
  }
  const config = (source.power_config ?? {}) as Record<string, unknown>;
  const single = sensorText(config.stat_rate);
  if (single !== undefined) {
    return rateValue(hass, single, kind);
  }
  const inverted = sensorText(config.stat_rate_inverted);
  if (inverted !== undefined) {
    const value = rateValue(hass, inverted, kind);
    return value === null || value === 0 ? value : -value;
  }
  const from = rateValue(hass, sensorText(config.stat_rate_from), kind);
  const to = rateValue(hass, sensorText(config.stat_rate_to), kind);
  return from === null || to === null ? null : from - to;
}

/**
 * The power now of one role of a source, from Home Assistant's power sensor of
 * that source (`stat_rate`, or computed from its `power_config`). For grid and battery it is signed: positive from
 * the grid or discharging, negative to the grid or charging; each role shows
 * its direction (0 while the flow goes the other way); solar never goes
 * below 0. Water is a flow in
 * L/min; gas and unknown roles have no power here.
 */
export function sourceNow(
  hass: HomeAssistant,
  source: PowerSource | undefined,
  role: SourceRole,
): number | null {
  const value = source ? sourcePower(hass, source, role === "water" ? "water" : "electricity") : null;
  if (value === null) {
    return null;
  }
  switch (role) {
    case "import":
    case "discharge":
      return Math.max(value, 0);
    case "export":
    case "charge":
      return Math.max(-value, 0);
    case "production":
      // An inverter's standby draw at night is no production.
      return Math.max(value, 0);
    case "home":
    case "water":
      // A sensor reporting "-0" shows 0.
      return value === 0 ? 0 : value;
    case "from_grid":
    case "from_solar":
    case "to_home":
    case "to_grid":
      // A direction's own sensor: never below 0.
      return Math.max(value, 0);
    default:
      return null;
  }
}

/**
 * The devices whose children count in another kind of unit: a gas meter counts
 * a volume (m³) or an energy (kWh), and `byEnergy` tells which (null when not
 * known). A volume minus an energy means nothing, so these get no untracked
 * value; mirrors `hierarchy.mixed_unit_parents`.
 */
export function mixedUnitParents(nodes: TreeNode[], byEnergy: (stat: string) => boolean | null): Set<string> {
  const found = new Set<string>();
  for (const node of walk(nodes)) {
    const own = byEnergy(node.stat);
    if (own !== null && node.children.some((c) => (byEnergy(c.stat) ?? own) !== own)) {
      found.add(node.stat);
    }
  }
  return found;
}

/** Own value minus children for each node with children (null without an own value). */
export function untracked(
  nodes: TreeNode[],
  values: Map<string, number | null>,
): Map<string, number | null> {
  const result = new Map<string, number | null>();
  for (const node of walk(nodes)) {
    if (node.children.length === 0) {
      continue;
    }
    const own = values.get(node.stat) ?? null;
    // A child without a value measures nothing: its share is untracked.
    result.set(
      node.stat,
      own === null ? null : own - node.children.reduce<number>((sum, c) => sum + (values.get(c.stat) ?? 0), 0),
    );
  }
  return result;
}

/**
 * The children without a value of each device that has a value; only devices
 * with such children. Their untracked value includes what these children use.
 */
export function untrackedMissing(nodes: TreeNode[], values: Map<string, number | null>): Map<string, string[]> {
  const result = new Map<string, string[]>();
  for (const node of walk(nodes)) {
    if ((values.get(node.stat) ?? null) === null) {
      continue;
    }
    const missing = node.children.filter((c) => (values.get(c.stat) ?? null) === null).map((c) => c.stat);
    if (missing.length) {
      result.set(node.stat, missing);
    }
  }
  return result;
}

/**
 * Warn about a device whose meter another device's meter counts as well, like
 * hierarchy.py's `counted_twice`. `inputs` maps a meter to the statistics it
 * counts with a plus sign (`inputs` of `get`: subtracted ones and meters whose
 * signs are unknown are not in it). A device that such a meter of the same
 * list counts, but that is not below that device, is counted twice. One
 * warning per device, naming the first such meter; it never blocks saving.
 */
export function countedTwice(
  nodes: TreeNode[],
  inputs: Record<string, readonly string[] | undefined>,
  kind: DeviceKind = "electricity",
): Issue[] {
  const devices = walk(nodes);
  const below = new Map(devices.map((node) => [node.stat, new Set(walk(node.children).map((n) => n.stat))]));
  const issues: Issue[] = [];
  for (const node of devices) {
    const meter = devices.find(
      (other) =>
        other.stat !== node.stat &&
        (inputs[other.stat] ?? []).includes(node.stat) &&
        !below.get(other.stat)!.has(node.stat),
    );
    if (meter !== undefined) {
      issues.push({
        code: "counted_twice",
        severity: "warning",
        stat: node.stat,
        details: { meter: meter.stat },
        kind,
      });
    }
  }
  return issues;
}

/** What the home uses minus all top-level devices; one without a value counts as untracked. */
export function homeUntracked(roots: TreeNode[], values: Map<string, number | null>, home: number | null): number | null {
  return home === null ? null : home - roots.reduce<number>((sum, n) => sum + (values.get(n.stat) ?? 0), 0);
}

const SOURCE_ROLES: Record<string, [SourceRole, SourceRole | null]> = {
  grid: ["import", "export"],
  solar: ["production", null],
  battery: ["discharge", "charge"],
  gas: ["gas", null],
  water: ["water", null],
  // The home meter (HA 2026.11 and newer) only has `stat_energy_to`.
  home: ["home", "home"],
};

/** The tab a source is shown in: water and gas on their own, everything else with electricity. */
export function sourceKind(source: Source): Tab {
  return source.type === "water" || source.type === "gas" ? source.type : "electricity";
}

// The last four are a battery's directions (HA 2026.12); as hierarchy.POWER_CONFIG_KEYS.
const POWER_CONFIG_KEYS = [
  "stat_rate",
  "stat_rate_inverted",
  "stat_rate_from",
  "stat_rate_to",
  "stat_rate_from_grid",
  "stat_rate_from_solar",
  "stat_rate_to_home",
  "stat_rate_to_grid",
] as const;

/** Power sensors of a source: `stat_rate`, then those of `power_config`. */
export function powerStats(source: Source): string[] {
  const config = source.power_config as Record<string, unknown> | null | undefined;
  const values: unknown[] = [source.stat_rate, ...POWER_CONFIG_KEYS.map((key) => config?.[key])];
  return values.filter((value): value is string => typeof value === "string");
}

/** One row per energy statistic of the sources (of one tab, if `kind` is given). */
export function sourceRows(sources: Source[], kind?: Tab): SourceRow[] {
  const rows: SourceRow[] = [];
  for (const source of sources) {
    if (kind !== undefined && sourceKind(source) !== kind) {
      continue;
    }
    const [from, to] = SOURCE_ROLES[source.type] ?? ["consumption", null];
    const config = parsePowerConfig(source.power_config);
    const rate = {
      ...(typeof source.stat_rate === "string" ? { stat_rate: source.stat_rate } : {}),
      ...(config === null ? {} : { power_config: config }),
    };
    if (source.stat_energy_from) {
      rows.push({ type: source.type, role: from, stat: source.stat_energy_from, name: source.name, ...rate });
    }
    if (to !== null && source.stat_energy_to) {
      rows.push({ type: source.type, role: to, stat: source.stat_energy_to, name: source.name, ...rate });
    }
    if (source.type === "battery") {
      // Each direction shows its own power sensor of the `power_config`.
      const directions = (source.power_config ?? {}) as Record<string, unknown>;
      for (const [key, role] of BATTERY_DIRECTIONS) {
        const stat = (source as Record<string, unknown>)[key];
        if (typeof stat === "string" && stat) {
          const own = directions[key.replace("energy", "rate")];
          rows.push({
            type: source.type,
            role,
            stat,
            name: source.name,
            ...(typeof own === "string" && own ? { stat_rate: own } : {}),
          });
        }
      }
    }
  }
  return rows;
}

/** The meters of a battery measured per direction (HA 2026.12), in HA's order. */
export const BATTERY_DIRECTIONS: readonly (readonly [string, SourceRole])[] = [
  ["stat_energy_from_grid", "from_grid"],
  ["stat_energy_from_solar", "from_solar"],
  ["stat_energy_to_home", "to_home"],
  ["stat_energy_to_grid", "to_grid"],
];

/** Whether a source role is a direction of a battery measured per direction. */
export function isBatteryDirection(role: string | undefined): boolean {
  return BATTERY_DIRECTIONS.some(([, r]) => r === role);
}

const ENERGY_KEYS = ["stat_energy_from", "stat_energy_to"] as const;

/** Source types the panel may change. */
const EDITABLE_SOURCE_TYPES = ["grid", "solar", "battery", "gas", "water", "home"];

/** A grid connection stays while one of these is set. */
const GRID_KEEPS = ["stat_energy_from", "stat_energy_to", "stat_rate", "power_config"] as const;

/** Whether `key` of an editable source has `role`; without a role every key has. */
function hasRole(source: Source, key: (typeof ENERGY_KEYS)[number], role: UnassignRole | undefined): boolean {
  if (role === undefined) {
    return true;
  }
  if (source.type === "home") {
    return role === "home";
  }
  const [from, to] = SOURCE_ROLES[source.type] ?? [null, null];
  return (key === "stat_energy_from" ? from : to) === role;
}

/** An empty value as Python sees it: nothing, "", 0, or an empty object or list. */
function isEmpty(value: unknown): boolean {
  return !value || (typeof value === "object" && Object.keys(value).length === 0);
}

const POWER_CONFIG_SHAPES: readonly (readonly string[])[] = [
  ["stat_rate"],
  ["stat_rate_inverted"],
  ["stat_rate_from", "stat_rate_to"],
];

/** Whether `config` is one of HA's power_config shapes, with a sensor in each key. */
function validPowerConfig(config: unknown): config is PowerConfig {
  if (typeof config !== "object" || config === null || Array.isArray(config)) {
    return false;
  }
  const keys = Object.keys(config);
  return (
    POWER_CONFIG_SHAPES.some((shape) => shape.length === keys.length && shape.every((k) => keys.includes(k))) &&
    Object.values(config).every((value) => typeof value === "string" && value !== "")
  );
}

/** `raw` as a `PowerConfig` if it is one of HA's shapes with a sensor in each key, else null. */
export function parsePowerConfig(raw: unknown): PowerConfig | null {
  return validPowerConfig(raw) ? ({ ...raw } as PowerConfig) : null;
}

/**
 * The device list a tab shows: water has its own, gas only where Home
 * Assistant has gas devices (`gasDevices`, 2026.12 and newer), electricity
 * is the default (also on a gas tab without devices, which shows none).
 */
export function tabKind(tab: Tab, gasDevices = false): DeviceKind {
  if (tab === "water" || (tab === "gas" && gasDevices)) {
    return tab;
  }
  return "electricity";
}

/** The `kind` of a device change: electricity changes leave it out. */
export function kindField(kind: DeviceKind): { kind?: DeviceKind } {
  return kind === "electricity" ? {} : { kind };
}

/**
 * Set or clear the power sensor of the source holding `stat` as `role`, like
 * hierarchy.py: grid and battery take `power_config` and lose `stat_rate`
 * (HA derives it); the other sources take `stat_rate`. Changes that do not
 * fit are skipped.
 */
function setSourceRate(result: Source[], change: Of<"set_source_rate">): void {
  const source = result.find(
    (s) =>
      EDITABLE_SOURCE_TYPES.includes(s.type) &&
      ENERGY_KEYS.some((key) => s[key] === change.stat && hasRole(s, key, change.role)),
  );
  if (source === undefined) {
    return;
  }
  const config = change.power_config ?? null;
  if (source.type === "grid" || source.type === "battery") {
    if (change.stat_rate || (config !== null && !validPowerConfig(config))) {
      return;
    }
    delete source.stat_rate;
    if (config === null) {
      delete source.power_config;
    } else {
      source.power_config = structuredClone(config);
    }
    return;
  }
  if (config !== null) {
    return;
  }
  const rate = change.stat_rate?.trim();
  if (rate) {
    source.stat_rate = rate;
  } else {
    delete source.stat_rate;
  }
}

/**
 * Apply one change of the sources (in place), like hierarchy.py: grid
 * import/export replace the meter given as `replace`, or else that of the
 * first grid connection (keeping its prices); a water or gas meter replaces
 * the one of its type given as `replace`, or else is added; solar and battery
 * add a source; the home meter replaces the one there is. Removing takes the
 * source of `role`, or without one prefers a source other than the home
 * meter; a grid connection loses each key holding the statistic and goes when
 * nothing is left. Changes that do not fit are skipped.
 */
function applySourceChange(result: Source[], change: SourceChange): void {
  if (change.type === "set_source_rate") {
    setSourceRate(result, change);
    return;
  }
  if (change.type === "assign_source") {
    if (change.role === "home") {
      const home = result.find((s) => s.type === "home");
      if (home) {
        home.stat_energy_to = change.stat;
      } else {
        result.push({ type: "home", stat_energy_to: change.stat });
      }
    } else if (change.role === "import" || change.role === "export") {
      const key = change.role === "import" ? "stat_energy_from" : "stat_energy_to";
      const grids = result.filter((s) => s.type === "grid");
      let grid = change.replace ? grids.find((s) => s[key] === change.replace) : grids[0];
      if (grid === undefined) {
        if (change.replace) {
          return;
        }
        grid = structuredClone(NEW_GRID);
        result.push(grid);
      }
      grid[key] = change.stat;
    } else if (change.role === "production") {
      result.push({
        type: "solar",
        stat_energy_from: change.stat,
        config_entry_solar_forecast: null,
      });
    } else if (change.role === "battery" && change.stat_to) {
      result.push({ type: "battery", stat_energy_from: change.stat, stat_energy_to: change.stat_to });
    } else if (change.role === "water" || change.role === "gas") {
      const type = change.role;
      let meter = change.replace
        ? result.find((s) => s.type === type && s.stat_energy_from === change.replace)
        : undefined;
      if (meter === undefined) {
        if (change.replace) {
          return;
        }
        meter = { ...structuredClone(NEW_WATER), type };
        result.push(meter);
      }
      meter.stat_energy_from = change.stat;
    }
    return;
  }
  const matches = result
    .map((source, index) => ({
      index,
      keys: EDITABLE_SOURCE_TYPES.includes(source.type)
        ? ENERGY_KEYS.filter((key) => source[key] === change.stat && hasRole(source, key, change.role))
        : [],
    }))
    .filter((m) => m.keys.length > 0);
  const match = matches.find((m) => result[m.index].type !== "home") ?? matches[0];
  if (match === undefined) {
    return;
  }
  const source = result[match.index];
  if (source.type !== "grid") {
    result.splice(match.index, 1);
    return;
  }
  for (const key of match.keys) {
    source[key] = null;
  }
  if (GRID_KEEPS.every((key) => isEmpty(source[key]))) {
    result.splice(match.index, 1);
  }
}

/**
 * Apply the source changes of a draft to a copy (see `applySourceChange`).
 * A device used as home meter brings its power sensor and name as the draft
 * has them at that point, starting from the electricity devices `devices`;
 * it is skipped for an unknown device or while there is a home meter, as
 * hierarchy.py refuses it.
 */
export function applySourceChanges(sources: Source[], changes: Change[], devices: Device[] = []): Source[] {
  return applyDraft(devices, sources, changes, "electricity").sources;
}

/** Power of the whole home now in W, from the home meter's power sensor. */
export function homeNow(hass: HomeAssistant, sources: Source[]): number | null {
  const rate = sources.find((s) => s.type === "home")?.stat_rate;
  return typeof rate === "string" ? powerInWatts(hass, rate) : null;
}

/**
 * How much of the home the top-level devices cover (1 = all of it); a device
 * without a value covers nothing, as in the untracked value. Null without a
 * positive home value, or when a top-level device has a negative value (a meter
 * that went backwards gives no meaningful share).
 */
export function coverage(home: number | null, tops: (number | null)[]): number | null {
  if (home === null || home <= 0 || tops.some((v) => v !== null && v < 0)) {
    return null;
  }
  return tops.reduce<number>((sum, v) => sum + (v ?? 0), 0) / home;
}

/**
 * The place of a solar that feeds in at the house connection, in no circuit
 * (a roof solar at the main panel): its block leaves the free sensors, and no
 * device holds the solar by it.
 */
export const SOLAR_AT_HOME = "home";

/** Statistic of each solar source, in the order of the sources. */
function solarStats(sources: Source[]): string[] {
  return sources.filter((s) => s.type === "solar" && typeof s.stat_energy_from === "string").map((s) => s.stat_energy_from!);
}

/**
 * Where each solar feeds in, as the draft shows it: device statistic → solar
 * statistics (in the order of the sources). `places` are the saved places
 * (solar → meter); one counts when its solar is a solar source and its meter
 * a device of `devices` (the electricity list), else the solar is free.
 */
export function solarPlaces(sources: Source[], devices: Device[], places: Record<string, string>): Map<string, string[]> {
  const stats = new Set(devices.map((d) => d.stat_consumption));
  const found = new Map<string, string[]>();
  for (const solar of solarStats(sources)) {
    const meter = places[solar];
    if (meter !== undefined && stats.has(meter)) {
      found.set(meter, [...(found.get(meter) ?? []), solar]);
    }
  }
  return found;
}

/** The solar sources (statistics) placed at no device of the draft, nor at the house connection. */
export function freeSolars(sources: Source[], devices: Device[], places: Record<string, string>): string[] {
  const placed = new Set([...solarPlaces(sources, devices, places).values()].flat());
  return solarStats(sources).filter((solar) => !placed.has(solar) && places[solar] !== SOLAR_AT_HOME);
}

/**
 * Devices whose meter still counts a solar that is placed at another device
 * (`counted`: meter → the solars it counts, from the backend): device →
 * [{solar, placedAt}]. After moving a solar, the old circuit is one, also an
 * inner circuit after a move outward. A device above the place counts it
 * rightly (an outer panel's meter holds its inner circuit's solar too) and is
 * none.
 */
export function solarElsewhere(
  sources: Source[],
  devices: Device[],
  places: Record<string, string>,
  counted: Record<string, string[]>,
): Map<string, { solar: string; placedAt: string }[]> {
  const at = new Map<string, string>();
  for (const [meter, solars] of solarPlaces(sources, devices, places)) {
    for (const solar of solars) {
      at.set(solar, meter);
    }
  }
  // The place itself and the devices around it count the solar rightly.
  const rightly = (place: string, stat: string) => place === stat || devicesAbove(devices, place).includes(stat);
  const found = new Map<string, { solar: string; placedAt: string }[]>();
  for (const device of devices) {
    const stat = device.stat_consumption;
    const others = (counted[stat] ?? [])
      .filter((solar) => at.has(solar) && !rightly(at.get(solar)!, stat))
      .map((solar) => ({ solar, placedAt: at.get(solar)! }));
    if (others.length) {
      found.set(stat, others);
    }
  }
  return found;
}

/**
 * What dropping the block of `solar` on `target` does: "place" at a device
 * whose meter counts the solar already or at the house connection
 * (SOLAR_AT_HOME), "setup" (the guided setup) at any other device, null where
 * it cannot go: no device of `devices`, the solar's own meter or one that is
 * the solar (`holds`), or where it is placed.
 */
export function solarDrop(
  solar: string,
  target: string,
  devices: Device[],
  places: Record<string, string>,
  counted: Record<string, string[]>,
  holds: Record<string, "solar" | "holder">,
): "place" | "setup" | null {
  if (target === SOLAR_AT_HOME) {
    return places[solar] === SOLAR_AT_HOME ? null : "place";
  }
  if (
    target === solar ||
    holds[target] === "solar" ||
    places[solar] === target ||
    !devices.some((d) => d.stat_consumption === target)
  ) {
    return null;
  }
  return (counted[target] ?? []).includes(solar) ? "place" : "setup";
}

// Rest devices, as in hierarchy.py: a rest device carries the untracked
// consumption of its parent (or of Home), the parent's meter minus its other
// children. Which devices are rest devices is not in the preferences; the
// caller passes their statistics as `rests`.

/** The parent of a rest device that belongs to Home. */
export const HOME_REST = "home";

/** One term of a rest formula: an energy or power statistic and its sign. */
export type Term = [string, 1 | -1];

/**
 * The terms of a rest device's formulas, or why one cannot be computed. A list
 * is null exactly when its reason is set. Reasons: `no_parent`, `no_children`,
 * `no_home`, `external`, `daily` and (power only) `no_power`.
 */
export interface RestInputs {
  energy: Term[] | null;
  power: Term[] | null;
  energyReason: string | null;
  powerReason: string | null;
  /** The meters behind the reason `daily`, in formula order. */
  daily?: string[];
}

type RestPrefs = Pick<Prefs, "energy_sources" | "device_consumption">;

/** The statistic a rest device belongs to, `HOME_REST` without a parent. */
export function restParent(device: Device): string {
  return device.included_in_stat || HOME_REST;
}

// How each source role counts towards the calculated home consumption.
const HOME_SIGNS: Partial<Record<SourceRole, 1 | -1>> = {
  import: 1,
  export: -1,
  production: 1,
  discharge: 1,
  charge: -1,
  // A battery per direction: charging from grid or solar, discharging into
  // the home or the grid.
  from_grid: -1,
  from_solar: -1,
  to_home: 1,
  to_grid: 1,
};

function homeMeter(sources: Source[]): Source | undefined {
  return sources.find((s) => s.type === "home" && typeof s.stat_energy_to === "string");
}

/**
 * The energy terms of Home: its meter, or the calculated sources. None without
 * a home meter or a grid import (hierarchy.py's `home_stats` and `_home_terms`).
 */
function homeTerms(sources: Source[]): Term[] {
  const meter = homeMeter(sources);
  if (meter !== undefined) {
    return [[meter.stat_energy_to as string, 1]];
  }
  const rows = sourceRows(sources).filter((row) => HOME_SIGNS[row.role] !== undefined);
  return rows.some((row) => row.role === "import") ? rows.map((row) => [row.stat, HOME_SIGNS[row.role]!]) : [];
}

/** The devices a rest of `parent` is subtracted from, null without the parent. */
function restChildren(devices: Device[], parent: string, rests: readonly string[]): Device[] | null {
  const roots = buildTree(devices);
  const nodes = parent === HOME_REST ? roots : walk(roots).find((n) => n.stat === parent)?.children;
  return nodes === undefined ? null : nodes.filter((n) => !rests.includes(n.stat)).map((n) => n.device);
}

/**
 * The formula terms of the rest device of `parent` (a statistic or
 * `HOME_REST`). Energy is the parent's meter minus each of its children that is
 * no rest device; power is the same over the power sensors. Home's meter is the
 * home meter or the calculated sources. `external` are statistics that are no
 * recorder-backed energy sensors and `daily` those that reset every day; a
 * formula over any of them (the parent, a source or a child) would be wrong,
 * so there is none.
 */
export function restInputs(
  prefs: RestPrefs,
  parent: string,
  rests: readonly string[],
  { external = [], daily = [] }: { external?: readonly string[]; daily?: readonly string[] } = {},
): RestInputs {
  const devices = prefs.device_consumption ?? [];
  const sources = prefs.energy_sources ?? [];
  const failed = (reason: string): RestInputs => ({
    energy: null,
    power: null,
    energyReason: reason,
    powerReason: reason,
  });
  const children = restChildren(devices, parent, rests);
  if (children === null) {
    return failed("no_parent");
  }
  if (children.length === 0) {
    return failed("no_children");
  }
  let energy: Term[];
  let ownRate: unknown;
  if (parent === HOME_REST) {
    energy = homeTerms(sources);
    if (energy.length === 0) {
      return failed("no_home");
    }
    // Home has power only from the home meter.
    ownRate = homeMeter(sources)?.stat_rate;
  } else {
    energy = [[parent, 1]];
    ownRate = devices.find((d) => d.stat_consumption === parent)?.stat_rate;
  }
  energy.push(...children.map((c): Term => [c.stat_consumption, -1]));

  if (energy.some(([stat]) => external.includes(stat))) {
    return failed("external");
  }
  const resetting = energy.map(([stat]) => stat).filter((stat) => daily.includes(stat));
  if (resetting.length > 0) {
    return { ...failed("daily"), daily: resetting };
  }

  const power: Term[] = [];
  const rates: [unknown, 1 | -1][] = [[ownRate, 1], ...children.map((c): [unknown, -1] => [c.stat_rate, -1])];
  for (const [rate, sign] of rates) {
    if (typeof rate !== "string" || !rate) {
      return { energy, power: null, energyReason: null, powerReason: "no_power" };
    }
    power.push([rate, sign]);
  }
  return { energy, power, energyReason: null, powerReason: null };
}

/**
 * The rest devices that have lost their purpose, in device order: the parent is
 * no electricity device any more (Home never goes) or nothing is left to
 * subtract from the parent.
 */
export function staleRests(prefs: RestPrefs, rests: readonly string[]): string[] {
  const devices = prefs.device_consumption ?? [];
  const stale: string[] = [];
  const seen = new Set<string>();
  for (const device of devices) {
    const stat = device.stat_consumption;
    if (!rests.includes(stat) || seen.has(stat)) {
      continue;
    }
    seen.add(stat);
    if (!restChildren(devices, restParent(device), rests)?.length) {
      stale.push(stat);
    }
  }
  return stale;
}

/**
 * The rest that counts for each parent (parent → rest): the first in `rests`
 * order. Later rest devices of the same parent are ignored, so nothing is
 * counted twice.
 */
export function countingRests(prefs: RestPrefs, rests: readonly string[]): Map<string, string> {
  const parents = new Map<string, string>();
  for (const device of prefs.device_consumption ?? []) {
    if (!parents.has(device.stat_consumption)) {
      parents.set(device.stat_consumption, restParent(device));
    }
  }
  const counting = new Map<string, string>();
  for (const stat of rests) {
    const parent = parents.get(stat);
    if (parent !== undefined && !counting.has(parent)) {
      counting.set(parent, stat);
    }
  }
  return counting;
}
