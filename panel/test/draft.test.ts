import { describe, expect, it } from "vitest";

import {
  applyChanges,
  applyDraft,
  applySourceChanges,
  replaceChanges,
  buildTree,
  changeKind,
  countedTwice,
  coverage,
  devicesAbove,
  followPlaces,
  flowInLitresPerMinute,
  NEW_GRID,
  NEW_WATER,
  canMove,
  displayName,
  ambiguousDevices,
  homeNow,
  isBatteryDirection,
  mixedUnitParents,
  moveTargets,
  parsePowerConfig,
  tabKind,
  kindField,
  powerInWatts,
  powerStats,
  rateValue,
  sourceKind,
  sourceNow,
  sourcePower,
  sourceRows,
  subtree,
  suggestionsFor,
  type TreeNode,
  untracked,
  untrackedMissing,
  homeUntracked,
  walk,
  countingRests,
  HOME_REST,
  restInputs,
  restParent,
  staleRests,
} from "../src/draft";
import type { Change, ChildPair, Device, HomeAssistant, Prefs, Source } from "../src/types";

function device(stat: string, parent?: string, extra: Partial<Device> = {}): Device {
  return {
    stat_consumption: stat,
    ...(parent ? { included_in_stat: parent } : {}),
    ...extra,
  };
}

function deep(): Device[] {
  return [
    device("main", undefined, { name: "Main", stat_rate: "sensor.main_power" }),
    device("kitchen", "main"),
    device("coffee", "kitchen"),
    device("grinder", "coffee", { future: { keep: true } }),
    device("office", "main"),
    device("garage"),
  ];
}

type Shape = [string, Shape[]];
function shape(nodes: TreeNode[]): Shape[] {
  return nodes.map((node) => [node.stat, shape(node.children)]);
}

describe("buildTree", () => {
  it("nests in configuration order", () => {
    expect(shape(buildTree(deep()))).toEqual([
      [
        "main",
        [
          ["kitchen", [["coffee", [["grinder", []]]]]],
          ["office", []],
        ],
      ],
      ["garage", []],
    ]);
  });

  it("puts missing parents and cycles at the top", () => {
    const roots = buildTree([
      device("a", "b"),
      device("b", "a"),
      device("c", "a"),
      device("orphan", "gone"),
      device("a", "x"),
    ]);
    expect(shape(roots)).toEqual([
      ["a", [["c", []]]],
      ["b", []],
      ["orphan", []],
    ]);
    expect(roots.map((n) => n.problem)).toEqual(["cycle", "cycle", "missing_parent"]);
  });

  it("walks depth-first", () => {
    expect(walk(buildTree(deep())).map((n) => n.stat)).toEqual([
      "main",
      "kitchen",
      "coffee",
      "grinder",
      "office",
      "garage",
    ]);
  });
});

describe("applyChanges", () => {
  it("moves, adds, renames and removes like the backend", () => {
    const base = deep();
    const result = applyChanges(base, [
      { type: "move", stat: "grinder", parent: "garage" },
      { type: "add", stat: "tv", parent: "office", name: " TV ", stat_rate: "sensor.tv_power" },
      { type: "add", stat: "lamp", parent: null, name: "", stat_rate: null },
      { type: "rename", stat: "main", name: "  " },
      { type: "rename", stat: "office", name: "Office" },
      { type: "remove", stat: "kitchen" },
    ]);
    const byStat = Object.fromEntries(result.map((d) => [d.stat_consumption, d]));
    expect(byStat.grinder).toEqual(device("grinder", "garage", { future: { keep: true } }));
    expect(byStat.tv).toEqual({
      stat_consumption: "tv",
      stat_rate: "sensor.tv_power",
      name: "TV",
      included_in_stat: "office",
    });
    expect(byStat.lamp).toEqual({ stat_consumption: "lamp" });
    expect(byStat.main.name).toBeUndefined();
    expect(byStat.office.name).toBe("Office");
    expect(byStat.kitchen).toBeUndefined();
    expect(byStat.coffee.included_in_stat).toBe("main");
    // The input is not modified.
    expect(base).toEqual(deep());
  });

  it("removing a top-level device makes its children top-level", () => {
    const result = applyChanges(deep(), [{ type: "remove", stat: "main" }]);
    expect(buildTree(result).map((n) => n.stat)).toEqual(["kitchen", "office", "garage"]);
  });

  it.each(["remove", "use_as_home_meter"] as const)(
    "does not let children inherit a missing parent (%s)",
    (type) => {
      const devices: Device[] = [
        { stat_consumption: "p", included_in_stat: "gone" },
        { stat_consumption: "c1", included_in_stat: "p" },
        { stat_consumption: "c2", included_in_stat: "p" },
      ];
      expect(applyChanges(devices, [{ type, stat: "p" }])).toEqual([
        { stat_consumption: "c1" },
        { stat_consumption: "c2" },
      ]);
    },
  );

  it("does not make a child its own parent when removing a device in an old loop", () => {
    const devices: Device[] = [
      { stat_consumption: "a", included_in_stat: "b" },
      { stat_consumption: "b", included_in_stat: "a" },
    ];
    expect(applyChanges(devices, [{ type: "remove", stat: "a" }])).toEqual([{ stat_consumption: "b" }]);
  });

  it("leaves devices alone on source changes", () => {
    const result = applyChanges(deep(), [
      { type: "unassign_source", stat: "main" },
      { type: "assign_source", role: "import", stat: "main" },
    ]);
    expect(result).toEqual(deep());
  });

  it("applies each change to its own list", () => {
    const water = [device("house"), device("tap", "house")];
    const changes = [
      { type: "remove", stat: "tap", kind: "water" },
      { type: "add", stat: "shower", parent: "house", kind: "water" },
      { type: "rename", stat: "main", name: "Main board", kind: "electricity" },
      { type: "remove", stat: "garage" },
    ] as const;
    expect(applyChanges(water, [...changes], "water")).toEqual([
      device("house"),
      device("shower", "house"),
    ]);
    const electricity = applyChanges(deep(), [...changes]);
    expect(electricity.map((d) => d.stat_consumption)).not.toContain("garage");
    expect(electricity[0].name).toBe("Main board");
    expect(changeKind(changes[0])).toBe("water");
    expect(changeKind(changes[3])).toBe("electricity");
    expect(changeKind({ type: "unassign_source", stat: "x" })).toBeNull();
  });

  it("sets and clears a device's power sensor", () => {
    const base = [{ stat_consumption: "a", x_unknown: 1 }];
    const set = applyChanges(base, [{ type: "set_rate", stat: "a", stat_rate: "sensor.a_power" }]);
    expect(set[0]).toEqual({ stat_consumption: "a", x_unknown: 1, stat_rate: "sensor.a_power" });
    const cleared = applyChanges(set, [{ type: "set_rate", stat: "a", stat_rate: null }]);
    expect(cleared[0]).toEqual({ stat_consumption: "a", x_unknown: 1 });
  });

  it("skips set_rate for an unknown device", () => {
    expect(applyChanges([], [{ type: "set_rate", stat: "x", stat_rate: null }])).toEqual([]);
  });

  it("sets the power sensor in the water list only", () => {
    const change = { type: "set_rate", stat: "a", stat_rate: "sensor.a_flow", kind: "water" } as const;
    expect(applyChanges([{ stat_consumption: "a" }], [change], "water")).toEqual([
      { stat_consumption: "a", stat_rate: "sensor.a_flow" },
    ]);
    expect(applyChanges([{ stat_consumption: "a" }], [change])).toEqual([{ stat_consumption: "a" }]);
  });

  it("sets the flow sensor in the gas list only", () => {
    const change = { type: "set_rate", stat: "a", stat_rate: "sensor.a_flow", kind: "gas" } as const;
    expect(applyChanges([{ stat_consumption: "a" }], [change], "gas")).toEqual([
      { stat_consumption: "a", stat_rate: "sensor.a_flow" },
    ]);
    expect(applyChanges([{ stat_consumption: "a" }], [change], "water")).toEqual([{ stat_consumption: "a" }]);
    expect(applyChanges([{ stat_consumption: "a" }], [change])).toEqual([{ stat_consumption: "a" }]);
  });

  it("skips changes that do not fit", () => {
    const result = applyChanges(deep(), [
      { type: "add", stat: "main" },
      { type: "move", stat: "unknown", parent: null },
      { type: "remove", stat: "unknown" },
    ]);
    expect(result).toEqual(deep());
  });
});

