// The panel's hints, apart from the draft: which event a safety-net hint is
// about, whether an admin dismissed it, its text and its README section.
// Whether a hint still fits the draft stays in the panel.

import type { Translate } from "./diagram-text";
import { formatDay, formatDayTime } from "./evidence";
import { formatEnergy, formatNumber, type StringKey } from "./localize";
import type { DismissedHint, HomeAssistant, Hint } from "./types";

/** The README on GitHub; hints link to its sections. */
const README_URL = "https://github.com/Skylolerr/ha-energy-flow-mapper";
/**
 * The safety-net hints: a dismissal names the event of its hint (this field
 * of `data`) and hides only that one, like the backend's `EVENT_KEYS`.
 */
const EVENT_KEYS: Record<string, "hour" | "day"> = {
  gross_off: "hour",
  gross_unknown: "hour",
  solar_term_short: "day",
  solar_term_high: "day",
};
/**
 * The README section each safety-net hint links to. The README must keep
 * headings that give exactly these anchors.
 */
export const README_ANCHORS = {
  gross_off: "if-a-gross-meter-falls-or-jumps",
  gross_off_input: "if-an-input-was-reset-or-replaced",
  gross_unknown: "gaps-in-a-gross-meter",
  solar_term: "solar-term-differs",
  solar_above: "the-meters-above-the-circuit",
} as const;

/** How a hint names what it is about. */
export interface HintNames {
  hass: HomeAssistant | undefined;
  t: Translate;
  /** The name of a device or source. */
  name: (stat: string) => string;
  /** The name of a sensor. */
  sensorName: (entityId: string) => string;
  /** The name of a solar source. */
  solarName: (stat: string) => string;
  /** Whether a statistic is a solar's counter. */
  isSolarMeter: (stat: string) => boolean;
  /** The meters of a rest of `parent` known to reset every day, named; "" for none. */
  dailyMeters: (parent: string) => string;
}

/** The role a hint names (a source's power hint), or null. */
export function hintRole(hint: Hint): string | null {
  const role = hint.data?.role;
  return typeof role === "string" ? role : null;
}

/**
 * What a dismissal of the hint is kept for, in its `role`: the source's role,
 * or for a meter above a solar its solars and how sure it is. So another solar
 * shows it again, and so does a doubt that became certain.
 */
export function dismissalRole(hint: Hint, verdict: unknown = hint.data?.verdict): string | null {
  if (hint.code !== "solar_above") {
    return hintRole(hint);
  }
  const { solar, also } = hint.data ?? {};
  return [verdict, ...[solar, ...(Array.isArray(also) ? also : [])].map(String).sort()].join(" ");
}

/** Whether a hint is a safety-net hint: a dismissal hides it for its event only. */
export function isSafetyNet(hint: Hint): boolean {
  return EVENT_KEYS[hint.code] !== undefined;
}

/** The event a safety-net hint is about (`{hour}` or `{day}`), or nothing for other hints. */
export function hintEvent(hint: Hint): { hour?: string; day?: string } {
  const key = EVENT_KEYS[hint.code];
  const value = key === undefined ? undefined : hint.data?.[key];
  return key !== undefined && typeof value === "string" ? { [key]: value } : {};
}

/**
 * The panel's own hints: they go when their cause is gone (the solar is
 * counted once again, a rest device is fixed, removed or updated).
 */
const PANEL_HINTS = new Set([
  "solar_elsewhere",
  "rest_problem",
  "rest_power_lost",
  "rest_removed_outside",
  "rest_power_unused",
  "rest_sync_failed",
]);

/** The text of each problem of a rest device, as `rest_status` names it. */
const REST_PROBLEM_KEYS: Record<string, StringKey> = {
  not_counting: "rest_problem_not_counting",
  pending: "rest_problem_pending",
  no_parent: "rest_problem_no_parent",
  no_children: "rest_problem_no_children",
  no_home: "rest_problem_no_home",
  external: "rest_problem_external",
  daily: "rest_problem_daily",
  id_taken: "rest_problem_id_taken",
};

/**
 * Whether a hint can be dismissed: a safety-net hint only with its event,
 * which the backend needs to keep the dismissal.
 */
