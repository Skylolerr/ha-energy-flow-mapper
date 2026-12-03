// Bug hunt 0.12.0: gas formatting and translations.
import { describe, expect, it } from "vitest";

import { formatGas, formatGasFlow, isEnergyUnit, GAS_ENERGY_UNITS } from "../../src/localize";
import { de } from "../../src/translations/de";
import { en } from "../../src/translations/en";
import { fr } from "../../src/translations/fr";
import { it as itTr } from "../../src/translations/it";
import type { HomeAssistant } from "../../src/types";

const hass = (language: string) => ({ locale: { language }, states: {} }) as unknown as HomeAssistant;

describe("gas formatting", () => {
  it("values", () => {
    const out = {
      tinyFlow: formatGasFlow(hass("en"), 0.05, "m³"), // 0.003 m³/h
      negFlow: formatGasFlow(hass("en"), -2, "m³"),
      usFlow: formatGasFlow(hass("en"), 7, "ft³"),
      deVol: formatGas(hass("de"), 1234.5, false, "m³"),
      kwhSmall: formatGas(hass("en"), 0.5, true, "m³"),
      ft3: formatGas(hass("en"), 12345, false, "ft³"),
    };
    expect(out.tinyFlow).not.toBe("0 m³/h");
  });

  it("units", () => {
    expect(isEnergyUnit("CCF")).toBe(false);
    expect(isEnergyUnit("MCF")).toBe(false);
    expect(isEnergyUnit("thm")).toBe(true);
    expect(GAS_ENERGY_UNITS).toContain("MJ");
  });
});

describe("translations of 0.12.0", () => {
  const keys = Object.keys(en);
  it("every key in every language, no ß, no untranslated new key", () => {
    for (const [name, tr] of [["de", de], ["fr", fr], ["it", itTr]] as const) {
      const missing = keys.filter((k) => !(k in tr));
      expect(missing, name).toEqual([]);
      const extra = Object.keys(tr).filter((k) => !(k in en));
      expect(extra, name).toEqual([]);
    }
    expect(Object.values(de).filter((v) => String(v).includes("ß"))).toEqual([]);
    const fresh = [
      "role_from_grid", "role_from_solar", "role_to_home", "role_to_grid", "free_sensors_hint_gas_sources",
      "diagram_gas_flow", "detail_volume_gas", "issue_not_gas_unit", "flow_only_hint_gas", "create_gas_meter_title",
      "create_gas_meter_text", "sum_rate_source_gas", "error_gas_devices_not_supported", "battery_direction_hint",
      "solar_place_home", "solar_block_at_home", "solar_source_at_home", "solar_source_in",
    ] as const;
    for (const tr of [de, fr, itTr]) {
      for (const k of fresh) {
        expect((tr as Record<string, string>)[k], k).not.toBe((en as Record<string, string>)[k]);
      }
    }
    // Placeholders match.
    for (const k of keys) {
      const ph = (s: string) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
      for (const [name, tr] of [["de", de], ["fr", fr], ["it", itTr]] as const) {
        expect(ph((tr as Record<string, string>)[k]), `${name}.${k}`).toBe(ph((en as Record<string, string>)[k]));
      }
    }
  });
});