describe("replaceChanges", () => {
  it("replaceChanges keeps place, children, group and user name", () => {
    const devices: Device[] = [
      { stat_consumption: "p" },
      { stat_consumption: "old", included_in_stat: "p", name: "F11", stat_rate: "old_w" },
      { stat_consumption: "c1", included_in_stat: "old" },
    ];
    const changes = replaceChanges(devices, "g1", "old", "new", { kind: "electricity", newRate: "new_w" });
    const out = applyDraft(devices, [], changes).devices;
    expect(out.find((d) => d.stat_consumption === "new")).toEqual({
      stat_consumption: "new",
      included_in_stat: "p",
      name: "F11",
      stat_rate: "new_w",
    });
    expect(out.find((d) => d.stat_consumption === "c1")?.included_in_stat).toBe("new");
    expect(out.some((d) => d.stat_consumption === "old")).toBe(false);
    expect(changes.some((c) => c.type === "set_group")).toBe(true);
  });

  it("replaceChanges without user name keeps the new meter's own name", () => {
    const devices: Device[] = [{ stat_consumption: "old", stat_rate: "old_w" }];
    const changes = replaceChanges(devices, null, "old", "new", { kind: "electricity" });
    // No name and no power sensor of the old meter; no group.
    expect(changes).toEqual([
      { type: "add", stat: "new", parent: null },
      { type: "remove", stat: "old" },
    ]);
    expect(applyDraft(devices, [], changes).devices).toEqual([{ stat_consumption: "new" }]);
  });

  it("returns add, set_group, one move per child and remove, in this order", () => {
    const changes = replaceChanges(deep(), "g1", "kitchen", "new", { kind: "electricity", newRate: null });
    expect(changes).toEqual([
      { type: "add", stat: "new", parent: "main" },
      { type: "set_group", stat: "new", group: "g1" },
      { type: "move", stat: "coffee", parent: "new" },
      { type: "remove", stat: "kitchen" },
    ]);
    const out = applyChanges(deep(), changes);
    expect(out.find((d) => d.stat_consumption === "coffee")?.included_in_stat).toBe("new");
    // The grandchild stays below its own parent.
    expect(out.find((d) => d.stat_consumption === "grinder")?.included_in_stat).toBe("coffee");
  });

  it("names the water list", () => {
    const devices: Device[] = [{ stat_consumption: "tap", name: "Tap" }, { stat_consumption: "hose", included_in_stat: "tap" }];
    const changes = replaceChanges(devices, null, "tap", "meter", { kind: "water", newRate: "meter_flow" });
    expect(changes).toEqual([
      { type: "add", stat: "meter", parent: null, name: "Tap", stat_rate: "meter_flow", kind: "water" },
      { type: "move", stat: "hose", parent: "meter", kind: "water" },
      { type: "remove", stat: "tap", kind: "water" },
    ]);
    expect(applyChanges(devices, changes, "water")).toEqual([
      { stat_consumption: "hose", included_in_stat: "meter" },
      { stat_consumption: "meter", name: "Tap", stat_rate: "meter_flow" },
    ]);
  });

  it("names the gas list", () => {
    const devices: Device[] = [{ stat_consumption: "boiler", name: "Boiler" }, { stat_consumption: "stove", included_in_stat: "boiler" }];
    const changes = replaceChanges(devices, "g1", "boiler", "meter", { kind: "gas", newRate: "meter_flow" });
    expect(changes).toEqual([
      { type: "add", stat: "meter", parent: null, name: "Boiler", stat_rate: "meter_flow", kind: "gas" },
      { type: "set_group", stat: "meter", group: "g1", kind: "gas" },
      { type: "move", stat: "stove", parent: "meter", kind: "gas" },
      { type: "remove", stat: "boiler", kind: "gas" },
    ]);
    expect(applyChanges(devices, changes, "gas")).toEqual([
      { stat_consumption: "stove", included_in_stat: "meter" },
      { stat_consumption: "meter", name: "Boiler", stat_rate: "meter_flow" },
    ]);
    // The electricity list is not touched.
    expect(applyChanges(devices, changes)).toEqual(devices);
  });

  it("gives nothing for an unknown device or the same meter", () => {
    expect(replaceChanges(deep(), null, "unknown", "new", { kind: "electricity" })).toEqual([]);
    expect(replaceChanges(deep(), null, "kitchen", "kitchen", { kind: "electricity" })).toEqual([]);
  });
});

describe("followPlaces", () => {
  it("moves a place to the device that stands in for its meter", () => {
    const standsIn = new Map([["g1", "panel"], ["g2", "g1"], ["loop", "pool"], ["pool", "loop"]]);
    const places = { a: "panel", b: "shop", c: "home", d: "g1" };
    const follow = (...stats: string[]) => followPlaces(stats.map((stat_consumption) => ({ stat_consumption })), places, standsIn);
    expect(follow("panel", "shop")).toEqual(places);
    expect(follow("loop", "g2", "shop")).toEqual({ a: "g2", b: "shop", c: "home", d: "g2" });
    // Undone: the panel is back, and its solar with it.
    expect(follow("g1", "shop").a).toBe("g1");
    expect(follow()).toEqual(places);
  });
});

describe("devicesAbove", () => {
  it("lists the devices a device is included in, the nearest first; a loop ends", () => {
    const devices = [
      { stat_consumption: "top" },
      { stat_consumption: "main", included_in_stat: "top" },
      { stat_consumption: "shop", included_in_stat: "main" },
      { stat_consumption: "lost", included_in_stat: "gone" },
      { stat_consumption: "x", included_in_stat: "y" },
      { stat_consumption: "y", included_in_stat: "x" },
    ];
    expect(devicesAbove(devices, "shop")).toEqual(["main", "top"]);
    expect(devicesAbove(devices, "top")).toEqual([]);
    expect(devicesAbove(devices, "lost")).toEqual([]);
    expect(devicesAbove(devices, "unknown")).toEqual([]);
    expect(devicesAbove(devices, "x")).toEqual(["y"]);
  });
});

describe("moving", () => {
  it("knows a device's subtree", () => {
    expect([...subtree(deep(), "kitchen")].sort()).toEqual(["coffee", "grinder", "kitchen"]);
  });

  it("refuses the own subtree and no-ops", () => {
    const devices = deep();
    expect(canMove(devices, "kitchen", "grinder")).toBe(false);
    expect(canMove(devices, "kitchen", "kitchen")).toBe(false);
    expect(canMove(devices, "kitchen", "main")).toBe(false); // already there
    expect(canMove(devices, "kitchen", null)).toBe(true);
    expect(canMove(devices, "garage", null)).toBe(false);
    expect(canMove(devices, "unknown", null)).toBe(false);
    expect(moveTargets(devices, "kitchen")).toEqual(["office", "garage"]);
  });
});