export function canDismiss(hint: Hint): boolean {
  if (PANEL_HINTS.has(hint.code)) {
    return false;
  }
  return EVENT_KEYS[hint.code] === undefined || Object.keys(hintEvent(hint)).length > 0;
}

/**
 * Whether an admin dismissed the hint: same code, tab and statistic, the
 * same role (a dismissal without role only hides hints without one), and
 * for a safety-net hint the same event: a new step, gap or day shows again.
 */
export function isDismissed(hint: Hint, dismissed: readonly DismissedHint[]): boolean {
  const roles = [dismissalRole(hint)];
  if (hint.code === "solar_above") {
    // Who dismissed the certain hint does not want the doubt either.
    roles.push(dismissalRole(hint, "needs"));
  }
  const key = EVENT_KEYS[hint.code];
  const event = key === undefined ? undefined : hintEvent(hint)[key];
  return dismissed.some(
    (d) =>
      d.code === hint.code &&
      d.kind === hint.kind &&
      d.stat === hint.stat &&
      roles.includes(d.role ?? null) &&
      (key === undefined || (event !== undefined && d[key] === event)),
  );
}

/**
 * Whether a gross_off hint says the gross power of a meter made of energy
 * counters has the wrong sign: then setting the device's power to none is
 * the fix (the meter is right, and the backend stops comparing).
 */
export function signFixedByPower(hint: Hint): boolean {
  const data = hint.data ?? {};
  return hint.code === "gross_off" && data.cause === "sign" && data.method !== "power" && Number(data.change_kwh) >= 0;
}

/** The text of a hint. */
export function hintText(hint: Hint, names: HintNames): string {
  const { hass, t } = names;
  const data = hint.data ?? {};
  const entity = typeof data.entity_id === "string" ? names.sensorName(data.entity_id) : "";
  switch (hint.code) {
    case "returned_energy":
      return t(data.disabled === true ? "hint_returned_energy_disabled" : "hint_returned_energy", { entity });
    case "daily_in_sum": {
      const daily: string[] = Array.isArray(data.daily) ? data.daily.filter((s) => typeof s === "string") : [];
      return t("hint_daily_in_sum", { names: daily.map((stat) => names.sensorName(stat)).join(", ") });
    }
    case "power_available":
      return t(hint.kind === "electricity" ? "hint_power_available" : "hint_flow_available", { entity });
    case "gross_off":
      return grossOffText(hint, names);
    case "gross_unknown": {
      const input = typeof data.input === "string" ? data.input : null;
      return [
        t(data.method === "power" ? "hint_gross_unknown_power" : "hint_gross_unknown", {
          meter: names.name(hint.stat),
          length: minutesText(Number(data.minutes), names),
          ...hourText(data.hour, hass),
        }),
        input === null
          ? t("hint_gross_unknown_inputs")
          : t("hint_gross_unknown_input", { input: names.sensorName(input) }),
      ].join(" ");
    }
    case "rest_problem": {
      const parent = String(data.parent ?? "");
      const meters = data.problem === "daily" ? names.dailyMeters(parent) : "";
      if (meters) {
        return t("rest_problem_daily_meters", { name: names.name(hint.stat), meters });
      }
      return t(REST_PROBLEM_KEYS[String(data.problem)] ?? "rest_problem_unknown", {
        name: names.name(hint.stat),
        parent: parent === "home" ? t("home") : names.name(parent),
      });
    }
    case "rest_power_lost":
      return data.parent === "home"
        ? t("rest_problem_power_home", { name: names.name(hint.stat) })
        : t("rest_problem_power", { name: names.name(hint.stat), parent: names.name(String(data.parent ?? "")) });
    case "rest_removed_outside":
      return t("rest_removed_outside", { name: names.name(String(data.rest)) });
    case "rest_power_unused":
      return t("rest_power_unused", { name: names.name(hint.stat), power: names.sensorName(String(data.power)) });
    case "rest_sync_failed":
      return t("rest_sync_failed", { name: names.name(String(data.rest)) });
    case "solar_elsewhere":
      return t("hint_solar_elsewhere", {
        solar: names.solarName(String(data.solar)),
        device: names.name(String(data.placed_at)),
      });
    case "solar_above": {
      const also: string[] = Array.isArray(data.also) ? data.also.filter((s) => typeof s === "string") : [];
      const what = { solar: names.solarName(String(data.solar)), device: names.name(String(data.placed_at)) };
      return [
        data.placed_at === hint.stat
          ? t("hint_solar_here", what)
          : t(
              data.verdict === "needs"
                ? "hint_solar_above"
                : data.why === "mismatch"
                  ? "hint_solar_above_mismatch"
                  : "hint_solar_above_unclear",
              what,
            ),
        ...(also.length
          ? [t("hint_solar_above_also", { solars: also.map((stat) => names.solarName(stat)).join(", ") })]
          : []),
      ].join(" ");
    }
    case "solar_term_short":
    case "solar_term_high":
      return t(hint.code === "solar_term_short" ? "hint_solar_term_short" : "hint_solar_term_high", {
        date: formatDay(hass, String(data.day ?? "")),
        term: entity,
        term_energy: formatEnergy(hass, Number(data.term_kwh)),
        source_energy: formatEnergy(hass, Number(data.source_kwh)),
      });
    default:
      return hint.code;
  }
}

