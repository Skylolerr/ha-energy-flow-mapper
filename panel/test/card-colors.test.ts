import { describe, expect, it } from "vitest";

import { cardSourceColor, colorStyle, cssColor, sourceColorKeys } from "../src/card-colors";
import { SOURCE_COLORS } from "../src/layout";

describe("card colors", () => {
  it("turns theme names into theme variables and keeps own colors", () => {
    expect(cssColor("teal")).toBe("var(--teal-color)");
    expect(cssColor("primary")).toBe("var(--primary-color)");
    expect(cssColor("accent")).toBe("var(--accent-color)");
    expect(cssColor("deep-orange")).toBe("var(--deep-orange-color)");
    expect(cssColor(" #3a7bd5 ")).toBe("#3a7bd5");
    expect(cssColor("#abc")).toBe("#abc");
    expect(cssColor("#3a7bd580")).toBe("#3a7bd580");
    expect(cssColor("rgb(10, 20, 30)")).toBe("rgb(10, 20, 30)");
    expect(cssColor("hsl(200 50% 40% / 0.5)")).toBe("hsl(200 50% 40% / 0.5)");
    expect(cssColor("rebeccapurple")).toBe("rebeccapurple");
  });

  it("ignores values that are no color or would leave the style", () => {
    for (const value of [
      "red; display:none",
      "}",
      "url(x)",
      '"red"',
      "#12",
      "#xyz",
      "",
      "   ",
      42,
      undefined,
      null,
      "var(--x)",
      "rgb(1,2,3);color:red",
      "rgb(expression(1))",
      ["red"],
    ]) {
      expect(cssColor(value), String(value)).toBeNull();
    }
  });

  it("writes only set and valid colors", () => {
    expect(colorStyle()).toBe("");
    expect(colorStyle({}, {})).toBe("");
    expect(colorStyle({ devices: "teal", groups: "nope" }, { solar: "#f5a623" })).toBe(
      "--efm-device-color:var(--teal-color);--efm-solar-color:#f5a623",
    );
    expect(colorStyle({ background: "#101010", border: "grey" })).toBe(
      "--efm-block-background:#101010;--efm-block-border:var(--grey-color)",
    );
    const text = colorStyle({ text: "#ffffff" });
    expect(text).toContain("--efm-text-color:#ffffff");
    expect(text).toContain("--efm-secondary-text-color:color-mix(in srgb, #ffffff 70%, transparent)");
    expect(colorStyle(undefined, { grid_import: "blue", battery_charge: "pink" })).toBe(
      "--efm-grid-import-color:var(--blue-color);--efm-battery-charge-color:var(--pink-color)",
    );
  });

  it("keeps today's source colors as the fallback", () => {
    for (const [role, color] of Object.entries(SOURCE_COLORS)) {
      const result = cardSourceColor(role);
      if (role === "home") {
        expect(result).toBe(color);
      } else {
        expect(result.startsWith("var(--efm-")).toBe(true);
        expect(result.endsWith(`, ${color})`)).toBe(true);
      }
    }
    expect(cardSourceColor("import")).toBe("var(--efm-grid-import-color, var(--energy-grid-consumption-color, #488fc2))");
    expect(cardSourceColor("production")).toBe("var(--efm-solar-color, var(--energy-solar-color, #ff9800))");
    expect(cardSourceColor("from_grid")).toBe("var(--efm-battery-charge-color, var(--divider-color))");
    expect(cardSourceColor("to_home")).toBe("var(--efm-battery-discharge-color, var(--divider-color))");
    expect(cardSourceColor("something")).toBe("var(--divider-color)");
  });

  it("offers the source keys of the card's kind", () => {
    expect(sourceColorKeys("electricity")).toEqual([
      "grid_import",
      "grid_export",
      "solar",
      "battery_charge",
      "battery_discharge",
    ]);
    expect(sourceColorKeys("water")).toEqual(["water"]);
    expect(sourceColorKeys("gas")).toEqual(["gas"]);
  });
});