describe("names and power", () => {
  it("prefers the own name, then the entity name", () => {
    const stats = {
      kitchen: { name: "Kitchen meter" },
    } as unknown as Parameters<typeof displayName>[2];
    expect(displayName("main", deep(), stats)).toBe("Main");
    expect(displayName("kitchen", deep(), stats)).toBe("Kitchen meter");
    expect(displayName("garage", deep(), stats)).toBe("garage");
  });

  it("converts power to W", () => {
    const hass = {
      states: {
        "sensor.w": { entity_id: "sensor.w", state: "50", attributes: { unit_of_measurement: "W" } },
        "sensor.kw": { entity_id: "sensor.kw", state: "1.5", attributes: { unit_of_measurement: "kW" } },
        "sensor.none": { entity_id: "sensor.none", state: "7", attributes: {} },
        "sensor.na": { entity_id: "sensor.na", state: "unavailable", attributes: {} },
        "sensor.bad": { entity_id: "sensor.bad", state: "1", attributes: { unit_of_measurement: "A" } },
      },
    } as unknown as HomeAssistant;
    expect(powerInWatts(hass, "sensor.w")).toBe(50);
    expect(powerInWatts(hass, "sensor.kw")).toBe(1500);
    expect(powerInWatts(hass, "sensor.none")).toBe(7);
    expect(powerInWatts(hass, "sensor.na")).toBeNull();
    expect(powerInWatts(hass, "sensor.bad")).toBeNull();
    expect(powerInWatts(hass, "sensor.missing")).toBeNull();
    expect(powerInWatts(hass, undefined)).toBeNull();
  });

  it("gives the power now of a source in the direction of its role", () => {
    const state = (value: string, unit = "W") => ({ entity_id: "x", state: value, attributes: { unit_of_measurement: unit } });
    const hass = {
      states: {
        "sensor.grid_in": state("300"),
        "sensor.grid_out": state("-1.2", "kW"),
        "sensor.battery": state("-500"),
        "sensor.solar": state("800"),
        "sensor.flow": state("6", "L/min"),
        "sensor.na": state("unavailable"),
      },
    } as unknown as HomeAssistant;
    // Home Assistant's sign: positive from the grid / discharging, negative to it / charging.
    expect(sourceNow(hass, { stat_rate: "sensor.grid_in" }, "import")).toBe(300);
    expect(sourceNow(hass, { stat_rate: "sensor.grid_in" }, "export")).toBe(0);
    expect(sourceNow(hass, { stat_rate: "sensor.grid_out" }, "import")).toBe(0);
    expect(sourceNow(hass, { stat_rate: "sensor.grid_out" }, "export")).toBe(1200);
    expect(sourceNow(hass, { stat_rate: "sensor.battery" }, "discharge")).toBe(0);
    expect(sourceNow(hass, { stat_rate: "sensor.battery" }, "charge")).toBe(500);
    expect(sourceNow(hass, { stat_rate: "sensor.solar" }, "production")).toBe(800);
    // An inverter reporting a little standby draw at night still produces nothing.
    expect(sourceNow(hass, { stat_rate: "sensor.battery" }, "production")).toBe(0);
    expect(sourceNow(hass, { stat_rate: "sensor.solar" }, "home")).toBe(800);
    expect(sourceNow(hass, { stat_rate: "sensor.flow" }, "water")).toBe(6);
    expect(sourceNow(hass, { stat_rate: "sensor.na" }, "import")).toBeNull();
    expect(sourceNow(hass, undefined, "production")).toBeNull();
    expect(sourceNow(hass, { stat_rate: "sensor.solar" }, "gas")).toBeNull();
    expect(sourceNow(hass, { stat_rate: "sensor.solar" }, "consumption")).toBeNull();
    // A sensor reporting "-0" shows 0, never "-0 W".
    const zero = { states: { "sensor.z": state("-0") } } as unknown as HomeAssistant;
    expect(Object.is(sourceNow(zero, { stat_rate: "sensor.z" }, "home"), 0)).toBe(true);
    expect(sourceNow(zero, { stat_rate: "sensor.z" }, "water")).toBeNull(); // W is no flow
  });

  it("knows gigawatts and terawatts", () => {
    const hass = {
      states: {
        "sensor.gw": { entity_id: "sensor.gw", state: "0.002", attributes: { unit_of_measurement: "GW" } },
        "sensor.tw": { entity_id: "sensor.tw", state: "0.000001", attributes: { unit_of_measurement: "TW" } },
      },
    } as unknown as HomeAssistant;
    expect(powerInWatts(hass, "sensor.gw")).toBeCloseTo(2_000_000);
    expect(powerInWatts(hass, "sensor.tw")).toBeCloseTo(1_000_000);
  });

  it("converts flow to L/min", () => {
    const state = (unit: string | undefined, value = "2") => ({
      entity_id: "x",
      state: value,
      attributes: unit ? { unit_of_measurement: unit } : {},
    });
    const hass = {
      states: {
        "sensor.lmin": state("L/min"),
        "sensor.m3h": state("m³/h", "0.6"),
        "sensor.gal": state("gal/min", "1"),
        "sensor.none": state(undefined),
        "sensor.bad": state("W"),
        "sensor.w": state("W", "50"),
      },
    } as unknown as HomeAssistant;
    expect(flowInLitresPerMinute(hass, "sensor.lmin")).toBe(2);
    expect(flowInLitresPerMinute(hass, "sensor.m3h")).toBeCloseTo(10);
    expect(flowInLitresPerMinute(hass, "sensor.gal")).toBeCloseTo(3.785);
    expect(flowInLitresPerMinute(hass, "sensor.none")).toBe(2);
    expect(flowInLitresPerMinute(hass, "sensor.bad")).toBeNull();
    expect(flowInLitresPerMinute(hass, undefined)).toBeNull();
    expect(rateValue(hass, "sensor.w", "electricity")).toBe(50);
    expect(rateValue(hass, "sensor.w", "water")).toBeNull();
    expect(rateValue(hass, "sensor.lmin", "water")).toBe(2);
    // Gas devices measure their flow like water.
    expect(rateValue(hass, "sensor.m3h", "gas")).toBeCloseTo(10);
    expect(rateValue(hass, "sensor.w", "gas")).toBeNull();
  });

  it("computes untracked consumption", () => {
    const roots = buildTree(deep());
    const values = new Map<string, number | null>([
      ["main", 50],
      ["kitchen", 30],
      ["coffee", 20],
      ["grinder", 5],
      ["office", 10],
    ]);
    expect(untracked(roots, values)).toEqual(
      new Map([
        ["main", 10],
        ["kitchen", 10],
        ["coffee", 15],
      ]),
    );
    // A child without a value measures nothing: its share is untracked.
    values.delete("office");
    values.set("coffee", null);
    expect(untracked(roots, values)).toEqual(
      new Map([
        ["main", 20],
        ["kitchen", 30],
        ["coffee", null],
      ]),
    );
  });

  it("lists the children without a value", () => {
    const roots = buildTree(deep());
    const values = new Map<string, number | null>([
      ["main", 50],
      ["kitchen", 30],
      ["coffee", 20],
      ["grinder", 5],
      ["office", 10],
    ]);
    expect(untrackedMissing(roots, values)).toEqual(new Map());
    values.delete("office");
    values.set("coffee", null);
    expect(untrackedMissing(roots, values)).toEqual(
      new Map([
        ["main", ["office"]],
        ["kitchen", ["coffee"]],
      ]),
    );
  });

  it("computes what no top-level device covers", () => {
    const roots = buildTree(deep());
    const values = new Map<string, number | null>([["main", 50]]);
    expect(homeUntracked(roots, values, 80)).toBe(30);
    expect(homeUntracked(roots, new Map(), 80)).toBe(80);
    expect(homeUntracked(roots, values, null)).toBeNull();
  });
});

describe("mixedUnitParents", () => {
  it("finds gas parents whose children count in another kind of unit", () => {
    const roots = buildTree([
      device("house_m3"),
      device("boiler_kwh", "house_m3"),
      device("stove_m3", "house_m3"),
      device("floor_kwh"),
      device("room_kwh", "floor_kwh"),
      device("unknown", "floor_kwh"),
    ]);
    const byEnergy: Record<string, boolean> = {
      house_m3: false,
      boiler_kwh: true,
      stove_m3: false,
      floor_kwh: true,
      room_kwh: true,
    };
    expect([...mixedUnitParents(roots, (stat) => byEnergy[stat] ?? null)]).toEqual(["house_m3"]);
  });
});

describe("battery measured per direction (HA 2026.12)", () => {
  const battery = {
    type: "battery",
    stat_energy_from_grid: "bat_from_grid",
    stat_energy_from_solar: "bat_from_solar",
    stat_energy_to_home: "bat_to_home",
    stat_energy_to_grid: "bat_to_grid",
    stat_rate: "net_power",
    power_config: { stat_rate_from_grid: "from_grid_power", stat_rate_to_home: "to_home_power" },
  } as unknown as Source;

  it("shows each direction with its own power sensor, in HA's order", () => {
    expect(sourceRows([battery]).map((r) => [r.role, r.stat, r.stat_rate])).toEqual([
      ["from_grid", "bat_from_grid", "from_grid_power"],
      ["from_solar", "bat_from_solar", undefined],
      ["to_home", "bat_to_home", "to_home_power"],
      ["to_grid", "bat_to_grid", undefined],
    ]);
    expect(powerStats(battery)).toEqual(["net_power", "from_grid_power", "to_home_power"]);
    expect(isBatteryDirection("to_home")).toBe(true);
    expect(isBatteryDirection("discharge")).toBe(false);
  });

  it("gives a direction's power now from its own sensor, never below 0", () => {
    const hass = {
      states: {
        from_grid_power: { entity_id: "from_grid_power", state: "300", attributes: { unit_of_measurement: "W" } },
        to_home_power: { entity_id: "to_home_power", state: "-5", attributes: { unit_of_measurement: "W" } },
      },
    } as unknown as HomeAssistant;
    const [fromGrid, , toHome] = sourceRows([battery]);
    expect(sourceNow(hass, fromGrid, "from_grid")).toBe(300);
    expect(sourceNow(hass, toHome, "to_home")).toBe(0);
  });

  it("is not changed by removing one of its meters", () => {
    const changed = applySourceChanges([battery], [{ type: "unassign_source", stat: "bat_to_home" }]);
    expect(changed).toEqual([battery]);
  });
});

