import { describe, expect, it } from "vitest";

import { applyDraft, replaceChanges } from "../src/draft";
import {
  restAuto,
  restBlocked,
  restCheck,
  restChildren,
  restInputStats,
  restOrigin,
  restPowerLost,
  restStats,
} from "../src/rest";
import type { Change, Device, StatInfo } from "../src/types";

const devices: Device[] = [
  { stat_consumption: "sensor.kitchen", stat_rate: "sensor.kitchen_power" },
  { stat_consumption: "sensor.oven", stat_rate: "sensor.oven_power", included_in_stat: "sensor.kitchen" },
  { stat_consumption: "sensor.kitchen_rest", included_in_stat: "sensor.kitchen" },
];
const prefs = {
  energy_sources: [{ type: "grid", stat_energy_from: "sensor.import" }],
  device_consumption: devices,
};
const none = (): StatInfo | undefined => undefined;

describe("restStats", () => {
  it("takes the saved rests and the recorded ones the draft holds", () => {
    const status = {
      "sensor.a": { parent: "home", power: null, problem: null },
      removed_outside: ["sensor.kitchen_rest", "sensor.gone"],
    };
    expect(restStats(status, devices)).toEqual(["sensor.a", "sensor.kitchen_rest"]);
    expect(restStats(undefined, devices)).toEqual([]);
    // Never saved ones are listed apart; they are rests of a draft, no statistic.
    const unsaved = { removed_outside: ["sensor.kitchen_rest"], unsaved: ["sensor.kitchen_rest"] };
    expect(restStats(unsaved, devices)).toEqual(["sensor.kitchen_rest"]);
    // An older backend without the list.
    expect(restStats({ "sensor.a": { parent: "home", power: null, problem: null } } as never, devices)).toEqual([
      "sensor.a",
    ]);
  });
});

describe("restCheck and restBlocked", () => {
  const rests = ["sensor.kitchen_rest"];

  it("subtracts the children that are no rest devices", () => {
    expect(restChildren(prefs, "sensor.kitchen", rests)).toEqual(["sensor.oven"]);
    // Home's subtracted sources (grid export, battery charge) are no devices.
    const home = {
      energy_sources: [{ type: "grid", stat_energy_from: "sensor.import", stat_energy_to: "sensor.export" }],
      device_consumption: devices,
    };
    expect(restChildren(home, "home", [])).toEqual(["sensor.kitchen"]);
    expect(restCheck(prefs, "sensor.kitchen", rests, none).power).toEqual([
      ["sensor.kitchen_power", 1],
      ["sensor.oven_power", -1],
    ]);
  });

  it("names the reason: exists first, then external, then daily", () => {
    expect(restBlocked(prefs, "sensor.kitchen", rests, none)).toBe("exists");
    expect(restBlocked(prefs, "sensor.kitchen", [], none)).toBeNull();
    const external = (stat: string) => (stat === "sensor.oven" ? ({ stat_type: "external" } as StatInfo) : undefined);
    expect(restBlocked(prefs, "sensor.kitchen", [], external)).toBe("external");
    const daily = (stat: string) => (stat === "sensor.oven" ? ({ daily_reset: true } as StatInfo) : undefined);
    expect(restBlocked(prefs, "sensor.kitchen", [], daily)).toBe("daily");
    // The dialog's own check wins over the last load.
    expect(restBlocked(prefs, "sensor.kitchen", [], daily, [])).toBeNull();
    expect(restBlocked(prefs, "sensor.kitchen", [], none, ["sensor.oven"])).toBe("daily");
    expect(restBlocked(prefs, "sensor.oven", [], none)).toBe("no_children");
  });

  it("knows a daily reset of any input, not only of a child", () => {
    // The parent's own meter resets every day.
    const parent = (stat: string) => (stat === "sensor.kitchen" ? ({ daily_reset: true } as StatInfo) : undefined);
    expect(restBlocked(prefs, "sensor.kitchen", [], parent)).toBe("daily");
    // Home without a home meter: a solar's daily yield.
    const home = {
      energy_sources: [
        { type: "grid", stat_energy_from: "sensor.import" },
        { type: "solar", stat_energy_from: "sensor.pv" },
      ],
      device_consumption: devices,
    };
    const pv = (stat: string) => (stat === "sensor.pv" ? ({ daily_reset: true } as StatInfo) : undefined);
    expect(restBlocked(home, "home", [], pv)).toBe("daily");
    // The dialog checks every input: the meters with a plus sign too.
    expect(restInputStats(home, "home", [])).toEqual(["sensor.import", "sensor.pv", "sensor.kitchen"]);
    expect(restInputStats(prefs, "sensor.kitchen", rests)).toEqual(["sensor.kitchen", "sensor.oven"]);
    expect(restBlocked(prefs, "sensor.kitchen", [], none, ["sensor.kitchen"])).toBe("daily");
    expect(restInputStats(prefs, "sensor.oven", [])).toEqual([]);
  });

  it("treats a statistic that is no entity as external and a power sensor that is none as no power", () => {
    const portal = { ...prefs, device_consumption: [devices[0], { ...devices[1], stat_consumption: "portal:oven" }] };
    expect(restBlocked(portal, "sensor.kitchen", [], none)).toBe("external");
    const odd = { ...prefs, device_consumption: [devices[0], { ...devices[1], stat_rate: "Oven power" }] };
    expect(restCheck(odd, "sensor.kitchen", [], none)).toMatchObject({ power: null, powerReason: "no_power" });
  });
});

