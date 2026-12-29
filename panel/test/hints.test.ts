import { describe, expect, it } from "vitest";

import {
  canDismiss,
  hintEvent,
  hintReadme,
  hintRole,
  hintText,
  type HintNames,
  dismissalRole,
  isDismissed,
  isSafetyNet,
  README_ANCHORS,
  signFixedByPower,
} from "../src/hints";
import { localize } from "../src/localize";
import type { Hint, HomeAssistant } from "../src/types";

const hass: HomeAssistant = {
  locale: { language: "en" },
  states: {},
  config: { time_zone: "UTC" },
  callWS: async () => undefined as never,
} as HomeAssistant;

const names: HintNames = {
  hass,
  t: (key, placeholders) => localize(hass, key, placeholders),
  name: (stat) => `name(${stat})`,
  sensorName: (entityId) => `sensor(${entityId})`,
  solarName: (stat) => `solar(${stat})`,
  isSolarMeter: (stat) => stat === "sensor.solar",
  dailyMeters: (parent) => (parent === "sensor.washer" ? "Washer (sensor.washer)" : ""),
};

function hint(code: string, data: Record<string, unknown> = {}, stat = "sensor.meter"): Hint {
  return { code, stat, kind: "electricity", data };
}

describe("a rest device with a daily meter", () => {
  it("names the meter when the panel knows it", () => {
    const known = hintText(hint("rest_problem", { problem: "daily", parent: "sensor.washer" }), names);
    expect(known).toContain("“name(sensor.meter)” counts nothing");
    expect(known).toContain("Washer (sensor.washer)");
    const unknown = hintText(hint("rest_problem", { problem: "daily", parent: "sensor.oven" }), names);
    expect(unknown).toContain("name(sensor.oven), a device below or a source");
  });
});

describe("hint events", () => {
  it("knows the safety-net hints and their event", () => {
    expect(isSafetyNet(hint("gross_off"))).toBe(true);
    expect(isSafetyNet(hint("power_available"))).toBe(false);
    expect(hintEvent(hint("gross_off", { hour: "2026-12-01T10:00:00+00:00" }))).toEqual({
      hour: "2026-12-01T10:00:00+00:00",
    });
    expect(hintEvent(hint("solar_term_high", { day: "2026-12-01" }))).toEqual({ day: "2026-12-01" });
    expect(hintEvent(hint("power_available", { hour: "x" }))).toEqual({});
  });

  it("dismisses a safety-net hint only with its event, and never the panel's own", () => {
    expect(canDismiss(hint("gross_off"))).toBe(false);
    expect(canDismiss(hint("gross_off", { hour: "h" }))).toBe(true);
    expect(canDismiss(hint("power_available"))).toBe(true);
    expect(canDismiss(hint("solar_elsewhere"))).toBe(false);
  });

  it("reads the role a hint names", () => {
    expect(hintRole(hint("power_available", { role: "import" }))).toBe("import");
    expect(hintRole(hint("power_available"))).toBeNull();
  });
});

describe("isDismissed", () => {
  const base = { code: "power_available", kind: "electricity" as const, stat: "sensor.meter" };

  it("matches code, tab, statistic and role", () => {
    expect(isDismissed(hint("power_available"), [base])).toBe(true);
    expect(isDismissed(hint("power_available", { role: "import" }), [base])).toBe(false);
    expect(isDismissed(hint("power_available", { role: "import" }), [{ ...base, role: "import" }])).toBe(true);
    expect(isDismissed({ ...hint("power_available"), kind: "gas" }, [base])).toBe(false);
  });

  it("shows a safety-net hint again for a new event", () => {
    const dismissed = [{ code: "gross_off", kind: "electricity" as const, stat: "sensor.meter", hour: "h1" }];
    expect(isDismissed(hint("gross_off", { hour: "h1" }), dismissed)).toBe(true);
    expect(isDismissed(hint("gross_off", { hour: "h2" }), dismissed)).toBe(false);
    expect(isDismissed(hint("gross_off"), dismissed)).toBe(false);
  });

  it("a meter above a solar: another solar or a certain verdict shows it again", () => {
    const above = (verdict: string, solar: string, also: string[] = []) =>
      ({ code: "solar_above", kind: "electricity", stat: "sensor.panel", data: { verdict, solar, also } }) as Hint;
    const kept = (h: Hint) => ({ code: h.code, kind: h.kind, stat: h.stat, role: dismissalRole(h)! });
    const unclear = above("unclear", "sensor.a");
    expect(isDismissed(unclear, [kept(unclear)])).toBe(true);
    expect(isDismissed(above("needs", "sensor.a"), [kept(unclear)])).toBe(false);
    expect(isDismissed(unclear, [kept(above("needs", "sensor.a"))])).toBe(true);
    expect(isDismissed(above("unclear", "sensor.a", ["sensor.b"]), [kept(unclear)])).toBe(false);
    // The order of the solars does not matter.
    expect(isDismissed(above("needs", "sensor.b", ["sensor.a"]), [kept(above("needs", "sensor.a", ["sensor.b"]))])).toBe(true);
  });
});

describe("signFixedByPower", () => {
  it("holds for a wrong sign of a meter made of energy counters that did not fall", () => {
    expect(signFixedByPower(hint("gross_off", { cause: "sign", method: "net", change_kwh: 1 }))).toBe(true);
    expect(signFixedByPower(hint("gross_off", { cause: "sign", method: "power", change_kwh: 1 }))).toBe(false);
    expect(signFixedByPower(hint("gross_off", { cause: "sign", method: "net", change_kwh: -1 }))).toBe(false);
    expect(signFixedByPower(hint("gross_off", { cause: "input", method: "net", change_kwh: 1 }))).toBe(false);
  });
});

describe("hintText", () => {
  it("names the sensor of a returned-energy hint", () => {
    expect(hintText(hint("returned_energy", { entity_id: "sensor.back" }), names)).toContain(
      "returned energy (sensor(sensor.back))",
    );
  });

  it("words a gap in minutes or hours, and asks to check all inputs without one", () => {
    const short = hintText(hint("gross_unknown", { minutes: 90, hour: "2026-12-01T10:00:00+00:00" }), names);
    expect(short).toContain("name(sensor.meter) had no value for 90 min");
    expect(short).toContain("check the ones it is made of");
    expect(hintText(hint("gross_unknown", { minutes: 300 }), names)).toContain("for 5 h");
  });

  it("gives a counted step and its cause", () => {
    const text = hintText(hint("gross_off", { change_kwh: 2, cause: "sign", method: "net" }), names);
    expect(text).toContain("name(sensor.meter) counted 2");
    expect(text).toContain("set the device’s power sensor to “None”");
  });

  it("falls back to the code of an unknown hint", () => {
    expect(hintText(hint("something_new"), names)).toBe("something_new");
  });
});

describe("hintReadme", () => {
  it("links the safety-net hints to their README section", () => {
    expect(hintReadme(hint("gross_off"))).toContain(`#${README_ANCHORS.gross_off}`);
    expect(hintReadme(hint("gross_off", { cause: "input" }))).toContain(`#${README_ANCHORS.gross_off_input}`);
    expect(hintReadme(hint("gross_unknown"))).toContain(`#${README_ANCHORS.gross_unknown}`);
    expect(hintReadme(hint("solar_term_short"))).toContain(`#${README_ANCHORS.solar_term}`);
    expect(hintReadme(hint("power_available"))).toBeNull();
  });
});