describe("sourceRows", () => {
  it("lists one row per energy statistic", () => {
    expect(
      sourceRows([
        { type: "grid", stat_energy_from: "imp", stat_energy_to: "exp" },
        { type: "grid", stat_energy_from: null, stat_energy_to: "exp2" },
        { type: "solar", stat_energy_from: "pv", name: "Roof" },
        { type: "battery", stat_energy_from: "out", stat_energy_to: "in" },
        { type: "gas", stat_energy_from: "gas" },
        { type: "water", stat_energy_from: "water" },
        { type: "heat", stat_energy_from: "heat" },
      ]),
    ).toEqual([
      { type: "grid", role: "import", stat: "imp", name: undefined },
      { type: "grid", role: "export", stat: "exp", name: undefined },
      { type: "grid", role: "export", stat: "exp2", name: undefined },
      { type: "solar", role: "production", stat: "pv", name: "Roof" },
      { type: "battery", role: "discharge", stat: "out", name: undefined },
      { type: "battery", role: "charge", stat: "in", name: undefined },
      { type: "gas", role: "gas", stat: "gas", name: undefined },
      { type: "water", role: "water", stat: "water", name: undefined },
      { type: "heat", role: "consumption", stat: "heat", name: undefined },
    ]);
  });

  it("lists the sources of one tab", () => {
    const sources = [
      { type: "grid", stat_energy_from: "imp" },
      { type: "gas", stat_energy_from: "gas" },
      { type: "water", stat_energy_from: "water" },
    ];
    expect(sourceRows(sources, "water").map((r) => r.stat)).toEqual(["water"]);
    expect(sourceRows(sources, "electricity").map((r) => r.stat)).toEqual(["imp"]);
    expect(sourceRows(sources, "gas").map((r) => r.stat)).toEqual(["gas"]);
    expect(sourceKind(sources[2])).toBe("water");
    expect(sourceKind(sources[1])).toBe("gas");
    expect(sourceKind(sources[0])).toBe("electricity");
  });
});

describe("applySourceChanges", () => {
  const grid = {
    type: "grid",
    stat_energy_from: "imp",
    stat_energy_to: null,
    number_energy_price: 0.3,
    power_config: { stat_rate: "p" },
  };

  it("replaces grid meters and keeps prices", () => {
    const result = applySourceChanges(
      [grid],
      [
        { type: "assign_source", role: "import", stat: "imp2" },
        { type: "assign_source", role: "export", stat: "exp" },
      ],
    );
    expect(result).toEqual([{ ...grid, stat_energy_from: "imp2", stat_energy_to: "exp" }]);
    expect(grid.stat_energy_from).toBe("imp");
  });

  it("creates a grid without costs and adds solar and battery", () => {
    const result = applySourceChanges(
      [],
      [
        { type: "assign_source", role: "export", stat: "exp" },
        { type: "assign_source", role: "production", stat: "pv" },
        { type: "assign_source", role: "battery", stat: "out", stat_to: "in" },
        { type: "assign_source", role: "battery", stat: "lonely" },
      ],
    );
    expect(result).toEqual([
      { ...NEW_GRID, stat_energy_to: "exp" },
      { type: "solar", stat_energy_from: "pv", config_entry_solar_forecast: null },
      { type: "battery", stat_energy_from: "out", stat_energy_to: "in" },
    ]);
    expect(NEW_GRID.stat_energy_to).toBeNull();
  });

  it("removes meters and empty sources", () => {
    const sources = [
      { ...grid, stat_energy_to: "exp" },
      { type: "grid", stat_energy_from: "imp2", stat_energy_to: null },
      { type: "solar", stat_energy_from: "pv" },
    ];
    const result = applySourceChanges(sources, [
      { type: "unassign_source", stat: "imp" },
      { type: "unassign_source", stat: "imp2" },
      { type: "unassign_source", stat: "pv" },
      { type: "unassign_source", stat: "unknown" },
    ]);
    expect(result).toEqual([{ ...grid, stat_energy_from: null, stat_energy_to: "exp" }]);
  });

  it("replaces the meter of the given grid connection", () => {
    const second = { type: "grid", stat_energy_from: "b", number_energy_price: 0.2 };
    const result = applySourceChanges(
      [grid, second],
      [
        { type: "assign_source", role: "import", stat: "c", replace: "b" },
        { type: "assign_source", role: "export", stat: "d", replace: "nope" },
      ],
    );
    expect(result).toEqual([grid, { ...second, stat_energy_from: "c" }]);
  });

  it("adds, replaces and removes gas meters", () => {
    const gas = { type: "gas", stat_energy_from: "g1", number_energy_price: 1.2 };
    const water = { type: "water", stat_energy_from: "w" };
    const result = applySourceChanges(
      [gas, water],
      [
        { type: "assign_source", role: "gas", stat: "g2", replace: "g1" },
        // A water meter is no gas meter: nothing to replace.
        { type: "assign_source", role: "gas", stat: "g3", replace: "w" },
        { type: "assign_source", role: "gas", stat: "g4" },
      ],
    );
    expect(result).toEqual([
      { type: "gas", stat_energy_from: "g2", number_energy_price: 1.2 },
      water,
      { ...NEW_WATER, type: "gas", stat_energy_from: "g4" },
    ]);
    expect(applySourceChanges(result, [{ type: "unassign_source", stat: "g2" }])).toEqual(result.slice(1));
  });

  it("adds, replaces and removes water meters", () => {
    const water = { type: "water", stat_energy_from: "w1", number_energy_price: 2 };
    const result = applySourceChanges(
      [water],
      [
        { type: "assign_source", role: "water", stat: "w2", replace: "w1" },
        { type: "assign_source", role: "water", stat: "w3", replace: "nope" },
        { type: "assign_source", role: "water", stat: "w4" },
      ],
    );
    expect(result).toEqual([
      { ...water, stat_energy_from: "w2" },
      { ...NEW_WATER, stat_energy_from: "w4" },
    ]);
    expect(NEW_WATER.stat_energy_from).toBeNull();
    expect(applySourceChanges(result, [{ type: "unassign_source", stat: "w4" }])).toEqual([
      { ...water, stat_energy_from: "w2" },
    ]);
  });

  it("ignores device changes", () => {
    expect(applySourceChanges([grid], [{ type: "remove", stat: "x" }])).toEqual([grid]);
  });
});

describe("home meter", () => {
  const HOME = { type: "home", stat_energy_to: "main", stat_rate: "main_power", name: "Main", x: 1 };

  it("is a source row of electricity", () => {
    expect(sourceRows([HOME])).toEqual([{ type: "home", role: "home", stat: "main", name: "Main", stat_rate: "main_power" }]);
    expect(sourceRows([HOME], "water")).toEqual([]);
  });

  it("is assigned, replaced and removed", () => {
    expect(applySourceChanges([], [{ type: "assign_source", role: "home", stat: "a" }])).toEqual([
      { type: "home", stat_energy_to: "a" },
    ]);
    expect(applySourceChanges([HOME], [{ type: "assign_source", role: "home", stat: "b" }])).toEqual([
      { ...HOME, stat_energy_to: "b" },
    ]);
    expect(applySourceChanges([HOME], [{ type: "unassign_source", stat: "main" }])).toEqual([]);
  });

  it("can be made from a device, whose children move up", () => {
    const devices = [
      { stat_consumption: "main", stat_rate: "main_power" },
      { stat_consumption: "kitchen", included_in_stat: "main" },
    ];
    const change = { type: "use_as_home_meter" as const, stat: "main" };
    expect(changeKind(change)).toBe("electricity");
    expect(applyChanges(devices, [change])).toEqual([{ stat_consumption: "kitchen" }]);
    expect(applyChanges(devices, [change], "water")).toEqual(devices);
    expect(applySourceChanges([], [change], devices)).toEqual([
      { type: "home", stat_energy_to: "main", stat_rate: "main_power" },
    ]);
    // There is only one home meter.
    expect(applySourceChanges([HOME], [change], devices)).toEqual([HOME]);
  });

  it("gives the power of Home now", () => {
    const hass = { states: { main_power: { entity_id: "main_power", state: "1.5", attributes: { unit_of_measurement: "kW" } } } };
    expect(homeNow(hass as never, [HOME])).toBe(1500);
    expect(homeNow(hass as never, [{ type: "home", stat_energy_to: "main" }])).toBeNull();
    expect(homeNow(hass as never, [])).toBeNull();
  });
});

