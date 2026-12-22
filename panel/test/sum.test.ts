import { describe, expect, it } from "vitest";

import { NO_EVIDENCE } from "../src/evidence";
import { localize } from "../src/localize";
import {
  emptySumCheck,
  isSolarMeter,
  type SumContext,
  sumHolders,
  sumMembers,
  sumOptions,
  sumParent,
  sumPeriodic,
  sumRates,
  sumReason,
  sumReplaceable,
  sumSaveFirst,
  sumSolar,
  sumStateClasses,
  sumUnchecked,
} from "../src/sum";
import type { HomeAssistant, StatInfo } from "../src/types";

function meter(device_class = "energy", state_class = "total_increasing") {
  return { state: "1", attributes: { device_class, state_class } };
}

function context(extra: Partial<SumContext> = {}): SumContext {
  const hass = {
    locale: { language: "en" },
    states: {
      "sensor.tv": meter(),
      "sensor.fridge": meter(),
      "sensor.lamp": meter(),
      "sensor.grid": meter(),
      "sensor.water": meter("water"),
      "sensor.power": meter("energy", "measurement"),
    },
    config: {},
    callWS: async () => undefined as never,
  } as unknown as HomeAssistant;
  return {
    hass,
    t: (key, placeholders) => localize(hass, key, placeholders),
    tab: "electricity",
    kind: "electricity",
    devices: [
      { stat_consumption: "sensor.tv", stat_rate: "sensor.tv_power" },
      { stat_consumption: "sensor.fridge", stat_rate: "sensor.fridge_power" },
      { stat_consumption: "sensor.lamp", included_in_stat: "sensor.tv" },
    ],
    groups: [{ id: "g1", name: "Kitchen", parent: null, group: null, members: ["sensor.fridge"] }],
    sources: [{ type: "grid", stat_energy_from: "sensor.grid" }],
    savedSources: [],
    inputs: {},
    solarHolds: {},
    info: () => undefined,
    ...extra,
  };
}

describe("members and parent", () => {
  it("starts with the group's devices and adds the others once", () => {
    const ctx = context();
    expect(sumMembers(ctx, { group: "g1", origin: null, added: ["sensor.fridge", "sensor.tv"] })).toEqual({
      fixed: ["sensor.fridge"],
      all: ["sensor.fridge", "sensor.tv"],
    });
    expect(sumMembers(ctx, { group: null, origin: "sensor.tv", added: ["sensor.tv"] }).fixed).toEqual([]);
  });

  it("takes the group's parent, else the origin's", () => {
    const ctx = context();
    expect(sumParent(ctx, { group: "g1", origin: null, added: [] })).toBeNull();
    expect(sumParent(ctx, { group: null, origin: "sensor.lamp", added: [] })).toBe("sensor.tv");
  });
});

describe("sumReason", () => {
  it("says why a helper cannot add a sensor up", () => {
    const ctx = context({
      info: (stat) => (stat === "sensor:external" ? ({ stat, entity_id: null } as StatInfo) : undefined),
    });
    expect(sumReason(ctx, "sensor:external")).toBe("External statistic: a helper cannot add it up");
    expect(sumReason(ctx, "input_number.x")).toBe("Not a sensor");
    expect(sumReason(ctx, "sensor.gone")).toBe("Not found in Home Assistant");
    expect(sumReason(ctx, "sensor.water")).toBe("Device class is not energy");
    expect(sumReason(ctx, "sensor.power")).toBe("State class is not total or total increasing");
    expect(sumReason(ctx, "sensor.tv")).toBeNull();
  });

  it("expects the device class of the tab", () => {
    expect(sumReason(context({ tab: "water", kind: "water" }), "sensor.water")).toBeNull();
  });
});

describe("sumStateClasses", () => {
  it("collects the different state classes", () => {
    expect(sumStateClasses(context(), ["sensor.tv", "sensor.power"]).size).toBe(2);
  });
});

describe("sumRates", () => {
  it("adds every member's power sensor, one shared sensor once", () => {
    const ctx = context();
    ctx.devices[1].stat_rate = "sensor.tv_power";
    expect(sumRates(ctx, ["sensor.tv", "sensor.fridge"])).toEqual({
      rates: ["sensor.tv_power"],
      missing: [],
      blockedBySource: false,
    });
  });

  it("gives no rates when a member has none or is a source", () => {
    expect(sumRates(context(), ["sensor.tv", "sensor.lamp"])).toEqual({
      rates: [],
      missing: ["sensor.lamp"],
      blockedBySource: false,
    });
    expect(sumRates(context(), ["sensor.tv", "sensor.grid"]).blockedBySource).toBe(true);
  });
});

describe("sumReplaceable", () => {
  it("replaces the only device of a sum with a source", () => {
    expect(sumReplaceable(context(), ["sensor.tv", "sensor.grid"])).toBe("sensor.tv");
    expect(sumReplaceable(context(), ["sensor.tv", "sensor.fridge", "sensor.grid"])).toBeNull();
    expect(sumReplaceable(context(), ["sensor.tv"])).toBeNull();
  });
});