describe("restOrigin and restAuto", () => {
  const rests = ["sensor.kitchen_rest"];
  const drafted = (changes: Change[]) => ({
    energy_sources: prefs.energy_sources,
    device_consumption: applyDraft(devices, [], changes).devices,
  });

  it("knows the parent a rest had before the draft", () => {
    expect(restOrigin("sensor.kitchen_rest", devices, [])).toBe("sensor.kitchen");
    // Added in this draft: the parent of its add.
    expect(restOrigin("sensor.new_rest", devices, [{ type: "add", stat: "sensor.new_rest", parent: "sensor.oven" }])).toBe(
      "sensor.oven",
    );
    expect(restOrigin("sensor.new_rest", devices, [{ type: "add", stat: "sensor.new_rest", parent: null }])).toBeNull();
    // A replace moves the rest to the new meter; the latest move wins.
    const moved: Extract<Change, { type: "move" }>[] = [
      { type: "move", stat: "sensor.kitchen_rest", parent: "sensor.kitchen2" },
    ];
    expect(restOrigin("sensor.kitchen_rest", devices, moved)).toBe("sensor.kitchen2");
    // Water and gas changes are not about it.
    expect(restOrigin("sensor.kitchen_rest", devices, [{ ...moved[0], kind: "water" }])).toBe("sensor.kitchen");
  });

  it("removes a rest whose parent left or that has nothing to count", () => {
    expect(restAuto(prefs, devices, [], rests)).toEqual({ changes: [], removed: [], power: [] });
    const gone: Change[] = [{ type: "remove", stat: "sensor.kitchen" }];
    expect(restAuto(drafted(gone), devices, gone, rests).removed).toEqual(["sensor.kitchen_rest"]);
    const empty: Change[] = [{ type: "remove", stat: "sensor.oven" }];
    expect(restAuto(drafted(empty), devices, empty, rests)).toEqual({
      changes: [{ type: "remove", stat: "sensor.kitchen_rest" }],
      removed: ["sensor.kitchen_rest"],
      power: [],
    });
  });

  it("keeps the rest of a replaced meter", () => {
    const replaced = replaceChanges(devices, null, "sensor.kitchen", "sensor.kitchen2", {
      kind: "electricity",
      newRate: "sensor.kitchen2_power",
    });
    const draft = drafted(replaced);
    expect(draft.device_consumption.find((d) => d.stat_consumption === "sensor.kitchen_rest")!.included_in_stat).toBe(
      "sensor.kitchen2",
    );
    expect(restAuto(draft, devices, replaced, rests).removed).toEqual([]);
    // Also a rest added in the same draft, then its parent replaced.
    const base = devices.filter((d) => d.stat_consumption !== "sensor.kitchen_rest");
    const add: Change = { type: "add", stat: "sensor.kitchen_rest", parent: "sensor.kitchen" };
    const after = applyDraft(base, [], [add]).devices;
    const changes = [add, ...replaceChanges(after, null, "sensor.kitchen", "sensor.kitchen2", { kind: "electricity" })];
    const draft2 = { energy_sources: prefs.energy_sources, device_consumption: applyDraft(base, [], changes).devices };
    expect(restAuto(draft2, base, changes, rests).removed).toEqual([]);
  });

  it("drops the power a rest can no longer have", () => {
    const powered = devices.map((d) =>
      d.stat_consumption === "sensor.kitchen_rest" ? { ...d, stat_rate: "sensor.kitchen_rest_power" } : d,
    );
    const withPower = { energy_sources: prefs.energy_sources, device_consumption: powered };
    expect(restPowerLost(withPower, "sensor.kitchen_rest", rests)).toBe(false);
    const added: Change[] = [{ type: "add", stat: "sensor.lamp", parent: "sensor.kitchen" }];
    const draft = { energy_sources: prefs.energy_sources, device_consumption: applyDraft(powered, [], added).devices };
    expect(restPowerLost(draft, "sensor.kitchen_rest", rests)).toBe(true);
    expect(restAuto(draft, powered, added, rests)).toEqual({
      changes: [{ type: "set_rate", stat: "sensor.kitchen_rest", stat_rate: null }],
      removed: [],
      power: ["sensor.kitchen_rest"],
    });
    // Without a power sensor there is nothing to drop.
    expect(restPowerLost(prefs, "sensor.kitchen_rest", rests)).toBe(false);
    expect(restPowerLost(prefs, "sensor.unknown", rests)).toBe(false);
  });

  it("does not count the power of a rest that lost its purpose as lost", () => {
    // The oven is gone: the rest is stale and goes as a whole, its power with it.
    const stale = {
      energy_sources: prefs.energy_sources,
      device_consumption: [
        devices[0],
        { stat_consumption: "sensor.kitchen_rest", stat_rate: "sensor.kitchen_rest_power", included_in_stat: "sensor.kitchen" },
      ],
    };
    expect(restPowerLost(stale, "sensor.kitchen_rest", rests)).toBe(false);
    // Its parent gone too.
    const orphan = { ...stale, device_consumption: [stale.device_consumption[1]] };
    expect(restPowerLost(orphan, "sensor.kitchen_rest", rests)).toBe(false);
  });
});