describe("home meter from a named device", () => {
  it("keeps the device's name", () => {
    const devices = [{ stat_consumption: "main", stat_rate: "main_power", name: "Main panel" }];
    expect(applySourceChanges([], [{ type: "use_as_home_meter", stat: "main" }], devices)).toEqual([
      { type: "home", stat_energy_to: "main", stat_rate: "main_power", name: "Main panel" },
    ]);
  });
});

describe("device names like Home Assistant", () => {
  it("prefers the device's own name, then the energy name, then the statistic's name", () => {
    const stats = {
      a: { name: "A energy", energy_name: "Office hub A" },
      b: { name: "B energy", energy_name: null },
    } as never;
    expect(displayName("a", [{ stat_consumption: "a", name: "Mine" }], stats)).toBe("Mine");
    expect(displayName("a", [{ stat_consumption: "a" }], stats)).toBe("Office hub A");
    expect(displayName("b", [{ stat_consumption: "b" }], stats)).toBe("B energy");
    expect(displayName("c", [], stats)).toBe("c");
  });

  it("adds the entity part where devices of one list share a name, as HA 2026.11.2 does", () => {
    const stats = {
      ch1: { name: "x", energy_name: "Pro EM", energy_entity_name: "Pro EM Channel 1" },
      ch2: { name: "y", energy_name: "Pro EM", energy_entity_name: "Pro EM Channel 2" },
      own: { name: "z", energy_name: "Pro EM", energy_entity_name: "Pro EM Channel 3" },
      lamp: { name: "Lamp energy", energy_name: "Lamp", energy_entity_name: "Lamp energy" },
      old: { name: "w", energy_name: "Pro EM", energy_entity_name: null },
    } as never;
    const list = [{ stat_consumption: "ch1" }, { stat_consumption: "ch2" }, { stat_consumption: "lamp" }];
    expect([...ambiguousDevices(list, stats)].sort()).toEqual(["ch1", "ch2"]);
    const ambiguous = ambiguousDevices(list, stats);
    expect(displayName("ch1", list, stats, ambiguous)).toBe("Pro EM Channel 1");
    expect(displayName("lamp", list, stats, ambiguous)).toBe("Lamp");
    // A user-set name counts, but keeps its name.
    const named = [{ stat_consumption: "own", name: "Pro EM" }, { stat_consumption: "ch1" }];
    expect([...ambiguousDevices(named, stats)]).toEqual(["ch1"]);
    // Without the entity name (HA before 2026.11.2) nothing collides.
    expect(ambiguousDevices([{ stat_consumption: "old" }, { stat_consumption: "ch1" }], stats).size).toBe(0);
  });

  it("adds the entity part only where it tells devices apart, as HA 2026.12 does", () => {
    const stats = {
      hall: { name: "a", energy_name: "Ceiling light", energy_entity_name: "Ceiling light Energy" },
      stairs: { name: "b", energy_name: "Ceiling light", energy_entity_name: "Ceiling light Energy" },
      total: { name: "c", energy_name: "Ceiling light", energy_entity_name: "Ceiling light Total energy" },
    } as never;
    const two = [{ stat_consumption: "hall" }, { stat_consumption: "stairs" }];
    expect(ambiguousDevices(two, stats, true).size).toBe(0);
    expect([...ambiguousDevices(two, stats)].sort()).toEqual(["hall", "stairs"]);
    const three = [...two, { stat_consumption: "total" }];
    expect([...ambiguousDevices(three, stats, true)].sort()).toEqual(["hall", "stairs", "total"]);
    const named = [...two, { stat_consumption: "total", name: "Ceiling light" }];
    expect([...ambiguousDevices(named, stats, true)].sort()).toEqual(["hall", "stairs"]);
  });
});

describe("suggestionsFor", () => {
  const devices: Device[] = [
    { stat_consumption: "sensor.strip" },
    { stat_consumption: "sensor.mid", included_in_stat: "sensor.strip" },
    { stat_consumption: "sensor.o1" },
    { stat_consumption: "sensor.o2", included_in_stat: "sensor.mid" },
  ];
  const pair = (stat: string, parent: string, kind: ChildPair["kind"] = "electricity"): ChildPair => ({
    kind,
    stat,
    parent,
  });

  it("keeps a valid pair", () => {
    expect(suggestionsFor(devices, [pair("sensor.o1", "sensor.strip")], [], "electricity")).toEqual([
      pair("sensor.o1", "sensor.strip"),
    ]);
  });

  it("drops ignored", () => {
    const p = pair("sensor.o1", "sensor.strip");
    expect(suggestionsFor(devices, [p], [{ ...p }], "electricity")).toEqual([]);
  });

  it("drops already below parent (also via an intermediate device)", () => {
    expect(suggestionsFor(devices, [pair("sensor.mid", "sensor.strip")], [], "electricity")).toEqual([]);
    expect(suggestionsFor(devices, [pair("sensor.o2", "sensor.strip")], [], "electricity")).toEqual([]);
  });

  it("drops cycles", () => {
    expect(suggestionsFor(devices, [pair("sensor.strip", "sensor.o2")], [], "electricity")).toEqual([]);
  });

  it("drops other kind and unknown devices", () => {
    expect(suggestionsFor(devices, [pair("sensor.o1", "sensor.strip", "water")], [], "electricity")).toEqual([]);
    expect(suggestionsFor(devices, [pair("sensor.gone", "sensor.strip")], [], "electricity")).toEqual([]);
    expect(suggestionsFor(devices, [pair("sensor.o1", "sensor.gone")], [], "electricity")).toEqual([]);
  });
});

describe("coverage", () => {
  it("is the share of the home the top-level devices cover", () => {
    expect(coverage(10, [2, 3])).toBe(0.5);
    expect(coverage(10, [])).toBe(0);
    expect(coverage(10, [8, 4])).toBe(1.2);
  });

  it("counts a device without a value as covering nothing", () => {
    expect(coverage(10, [2, null])).toBe(0.2);
    expect(coverage(10, [null])).toBe(0);
  });

  it("has no value without a positive home", () => {
    expect(coverage(null, [1])).toBeNull();
    expect(coverage(0, [1])).toBeNull();
    expect(coverage(-2, [1])).toBeNull();
    // A meter that went backwards (reset, mixed statistics) gives no share.
    expect(coverage(10, [5, -1])).toBeNull();
  });
});

describe("removing a source like the backend", () => {
  const grid = { ...NEW_GRID, stat_energy_from: "meter", number_energy_price: 0.3, power_config: { stat_rate: "p" } };
  const home = { type: "home", stat_energy_to: "meter" };

  it("removes only the home meter when it shares the grid import", () => {
    expect(applySourceChanges([grid, home], [{ type: "unassign_source", stat: "meter", role: "home" }])).toEqual([grid]);
    expect(applySourceChanges([grid, home], [{ type: "unassign_source", stat: "meter", role: "import" }])).toEqual([
      { ...grid, stat_energy_from: null },
      home,
    ]);
  });

  it("prefers another source over the home meter without a role", () => {
    const bare = { ...NEW_GRID, stat_energy_from: "meter" };
    const once = applySourceChanges([home, bare], [{ type: "unassign_source", stat: "meter" }]);
    expect(once).toEqual([home]);
    expect(applySourceChanges(once, [{ type: "unassign_source", stat: "meter" }])).toEqual([]);
  });

  it("clears every key of a grid with the meter twice, or the key of the role", () => {
    const both = { ...NEW_GRID, stat_energy_from: "x", stat_energy_to: "x" };
    expect(applySourceChanges([both], [{ type: "unassign_source", stat: "x" }])).toEqual([]);
    expect(applySourceChanges([both], [{ type: "unassign_source", stat: "x", role: "export" }])).toEqual([
      { ...both, stat_energy_to: null },
    ]);
  });

  it("matches only the role given", () => {
    const sources = [
      { type: "solar", stat_energy_from: "s" },
      { type: "battery", stat_energy_from: "s", stat_energy_to: "s" },
    ];
    const types = (role: "production" | "discharge" | "charge" | "gas") =>
      applySourceChanges(sources, [{ type: "unassign_source", stat: "s", role }]).map((s) => s.type);
    expect(types("production")).toEqual(["battery"]);
    expect(types("discharge")).toEqual(["solar"]);
    expect(types("charge")).toEqual(["solar"]);
    expect(types("gas")).toEqual(["solar", "battery"]);
  });

  it("treats an empty power configuration as nothing left", () => {
    const exportOnly = { ...NEW_GRID, stat_energy_to: "exp", power_config: {} };
    expect(applySourceChanges([exportOnly], [{ type: "unassign_source", stat: "exp" }])).toEqual([]);
  });
});

