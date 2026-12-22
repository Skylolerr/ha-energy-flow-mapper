import { render } from "lit";
import { describe, expect, it } from "vitest";

import {
  devicesCountText,
  edgeDashed,
  edgeSource,
  formatDiagramValue,
  gasVolumeUnit,
  missingHint,
  renderEdge,
  type ValueFormat,
} from "../src/diagram-text";
import type { Block, Edge } from "../src/layout";
import { localize } from "../src/localize";
import type { HomeAssistant } from "../src/types";

function hass(volume?: string): HomeAssistant {
  return {
    locale: { language: "en" },
    states: {},
    config: volume ? { unit_system: { volume } } : {},
    callWS: async () => undefined as never,
  } as HomeAssistant;
}

const t = (key: Parameters<typeof localize>[1], placeholders?: Record<string, string>) =>
  localize(hass(), key, placeholders);

function format(extra: Partial<ValueFormat>): ValueFormat {
  return {
    hass: hass(),
    kind: "electricity",
    now: false,
    waterUnit: "L",
    gasUnit: "m³",
    unitOf: () => undefined,
    isMeter: () => false,
    gasSources: [],
    gasDevices: [],
    ...extra,
  };
}

function block(id: string, extra: Partial<Block> = {}): Block {
  return { id, kind: "device", x: 0, y: 0, w: 100, h: 40, ...extra };
}

describe("gasVolumeUnit", () => {
  it("keeps a volume unit the backend sends", () => {
    expect(gasVolumeUnit(hass(), "ft³")).toBe("ft³");
  });

  it("falls back to the unit system for an energy unit or none", () => {
    expect(gasVolumeUnit(hass(), "kWh")).toBe("m³");
    expect(gasVolumeUnit(hass("gal"), "kWh")).toBe("ft³");
    expect(gasVolumeUnit(hass("gal"), undefined)).toBe("ft³");
    expect(gasVolumeUnit(undefined, null)).toBe("m³");
  });
});

describe("formatDiagramValue", () => {
  it("shows power now and energy over a period", () => {
    expect(formatDiagramValue(format({ now: true }), 1500)).toContain("W");
    expect(formatDiagramValue(format({}), 2.5)).toContain("kWh");
  });

  it("shows water flow now and volume over a period", () => {
    expect(formatDiagramValue(format({ kind: "water", now: true }), 5)).toContain("L/min");
    expect(formatDiagramValue(format({ kind: "water" }), 120)).toContain("L");
  });

  it("shows gas in the meter's own unit", () => {
    const units: Record<string, string> = { "sensor.heating": "kWh", "sensor.stove": "m³" };
    const gas = format({ kind: "gas", unitOf: (stat) => units[stat] });
    expect(formatDiagramValue(gas, 3, "sensor.heating")).toContain("kWh");
    expect(formatDiagramValue(gas, 3, "sensor.stove")).toContain("m³");
  });

  it("gives a dash for a sum of m³ and kWh and a unit for a sum of one kind", () => {
    const units: Record<string, string> = { "sensor.a": "kWh", "sensor.b": "m³", "sensor.c": "kWh" };
    const gas = format({ kind: "gas", unitOf: (stat) => units[stat], gasDevices: ["sensor.a", "sensor.b"] });
    // Without a meter of its own (Home): the gas devices.
    expect(formatDiagramValue(gas, 3)).toBe("–");
    // A group's members come first.
    expect(formatDiagramValue(gas, 3, undefined, ["sensor.a", "sensor.c"])).toContain("kWh");
    // The gas sources come before the devices.
    expect(formatDiagramValue({ ...gas, gasSources: ["sensor.c"] }, 3)).toContain("kWh");
  });

  it("never sums for a meter of its own without a unit", () => {
    const units: Record<string, string> = { "sensor.a": "kWh", "sensor.b": "m³" };
    const gas = format({
      kind: "gas",
      unitOf: (stat) => units[stat],
      isMeter: (stat) => stat === "sensor.x",
      gasDevices: ["sensor.a", "sensor.b"],
    });
    expect(formatDiagramValue(gas, 3, "sensor.x")).toContain("m³");
  });

  it("shows gas flow now in the volume unit", () => {
    expect(formatDiagramValue(format({ kind: "gas", now: true, gasUnit: "ft³" }), 2)).toContain("ft³");
  });
});

describe("edgeDashed", () => {
  const from = block("a");
  it("dashes untracked edges and devices or groups without a value", () => {
    expect(edgeDashed({ from: "a", to: "b", kind: "untracked", power: 5 }, from)).toBe(true);
    expect(edgeDashed({ from: "a", to: "b", kind: "device", power: null }, from)).toBe(true);
    expect(edgeDashed({ from: "a", to: "b", kind: "group", power: null }, from)).toBe(true);
    expect(edgeDashed({ from: "a", to: "b", kind: "device", power: 0 }, from)).toBe(false);
  });

  it("dashes the home meter's edge only", () => {
    const edge: Edge = { from: "a", to: "b", kind: "source", power: 5 };
    expect(edgeDashed(edge, block("a", { role: "home" }))).toBe(true);
    expect(edgeDashed(edge, block("a", { role: "import" }))).toBe(false);
  });
});

describe("edgeSource", () => {
  it("finds the source on either end of Home", () => {
    const blocks = new Map([
      ["home", block("home")],
      ["grid", block("grid", { role: "export" })],
    ]);
    expect(edgeSource({ from: "home", to: "grid", kind: "source", power: 1 }, blocks, "home")?.id).toBe("grid");
    expect(edgeSource({ from: "grid", to: "home", kind: "source", power: 1 }, blocks, "home")?.id).toBe("grid");
  });
});

describe("renderEdge", () => {
  const blocks = new Map([
    ["a", block("a")],
    ["b", block("b", { x: 300 })],
  ]);

  function draw(edge: Edge): SVGGElement | null {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    render(renderEdge(edge, blocks, 100, "horizontal", "red"), svg);
    return svg.querySelector("g");
  }

  it("draws a line and an arrowhead in the colour", () => {
    const g = draw({ from: "a", to: "b", kind: "device", power: 50 })!;
    expect(g.getAttribute("class")).toBe("edge edge-device");
    expect(g.dataset.from ?? g.getAttribute("data-from")).toBe("a");
    expect(g.querySelector("path")!.getAttribute("stroke")).toBe("red");
    expect(g.querySelector("path")!.getAttribute("stroke-dasharray")).toBe("none");
    expect(g.querySelector("polygon")!.getAttribute("fill")).toBe("red");
  });

  it("dashes an edge without a value", () => {
    const g = draw({ from: "a", to: "b", kind: "device", power: null })!;
    expect(g.querySelector("path")!.getAttribute("stroke-dasharray")).not.toBe("none");
  });

  it("draws nothing for an edge to a missing block", () => {
    expect(draw({ from: "a", to: "gone", kind: "device", power: 1 })).toBeNull();
  });
});

describe("missingHint", () => {
  it("names one device and counts several, with all names in the title", () => {
    expect(missingHint([], t)).toBeNull();
    expect(missingHint(["TV"], t)).toEqual({ text: "without TV", title: "No value: TV" });
    expect(missingHint(["TV", "Fridge"], t)).toEqual({ text: "without 2 devices", title: "No value: TV, Fridge" });
  });
});

describe("devicesCountText", () => {
  it("says one device or counts them", () => {
    expect(devicesCountText(1, t, hass())).toBe("1 device");
    expect(devicesCountText(1200, t, hass())).toBe("1,200 devices");
  });
});
