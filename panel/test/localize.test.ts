import { afterEach, describe, expect, it } from "vitest";

import {
  coverageText,
  formatEnergy,
  formatFlow,
  formatGas,
  formatGasFlow,
  formatNumber,
  formatPower,
  formatVolume,
  hasKey,
  isEnergyUnit,
  LANGUAGES,
  localize,
} from "../src/localize";
import { de } from "../src/translations/de";
import { en } from "../src/translations/en";
import type { HomeAssistant } from "../src/types";

function hass(language: string, number_format?: string): HomeAssistant {
  return {
    locale: { language, number_format },
    states: {},
    callWS: async () => undefined as never,
  };
}

afterEach(() => {
  document.documentElement.lang = "";
});

describe("localize", () => {
  it("uses the user's language with fallbacks", () => {
    expect(localize(hass("de"), "home")).toBe("Zuhause");
    expect(localize(hass("de-CH"), "home")).toBe("Zuhause");
    expect(localize(hass("en"), "home")).toBe("Home");
    expect(localize(hass("xx"), "home")).toBe("Home");
    expect(localize(hass("fr-CH"), "home")).toBe("Maison");
    expect(localize(hass("it"), "home")).toBe("Casa");
  });

  it("falls back to the page language", () => {
    document.documentElement.lang = "de";
    expect(localize(undefined, "home")).toBe("Zuhause");
  });

  it("replaces placeholders and keeps unknown ones", () => {
    expect(localize(hass("en"), "move_title", { name: "TV" })).toBe("Move TV to …");
    expect(localize(hass("en"), "move_title")).toBe("Move {name} to …");
  });

  it("never throws for a key it does not have", () => {
    // A key built at runtime (role_<type> of an unknown source type) is shown as is.
    expect(localize(hass("de"), "role_heat" as keyof typeof en)).toBe("role_heat");
    // A key missing in one language falls back to English.
    const saved = de.home;
    delete (de as Partial<typeof de>).home;
    try {
      expect(localize(hass("de"), "home")).toBe("Home");
    } finally {
      de.home = saved;
    }
  });

  it("knows its keys", () => {
    expect(hasKey("issue_cycle")).toBe(true);
    expect(hasKey("issue_unknown")).toBe(false);
  });

  it("has the same keys and placeholders in every language", () => {
    const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const translations of Object.values(LANGUAGES)) {
      expect(Object.keys(translations).sort()).toEqual(Object.keys(en).sort());
      for (const key of Object.keys(en) as (keyof typeof en)[]) {
        expect(placeholders(translations[key]), key).toEqual(placeholders(en[key]));
      }
    }
    expect(de.title).toBe(en.title);
  });
});

describe("formatting", () => {
  it("follows the number format of the profile", () => {
    // The apostrophe depends on the ICU version, so compare with Intl itself.
    expect(formatNumber(hass("de", "quote_decimal"), 1240)).toBe(
      new Intl.NumberFormat("de-CH").format(1240),
    );
    expect(formatNumber(hass("en", "none"), 1240)).toBe("1240");
    expect(formatNumber(hass("en"), 1.234, 2)).toBe("1.23");
    expect(formatNumber(hass("en", "comma_decimal"), 1240)).toBe("1,240");
  });

  it("formats energy in Wh and kWh", () => {
    expect(formatEnergy(hass("en"), 0.4204)).toBe("420 Wh");
    expect(formatEnergy(hass("en"), 12.345)).toBe("12.3 kWh");
    expect(formatEnergy(hass("en"), 1.234)).toBe("1.23 kWh");
    expect(formatEnergy(hass("en"), 1234.5)).toBe("1,235 kWh");
    expect(formatEnergy(hass("en"), -1.5)).toBe("-1.5 kWh");
  });

  it("formats water in L, m³ and gallons", () => {
    expect(formatVolume(hass("en"), 42.42, "L")).toBe("42.4 L");
    expect(formatVolume(hass("en"), 1500, "L")).toBe("1.5 m³");
    expect(formatVolume(hass("en"), -2345, "L")).toBe("-2.35 m³");
    expect(formatVolume(hass("en"), 1500, "gal")).toBe("1,500 gal");
    expect(formatFlow(hass("en"), 8.333, "L")).toBe("8.33 L/min");
    expect(formatFlow(hass("en"), 37.85411784, "gal")).toBe("10 gal/min");
  });

  it("formats gas by volume or by energy, and its flow per hour", () => {
    expect(formatGas(hass("en"), 3.5, false, "m³")).toBe("3.5 m³");
    expect(formatGas(hass("en"), 1500, false, "ft³")).toBe("1,500 ft³");
    expect(formatGas(hass("en"), 41, true, "m³")).toBe("41 kWh");
    // 7 L/min are 0.42 m³/h; never in gallons.
    expect(formatGasFlow(hass("en"), 7, "m³")).toBe("0.42 m³/h");
    expect(formatGasFlow(hass("en"), 7, "gal")).toBe("0.42 m³/h");
    expect(formatGasFlow(hass("en"), 28.316846592, "ft³")).toBe("60 ft³/h");
    expect(isEnergyUnit("kWh")).toBe(true);
    expect(isEnergyUnit("MJ")).toBe(true);
    // Every energy unit of Home Assistant, the US therm too.
    expect(isEnergyUnit("thm")).toBe(true);
    expect(isEnergyUnit("m³")).toBe(false);
    expect(isEnergyUnit(null)).toBe(false);
  });

  it("formats power in W and kW", () => {
    expect(formatPower(hass("en"), 42.4)).toBe("42 W");
    expect(formatPower(hass("en"), 1234)).toBe("1.23 kW");
    expect(formatPower(hass("en"), -1500)).toBe("-1.5 kW");
    // Large plants: megawatts from 1000 kW.
    expect(formatPower(hass("en"), 1_500_000)).toBe("1.5 MW");
  });
});

describe("coverageText", () => {
  it("rounds to whole percent, with over 100 % and below 1 %", () => {
    const h = hass("en");
    expect(coverageText(h, 0.654)).toBe("65% covered by devices");
    expect(coverageText(h, 1.2)).toBe("over 100% covered by devices");
    expect(coverageText(h, 1)).toBe("100% covered by devices");
    expect(coverageText(h, 0.004)).toBe("< 1% covered by devices");
    expect(coverageText(hass("de"), 0.72)).toBe("72 % von Geräten erfasst");
  });
});