describe("home meter from a device of the draft", () => {
  it("takes the power sensor of a device added earlier", () => {
    const changes: Change[] = [
      { type: "add", stat: "d0", stat_rate: "r" },
      { type: "use_as_home_meter", stat: "d0" },
    ];
    expect(applySourceChanges([], changes, [])).toEqual([{ type: "home", stat_energy_to: "d0", stat_rate: "r" }]);
  });

  it("takes the name a device got earlier", () => {
    const changes: Change[] = [
      { type: "rename", stat: "d0", name: "Main" },
      { type: "use_as_home_meter", stat: "d0" },
    ];
    expect(applySourceChanges([], changes, [{ stat_consumption: "d0" }])).toEqual([
      { type: "home", stat_energy_to: "d0", name: "Main" },
    ]);
  });

  it("skips an unknown device", () => {
    expect(applySourceChanges([], [{ type: "use_as_home_meter", stat: "new" }], [])).toEqual([]);
  });

  it("keeps the device when there is a home meter already", () => {
    const devices = [{ stat_consumption: "p" }, { stat_consumption: "c", included_in_stat: "p" }];
    const change: Change = { type: "use_as_home_meter", stat: "p" };
    expect(applyChanges(devices, [change], "electricity", [{ type: "home", stat_energy_to: "h" }])).toEqual(devices);
    // One assigned earlier in the draft counts too; one removed before does not.
    expect(applyChanges(devices, [{ type: "assign_source", role: "home", stat: "h" }, change])).toEqual(devices);
    const removed = applyChanges(
      devices,
      [{ type: "unassign_source", stat: "h", role: "home" }, change],
      "electricity",
      [{ type: "home", stat_energy_to: "h" }],
    );
    expect(removed).toEqual([{ stat_consumption: "c" }]);
  });
});

describe("set_source_rate", () => {
  const set = (sources: Source[], change: Record<string, unknown>) =>
    applySourceChanges(sources, [{ type: "set_source_rate", ...change } as Change]);

  it.each([
    [{ stat_rate: "sensor.grid_w" }],
    [{ stat_rate_inverted: "sensor.grid_w" }],
    [{ stat_rate_from: "sensor.imp_w", stat_rate_to: "sensor.exp_w" }],
  ])("writes %j as the power_config of a grid and drops stat_rate", (config) => {
    const grid = {
      type: "grid",
      stat_energy_from: "sensor.imp",
      stat_energy_to: "sensor.exp",
      stat_rate: "old",
      x: 1,
    };
    const out = set([grid], { stat: "sensor.imp", role: "import", power_config: config });
    expect(out[0].power_config).toEqual(config);
    expect(out[0]).not.toHaveProperty("stat_rate");
    expect(out[0].x).toBe(1);
  });

  it("clears grid and battery with power_config null or missing", () => {
    const sources = [
      { type: "grid", stat_energy_from: "sensor.imp", stat_energy_to: null, stat_rate: "old", power_config: { stat_rate: "old" } },
      { type: "battery", stat_energy_from: "sensor.dis", stat_energy_to: "sensor.chg", power_config: { stat_rate_inverted: "b" } },
    ];
    let out = set(sources, { stat: "sensor.imp", role: "import" });
    out = set(out, { stat: "sensor.chg", role: "charge", power_config: null });
    for (const source of out) {
      expect(source).not.toHaveProperty("power_config");
      expect(source).not.toHaveProperty("stat_rate");
    }
  });

  it("writes a battery's power_config", () => {
    const battery = { type: "battery", stat_energy_from: "sensor.dis", stat_energy_to: "sensor.chg" };
    const config = { stat_rate_from: "sensor.a", stat_rate_to: "sensor.b" };
    expect(set([battery], { stat: "sensor.dis", role: "discharge", power_config: config })[0].power_config).toEqual(config);
  });

  it.each([
    [{ type: "solar", stat_energy_from: "sensor.pv" }, "production"],
    [{ type: "gas", stat_energy_from: "sensor.pv" }, "gas"],
    [{ type: "water", stat_energy_from: "sensor.pv" }, "water"],
    [{ type: "home", stat_energy_to: "sensor.pv" }, "home"],
  ])("sets and clears stat_rate of %j, and skips a power_config", (source, role) => {
    const change = { stat: "sensor.pv", role };
    const withRate = set([{ ...source, x: 1 }], { ...change, stat_rate: "sensor.pv_w" });
    expect(withRate[0].stat_rate).toBe("sensor.pv_w");
    expect(withRate[0].x).toBe(1);
    expect(set(withRate, { ...change, stat_rate: null })[0]).not.toHaveProperty("stat_rate");
    expect(set(withRate, { ...change, power_config: { stat_rate: "sensor.pv_w" } })).toEqual(withRate);
  });

  it("picks the grid or the home meter by role when they share a statistic", () => {
    const sources = [
      { type: "home", stat_energy_to: "sensor.main" },
      { type: "grid", stat_energy_from: "sensor.main", stat_energy_to: null },
    ];
    const grid = set(sources, { stat: "sensor.main", role: "import", power_config: { stat_rate: "sensor.g" } });
    expect(grid[0]).not.toHaveProperty("stat_rate");
    expect(grid[1].power_config).toEqual({ stat_rate: "sensor.g" });
    const home = set(sources, { stat: "sensor.main", role: "home", stat_rate: "sensor.h" });
    expect(home[0].stat_rate).toBe("sensor.h");
    expect(home[1]).not.toHaveProperty("power_config");
  });

  it.each([
    [{ stat_rate: "sensor.w" }],
    [{ power_config: {} }],
    [{ power_config: { stat_rate: "a", stat_rate_inverted: "b" } }],
    [{ power_config: { stat_rate_from: "a" } }],
    [{ power_config: { stat_rate: "" } }],
    [{ power_config: { other: "a" } }],
  ])("skips an invalid grid change %j", (extra) => {
    const sources = [{ type: "grid", stat_energy_from: "sensor.imp", stat_energy_to: null }];
    expect(set(sources, { stat: "sensor.imp", role: "import", ...extra })).toEqual(sources);
  });

  it("skips an unknown source or role", () => {
    const sources = [{ type: "grid", stat_energy_from: "sensor.imp", stat_energy_to: null }];
    expect(set(sources, { stat: "sensor.gone", role: "import", power_config: null })).toEqual(sources);
    expect(set(sources, { stat: "sensor.imp", role: "export", power_config: null })).toEqual(sources);
  });

  it("is a source change, not a device change", () => {
    expect(changeKind({ type: "set_source_rate", stat: "x", role: "import" })).toBeNull();
  });
});

