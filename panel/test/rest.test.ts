import { describe, expect, it } from "vitest";

import { restBlocked, restCheck, restChildren, restStats } from "../src/rest";
import type { Device, StatInfo } from "../src/types";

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

  it("treats a statistic that is no entity as external and a power sensor that is none as no power", () => {
    const portal = { ...prefs, device_consumption: [devices[0], { ...devices[1], stat_consumption: "portal:oven" }] };
    expect(restBlocked(portal, "sensor.kitchen", [], none)).toBe("external");
    const odd = { ...prefs, device_consumption: [devices[0], { ...devices[1], stat_rate: "Oven power" }] };
    expect(restCheck(odd, "sensor.kitchen", [], none)).toMatchObject({ power: null, powerReason: "no_power" });
  });
});