describe("solar members", () => {
  const solar = { type: "solar", stat_energy_from: "sensor.solar", stat_rate: "sensor.solar_power" };

  it("knows a solar's meter", () => {
    expect(isSolarMeter([solar], "sensor.solar")).toBe(true);
    expect(isSolarMeter([solar], "sensor.tv")).toBe(false);
  });

  it("asks to save first for a solar the draft dropped or one only the draft has", () => {
    // The saved solar is gone from the draft: the backend still sees it.
    expect(sumSaveFirst(context({ savedSources: [solar] }), ["sensor.solar", "sensor.tv"])).toEqual(["sensor.solar"]);
    // A member made of a solar that only the draft has.
    const ctx = context({ sources: [solar], inputs: { "sensor.tv": ["sensor.solar_power"] } });
    expect(sumSaveFirst(ctx, ["sensor.tv", "sensor.fridge"])).toEqual(["sensor.tv"]);
    // Saved as it is: nothing to save first.
    expect(sumSaveFirst({ ...ctx, savedSources: [solar] }, ["sensor.tv"])).toEqual([]);
  });

  it("finds no solar in a plain sum", () => {
    expect(sumSolar(context(), ["sensor.tv", "sensor.fridge"])).toBeNull();
  });

  it("splits solars, holders and devices and picks the solar for the setup", () => {
    const ctx = context({
      sources: [{ type: "grid", stat_energy_from: "sensor.grid" }, solar],
      savedSources: [solar],
      solarHolds: { "sensor.inverter": "solar", "sensor.fridge": "holder" },
    });
    expect(sumSolar(ctx, ["sensor.inverter", "sensor.fridge", "sensor.tv"])).toEqual({
      solars: ["sensor.inverter"],
      holders: ["sensor.fridge"],
      devices: ["sensor.tv"],
      solar: "sensor.solar",
    });
    // A marked gross meter is no holder, but stays out of the devices.
    expect(sumSolar(ctx, ["sensor.inverter", "sensor.fridge", "sensor.tv"], ["sensor.fridge"])?.holders).toEqual([]);
    expect(sumHolders(ctx, ["sensor.fridge", "sensor.tv"], [])).toEqual(["sensor.fridge"]);
    expect(sumHolders(ctx, ["sensor.fridge"], ["sensor.fridge"])).toEqual([]);
  });

  it("does not trust the backend's judgement of a member to save first", () => {
    const ctx = context({
      sources: [solar],
      solarHolds: { "sensor.tv": "solar" },
      inputs: { "sensor.tv": ["sensor.solar_power"] },
    });
    expect(sumSolar(ctx, ["sensor.tv", "sensor.fridge"])).toBeNull();
  });
});

describe("periodic members", () => {
  const info = (stat: string) => ({ stat, daily_reset: stat === "sensor.fridge", unit: "kWh" }) as StatInfo;

  it("uses the check, else the last load's statistics where the check found nothing or failed", () => {
    const ctx = context({ info });
    const check = {
      ...emptySumCheck(),
      evidence: {
        "sensor.tv": { ...NO_EVIDENCE, periodic: true, reason: "utility_meter" as const },
        "sensor.fridge": NO_EVIDENCE,
      },
    };
    expect(sumPeriodic(ctx, check, ["sensor.tv", "sensor.fridge", "sensor.lamp"]).map((p) => p.stat)).toEqual([
      "sensor.tv",
      "sensor.fridge",
    ]);
    expect(sumPeriodic(ctx, { ...emptySumCheck(), failed: ["sensor.fridge"] }, ["sensor.fridge"])).toEqual([
      { stat: "sensor.fridge", evidence: "its statistics show it starting again at 0" },
    ]);
    expect(sumPeriodic(ctx, emptySumCheck(), ["sensor.fridge"])).toEqual([]);
  });

  it("lists what the check found nothing about, unless the last load knew", () => {
    const check = { ...emptySumCheck(), evidence: { "sensor.tv": NO_EVIDENCE, "sensor.fridge": NO_EVIDENCE } };
    expect(sumUnchecked(context({ info }), check, ["sensor.tv", "sensor.fridge", "sensor.lamp"])).toEqual([
      "sensor.tv",
    ]);
  });
});

describe("sumOptions", () => {
  it("offers devices and sources, but nothing above the parent or above or below a member", () => {
    const ctx = context({ sources: [{ type: "grid", stat_energy_from: "sensor.grid" }] });
    // Opened from the lamp (below the TV): the TV would be a loop.
    expect(sumOptions(ctx, { group: null, origin: "sensor.lamp", added: ["sensor.lamp"] })).toEqual([
      "sensor.fridge",
      "sensor.grid",
    ]);
    // With the TV in the sum, its lamp would count twice.
    expect(sumOptions(ctx, { group: null, origin: "sensor.tv", added: ["sensor.tv"] })).toEqual([
      "sensor.fridge",
      "sensor.grid",
    ]);
  });
});