/** «14:00» and «23.11.» of a hint's hour, in Home Assistant's time zone. */
function hourText(hour: unknown, hass: HomeAssistant | undefined): { date: string; time: string } {
  return typeof hour === "string" ? formatDayTime(hass, hour) : { date: "", time: "" };
}

/** «90 min», or from two hours on «5 h». */
function minutesText(minutes: number, { hass, t }: HintNames): string {
  return minutes < 120
    ? t("hint_minutes", { count: formatNumber(hass, minutes) })
    : t("hint_hours", { count: formatNumber(hass, minutes / 60, 1) });
}

/**
 * A gross meter that left its gross power: what it counted in which hour,
 * then the likely cause (`cause`, from the backend) and what to do.
 */
function grossOffText(hint: Hint, names: HintNames): string {
  const { hass, t } = names;
  const data = hint.data ?? {};
  const change = Number(data.change_kwh);
  const power = typeof data.power_kwh === "number" ? data.power_kwh : null;
  const what = {
    meter: names.name(hint.stat),
    change: formatEnergy(hass, change),
    drop: formatEnergy(hass, -change),
    power: power === null ? "" : formatEnergy(hass, power),
    ...hourText(data.hour, hass),
  };
  const step =
    change < 0
      ? power === null
        ? "hint_gross_off_down"
        : "hint_gross_off_down_power"
      : power === null
        ? "hint_gross_off_counted"
        : data.direction === "jump"
          ? "hint_gross_off_more"
          : "hint_gross_off_less";
  return `${t(step, what)} ${t(grossOffCause(hint, names), {
    input: typeof data.input === "string" ? names.sensorName(data.input) : "",
  })}`;
}

/** The sentence of a gross_off hint's cause, with its way forward. */
function grossOffCause(hint: Hint, names: HintNames): StringKey {
  const data = hint.data ?? {};
  if (data.cause === "input") {
    // A meter that counts both ways may also fall through export; a solar's counter may not.
    return data.method === "net" && !names.isSolarMeter(String(data.input))
      ? "hint_gross_off_input_net"
      : "hint_gross_off_input";
  }
  if (data.cause === "solar_term") {
    return "hint_gross_off_solar_term";
  }
  // A gross meter built from energy counters that went below 0 is built wrong.
  if (data.method !== "power" && Number(data.change_kwh) < 0) {
    return "hint_gross_off_below_zero";
  }
  if (data.cause === "sign") {
    // From power counts its gross power: then the meter is wrong as well.
    return data.method === "power" ? "hint_gross_off_sign_power" : "hint_gross_off_sign";
  }
  return "hint_gross_off_unclear";
}

/** The README section a hint links to, or null. */
export function hintReadme(hint: Hint): string | null {
  switch (hint.code) {
    case "gross_off":
      return `${README_URL}#${hint.data?.cause === "input" ? README_ANCHORS.gross_off_input : README_ANCHORS.gross_off}`;
    case "gross_unknown":
      return `${README_URL}#${README_ANCHORS.gross_unknown}`;
    case "solar_term_short":
    case "solar_term_high":
      return `${README_URL}#${README_ANCHORS.solar_term}`;
    case "solar_above":
      return `${README_URL}#${README_ANCHORS.solar_above}`;
    default:
      return null;
  }
}