describe("sourcePower", () => {
  const hass = {
    states: {
      "sensor.a": { entity_id: "x", state: "500", attributes: { unit_of_measurement: "W" } },
      "sensor.from": { entity_id: "x", state: "300", attributes: { unit_of_measurement: "W" } },
      "sensor.to": { entity_id: "x", state: "100", attributes: { unit_of_measurement: "W" } },
      "sensor.zero": { entity_id: "x", state: "0", attributes: { unit_of_measurement: "W" } },
      "sensor.na": { entity_id: "x", state: "unavailable", attributes: {} },
      "sensor.derived": { entity_id: "x", state: "42", attributes: { unit_of_measurement: "W" } },
    },
  } as unknown as HomeAssistant;

  it("reads stat_rate, or the config's single sensor", () => {
    expect(sourcePower(hass, { stat_rate: "sensor.a" })).toBe(500);
    expect(sourcePower(hass, { power_config: { stat_rate: "sensor.a" } })).toBe(500);
    expect(sourcePower(hass, {})).toBeNull();
  });

  it("negates an inverted sensor", () => {
    expect(sourcePower(hass, { power_config: { stat_rate_inverted: "sensor.a" } })).toBe(-500);
    expect(Object.is(sourcePower(hass, { power_config: { stat_rate_inverted: "sensor.zero" } }), 0)).toBe(true);
    expect(sourcePower(hass, { power_config: { stat_rate_inverted: "sensor.na" } })).toBeNull();
  });

  it("subtracts the to sensor from the from sensor", () => {
    expect(sourcePower(hass, { power_config: { stat_rate_from: "sensor.from", stat_rate_to: "sensor.to" } })).toBe(200);
    expect(sourcePower(hass, { power_config: { stat_rate_from: "sensor.from", stat_rate_to: "sensor.na" } })).toBeNull();
  });

  it("prefers the derived stat_rate", () => {
    expect(
      sourcePower(hass, { stat_rate: "sensor.derived", power_config: { stat_rate_inverted: "sensor.a" } }),
    ).toBe(42);
  });

  it("feeds sourceNow with the computed value", () => {
    const source = { power_config: { stat_rate_inverted: "sensor.a" } };
    expect(sourceNow(hass, source, "import")).toBe(0);
    expect(sourceNow(hass, source, "export")).toBe(500);
  });
});

describe("parsePowerConfig", () => {
  it("accepts HA's three shapes", () => {
    expect(parsePowerConfig({ stat_rate: "a" })).toEqual({ stat_rate: "a" });
    expect(parsePowerConfig({ stat_rate_inverted: "a" })).toEqual({ stat_rate_inverted: "a" });
    expect(parsePowerConfig({ stat_rate_from: "a", stat_rate_to: "b" })).toEqual({
      stat_rate_from: "a",
      stat_rate_to: "b",
    });
  });

  it("rejects foreign keys", () => {
    expect(parsePowerConfig({ stat_rate: "a", other: "b" })).toBeNull();
    expect(parsePowerConfig({ other: "b" })).toBeNull();
    expect(parsePowerConfig({ stat_rate_from: "a" })).toBeNull();
  });

  it("rejects anything that is not an object of non-empty strings", () => {
    expect(parsePowerConfig(null)).toBeNull();
    expect(parsePowerConfig("stat_rate")).toBeNull();
    expect(parsePowerConfig([])).toBeNull();
    expect(parsePowerConfig({})).toBeNull();
    expect(parsePowerConfig({ stat_rate: "" })).toBeNull();
    expect(parsePowerConfig({ stat_rate: 3 })).toBeNull();
  });

  it("drops an invalid power_config from the source rows", () => {
    const grid = { ...NEW_GRID, stat_energy_from: "m", power_config: { stat_rate: "p", other: "x" } };
    expect(sourceRows([grid as never])[0].power_config).toBeUndefined();
  });
});

describe("tabKind", () => {
  it("names the device list of a tab", () => {
    expect(tabKind("electricity")).toBe("electricity");
    expect(tabKind("water")).toBe("water");
    // Before Home Assistant 2026.12 gas has no devices: the gas tab shows none.
    expect(tabKind("gas")).toBe("electricity");
    expect(tabKind("gas", false)).toBe("electricity");
  });

  it("gives gas its own list where Home Assistant has gas devices", () => {
    expect(tabKind("gas", true)).toBe("gas");
    expect(tabKind("water", true)).toBe("water");
    expect(tabKind("electricity", true)).toBe("electricity");
  });

  it("names the list in a change except for electricity", () => {
    expect(kindField("electricity")).toEqual({});
    expect(kindField("water")).toEqual({ kind: "water" });
    expect(kindField("gas")).toEqual({ kind: "gas" });
  });
});

describe("countedTwice", () => {
  // The same examples as tests/test_hierarchy.py.
  const tree = (extra: Device[] = []) =>
    buildTree(
      [...deep(), ...extra].map((d) => ({
        ...d,
        stat_consumption: `sensor.${d.stat_consumption}`,
        ...(d.included_in_stat ? { included_in_stat: `sensor.${d.included_in_stat}` } : {}),
      })),
    );
  const counted = (nodes: TreeNode[], inputs: Record<string, string[]>) => {
    const issues = countedTwice(nodes, inputs);
    expect(issues.every((i) => i.code === "counted_twice" && i.severity === "warning")).toBe(true);
    return issues.map((i) => [i.stat, i.details.meter]);
  };

  it("counted_twice top level", () => {
    const roots = tree([device("sum")]);
    const inputs = { "sensor.sum": ["sensor.garage", "sensor.office"] };
    expect(counted(roots, inputs)).toEqual([
      ["sensor.office", "sensor.sum"],
      ["sensor.garage", "sensor.sum"],
    ]);
    expect(countedTwice(roots, inputs, "water")[0].kind).toBe("water");
  });

  it("counted_twice not below owner", () => {
    const roots = tree();
    expect(counted(roots, { "sensor.main": ["sensor.office", "sensor.grinder"] })).toEqual([]);
    // A meter holding itself is no second device.
    expect(counted(roots, { "sensor.garage": ["sensor.garage"] })).toEqual([]);
    // Office is next to the kitchen, not below it.
    expect(counted(roots, { "sensor.kitchen": ["sensor.office", "sensor.grinder"] })).toEqual([
      ["sensor.office", "sensor.kitchen"],
    ]);
  });

  it("counted_twice ignores subtracted", () => {
    // A subtracted meter is not in the inputs: gross = meter - returned + solar.
    const roots = buildTree([device("sensor.gross"), device("sensor.meter"), device("sensor.returned")]);
    const inputs = { "sensor.gross": ["sensor.meter", "sensor.solar"] };
    expect(counted(roots, inputs)).toEqual([["sensor.meter", "sensor.gross"]]);
  });
});

// The cases of the rest section of tests/test_hierarchy.py.
const HOME_METER: Source = {
  type: "home",
  stat_energy_to: "sensor.main_meter",
  stat_rate: "sensor.main_meter_power",
  name: "Main panel",
  future_field: { keep: true },
};

const SOURCES_FOR_HOME: Source[] = [
  { type: "grid", stat_energy_from: "sensor.imp", stat_energy_to: "sensor.exp" },
  { type: "solar", stat_energy_from: "sensor.pv" },
  { type: "battery", stat_energy_from: "sensor.out", stat_energy_to: "sensor.in" },
  { type: "gas", stat_energy_from: "sensor.gas" },
  { type: "water", stat_energy_from: "sensor.water" },
];

const DIRECTION_BATTERY: Source = {
  type: "battery",
  stat_energy_from_grid: "sensor.bat_from_grid",
  stat_energy_from_solar: "sensor.bat_from_solar",
  stat_energy_to_home: "sensor.bat_to_home",
  stat_energy_to_grid: "sensor.bat_to_grid",
  power_config: {
    stat_rate_from_grid: "sensor.bat_from_grid_power",
    stat_rate_to_home: "sensor.bat_to_home_power",
  },
  entity_capacity: "sensor.bat_capacity",
};

function restPrefs(devices: Device[], sources: Source[] = []): Prefs {
  return { energy_sources: sources, device_consumption: devices, device_consumption_water: [] };
}

function rate(stat: string, parent?: string, statRate?: string): Device {
  return device(stat, parent, statRate ? { stat_rate: statRate } : {});
}

describe("rest devices", () => {
  it("rest parent", () => {
    expect(HOME_REST).toBe("home");
    expect(restParent(device("r"))).toBe(HOME_REST);
    expect(restParent(device("r", "p"))).toBe("p");
    expect(restParent({ stat_consumption: "r", included_in_stat: null } as unknown as Device)).toBe(HOME_REST);
  });

  it("inputs of a device", () => {
    const data = restPrefs([rate("p", undefined, "p_w"), rate("a", "p", "a_w"), device("b", "p"), device("r", "p")]);
    const got = restInputs(data, "p", ["r"]);
    expect(got.energy).toEqual([
      ["p", 1],
      ["a", -1],
      ["b", -1],
    ]);
    expect(got.power).toBeNull();
    expect(got.powerReason).toBe("no_power");
    expect(got.energyReason).toBeNull();
  });

  it("inputs with power when all have one", () => {
    const data = restPrefs([
      rate("p", undefined, "p_w"),
      rate("a", "p", "a_w"),
      rate("b", "p", "b_w"),
      rate("r", "p", "r_w"),
    ]);
    const got = restInputs(data, "p", ["r"]);
    expect(got.power).toEqual([
      ["p_w", 1],
      ["a_w", -1],
      ["b_w", -1],
    ]);
    expect(got.powerReason).toBeNull();
    // The parent itself needs a power sensor too.
    delete data.device_consumption[0].stat_rate;
    expect(restInputs(data, "p", ["r"]).powerReason).toBe("no_power");
  });

  it("inputs of Home, calculated", () => {
    const data = restPrefs(
      [rate("t1", undefined, "t1_w"), device("t2"), device("c", "t1"), device("r")],
      SOURCES_FOR_HOME,
    );
    const got = restInputs(data, HOME_REST, ["r"]);
    expect(got.energy).toEqual([
      ["sensor.imp", 1],
      ["sensor.exp", -1],
      ["sensor.pv", 1],
      ["sensor.out", 1],
      ["sensor.in", -1],
      ["t1", -1],
      ["t2", -1],
    ]);
    // Without a home meter there is no power for Home.
    expect(got.power).toBeNull();
    expect(got.powerReason).toBe("no_power");
  });

  it("inputs of Home with a battery per direction", () => {
    const only = restPrefs([device("t"), device("r")], [DIRECTION_BATTERY]);
    // Without a grid import nothing can be calculated.
    expect(restInputs(only, HOME_REST, ["r"]).energyReason).toBe("no_home");
    const data = restPrefs([device("t"), device("r")], [{ type: "grid", stat_energy_from: "g" }, DIRECTION_BATTERY]);
    expect(restInputs(data, HOME_REST, ["r"]).energy).toEqual([
      ["g", 1],
      ["sensor.bat_from_grid", -1],
      ["sensor.bat_from_solar", -1],
      ["sensor.bat_to_home", 1],
      ["sensor.bat_to_grid", 1],
      ["t", -1],
    ]);
  });

  it("inputs of Home with a home meter", () => {
    const devices = [rate("t1", undefined, "t1_w"), rate("t2", undefined, "t2_w"), device("r")];
    const got = restInputs(restPrefs(devices, [HOME_METER, ...SOURCES_FOR_HOME]), HOME_REST, ["r"]);
    expect(got.energy).toEqual([
      ["sensor.main_meter", 1],
      ["t1", -1],
      ["t2", -1],
    ]);
    expect(got.power).toEqual([
      ["sensor.main_meter_power", 1],
      ["t1_w", -1],
      ["t2_w", -1],
    ]);
    // A home meter without a power sensor gives no power.
    const { stat_rate: _, ...noRate } = HOME_METER;
    const bare = restPrefs(devices, [noRate as Source, ...SOURCES_FOR_HOME]);
    expect(restInputs(bare, HOME_REST, ["r"]).powerReason).toBe("no_power");
  });

  it("inputs reasons", () => {
    const data = restPrefs([device("p"), device("a", "p"), device("r", "p")]);
    expect(restInputs(data, "gone", ["r"]).energyReason).toBe("no_parent");
    // A water device is no electricity device.
    const water: Prefs = {
      ...restPrefs([device("p"), device("r", "p")]),
      device_consumption_water: [device("w")],
    };
    expect(restInputs(water, "w", []).energyReason).toBe("no_parent");
    const onlyRest = restInputs(water, "p", ["r"]);
    expect(onlyRest).toEqual({ energy: null, power: null, energyReason: "no_children", powerReason: "no_children" });
    const external = restInputs(data, "p", ["r"], { external: ["a"] });
    expect([external.energy, external.energyReason]).toEqual([null, "external"]);
    expect(restInputs(data, "p", ["r"], { external: ["p"] }).energyReason).toBe("external");
    expect(restInputs(data, "p", ["r"], { external: ["x"] }).energyReason).toBeNull();
    const daily = restInputs(data, "p", ["r"], { daily: ["a"] });
    expect([daily.energy, daily.energyReason]).toEqual([null, "daily"]);
    // A rest is no child, so a daily rest does not matter.
    expect(restInputs(data, "p", ["r"], { daily: ["r"] }).energyReason).toBeNull();
    // External wins over daily.
    expect(restInputs(data, "p", ["r"], { external: ["p"], daily: ["a"] }).energyReason).toBe("external");
    // Home: nothing to calculate from.
    const home = restPrefs([device("t"), device("r")]);
    expect(restInputs(home, HOME_REST, ["r"]).energyReason).toBe("no_home");
    expect(restInputs(home, HOME_REST, ["r", "t"]).energyReason).toBe("no_children");
    const withHome = restPrefs(home.device_consumption, [HOME_METER]);
    expect(restInputs(withHome, HOME_REST, ["r"], { external: ["sensor.main_meter"] }).energyReason).toBe("external");
    expect(restInputs(withHome, HOME_REST, ["r"], { daily: ["t"] }).energyReason).toBe("daily");
  });

  it("inputs daily on any input", () => {
    // A parent, a home meter or a source resetting every day is as bad as a child.
    const data = restPrefs([device("p"), device("a", "p"), device("r", "p")]);
    const got = restInputs(data, "p", ["r"], { daily: ["p"] });
    expect([got.energy, got.energyReason]).toEqual([null, "daily"]);
    const calc = restPrefs([device("t"), device("r")], SOURCES_FOR_HOME);
    for (const stat of ["sensor.imp", "sensor.exp", "sensor.pv", "sensor.out", "sensor.in"]) {
      expect(restInputs(calc, HOME_REST, ["r"], { daily: [stat] }).energyReason).toBe("daily");
    }
    const meter = restPrefs([device("t"), device("r")], [HOME_METER, ...SOURCES_FOR_HOME]);
    expect(restInputs(meter, HOME_REST, ["r"], { daily: ["sensor.main_meter"] }).energyReason).toBe("daily");
    // With a home meter the sources are no input, so they do not matter.
    expect(restInputs(meter, HOME_REST, ["r"], { daily: ["sensor.pv"] }).energyReason).toBeNull();
  });

  it("names the daily meters, in the order of the formula, and no others", () => {
    const data = restPrefs([device("p"), device("a", "p"), device("b", "p")]);
    expect(restInputs(data, "p", [], { daily: ["b", "x", "p"] }).daily).toEqual(["p", "b"]);
    expect(restInputs(data, "p", [], { daily: ["x"] }).daily).toBeUndefined();
    expect(restInputs(data, "p", [], { external: ["a"], daily: ["b"] }).daily).toBeUndefined();
  });

  it("stale rests", () => {
    const devices = [
      device("p"),
      device("a", "p"),
      device("r_p", "p"),
      device("q"),
      device("r_q", "q"),
      device("r_gone", "gone"),
      device("r_home"),
    ];
    const rests = ["r_p", "r_q", "r_gone", "r_home"];
    // q is left with its rest only, "gone" is no device; Home has p and q.
    expect(staleRests(restPrefs(devices), rests)).toEqual(["r_q", "r_gone"]);
    // Home with nothing but rests is stale too.
    const only = [device("r_home"), device("r2_home")];
    expect(staleRests(restPrefs(only), ["r_home", "r2_home"])).toEqual(["r_home", "r2_home"]);
    // Rests that are not (or no longer) in the list are not reported.
    expect(staleRests(restPrefs(devices), ["missing"])).toEqual([]);
    expect(staleRests(restPrefs([]), ["r_home"])).toEqual([]);
  });

  it("counting rests: first wins", () => {
    const data = restPrefs([
      device("p"),
      device("r2", "p"),
      device("r1", "p"),
      device("h2"),
      device("h1"),
      device("q"),
      device("r_q", "q"),
    ]);
    expect(countingRests(data, ["r1", "r2", "h1", "h2", "r_q", "unknown"])).toEqual(
      new Map([
        ["p", "r1"],
        [HOME_REST, "h1"],
        ["q", "r_q"],
      ]),
    );
    expect(countingRests(data, [])).toEqual(new Map());
  });
});
