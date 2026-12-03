import { de } from "./translations/de";
import { en } from "./translations/en";
import { fr } from "./translations/fr";
import { it } from "./translations/it";
import type { HaIssue, HomeAssistant, WSError } from "./types";

export type StringKey = keyof typeof en;
export type Translations = Record<StringKey, string>;

export const LANGUAGES: Record<string, Translations> = { de, en, fr, it };

/** The user's language: from Home Assistant, else from the page. */
function language(hass: HomeAssistant | undefined): string {
  return (
    hass?.locale.language ||
    (typeof document === "undefined" ? "" : document.documentElement.lang) ||
    "en"
  );
}

/** Translations for a language tag ("de-CH" falls back to "de", then English). */
function translations(tag: string): Translations {
  return LANGUAGES[tag] ?? LANGUAGES[tag.split("-")[0]] ?? en;
}

/**
 * The text of `key` in the user's language. A key missing there falls back to
 * English, and a key no language has (one built at runtime) is shown as is,
 * so a missing text never breaks rendering.
 */
export function localize(
  hass: HomeAssistant | undefined,
  key: StringKey,
  placeholders: Record<string, string> = {},
): string {
  const text: string | undefined = translations(language(hass))[key] ?? en[key];
  return (text ?? key).replace(
    /\{(\w+)\}/g,
    (match, name: string) => (name in placeholders ? placeholders[name] : match),
  );
}

/** Whether a translation exists for a key built at runtime. */
export function hasKey(key: string): key is StringKey {
  return key in en;
}

/** Locales for the number formats of the user profile (as the HA frontend does). */
const NUMBER_FORMAT_LOCALES: Record<string, string[] | undefined> = {
  comma_decimal: ["en-US", "en"],
  decimal_comma: ["de", "es", "it"],
  quote_decimal: ["de-CH"],
  space_comma: ["fr", "sv", "cs"],
  system: undefined,
};

/** Format a number following the number format of the user's HA profile. */
export function formatNumber(
  hass: HomeAssistant | undefined,
  value: number,
  maximumFractionDigits = 0,
): string {
  const numberFormat = hass?.locale.number_format ?? "language";
  const locales =
    numberFormat in NUMBER_FORMAT_LOCALES
      ? NUMBER_FORMAT_LOCALES[numberFormat]
      : numberFormat === "none"
        ? ["en-US"]
        : [language(hass)];
  try {
    return new Intl.NumberFormat(locales, {
      useGrouping: numberFormat !== "none",
      maximumFractionDigits,
    }).format(value);
  } catch {
    return String(value);
  }
}

/** Format a power in W, switching to kW from 1000 W and to MW from 1000 kW. */
export function formatPower(hass: HomeAssistant | undefined, watts: number): string {
  const abs = Math.abs(watts);
  if (abs >= 1_000_000) {
    return `${formatNumber(hass, watts / 1_000_000, 2)} MW`;
  }
  return abs >= 1000 ? `${formatNumber(hass, watts / 1000, 2)} kW` : `${formatNumber(hass, watts)} W`;
}

/** Format energy in kWh, switching to Wh below 1 kWh. */
export function formatEnergy(hass: HomeAssistant | undefined, kwh: number): string {
  const abs = Math.abs(kwh);
  if (abs < 1) {
    return `${formatNumber(hass, kwh * 1000)} Wh`;
  }
  // About three significant digits: 1.23, 12.3, 123 kWh.
  return `${formatNumber(hass, kwh, abs < 10 ? 2 : abs < 100 ? 1 : 0)} kWh`;
}

/** Format water given in `unit` ("L" or "gal"); litres switch to m³ from 1000 L. */
export function formatVolume(hass: HomeAssistant | undefined, value: number, unit: string): string {
  if (unit === "L" && Math.abs(value) >= 1000) {
    return `${formatNumber(hass, value / 1000, significant(value / 1000))} m³`;
  }
  return `${formatNumber(hass, value, significant(value))} ${unit}`;
}

/** Format a flow given in L/min, as gal/min when water is shown in gallons. */
export function formatFlow(hass: HomeAssistant | undefined, litresPerMinute: number, unit: string): string {
  const value = unit === "gal" ? litresPerMinute / 3.785411784 : litresPerMinute;
  return `${formatNumber(hass, value, significant(value))} ${unit}/min`;
}

/** Energy units a gas meter may be measured in; its period value comes in kWh. */
export const GAS_ENERGY_UNITS: readonly string[] = [
  "mWh", "Wh", "kWh", "MWh", "GWh", "TWh", "J", "kJ", "MJ", "GJ", "cal", "kcal", "Mcal", "Gcal", "thm",
];

/** Whether a gas meter with this unit is measured by energy rather than by volume. */
export function isEnergyUnit(unit: string | null | undefined): boolean {
  return typeof unit === "string" && GAS_ENERGY_UNITS.includes(unit);
}

/**
 * Format gas of a period: a meter measured by energy (`byEnergy`) in kWh,
 * else its volume in `volumeUnit` ("m³" or "ft³", as the backend sends it).
 */
export function formatGas(
  hass: HomeAssistant | undefined,
  value: number,
  byEnergy: boolean,
  volumeUnit: string,
): string {
  return byEnergy ? formatEnergy(hass, value) : formatVolume(hass, value, volumeUnit);
}

/**
 * Format a gas flow given in L/min per hour, as gas meters count it: m³/h,
 * or ft³/h when gas is shown in cubic feet. Never in gallons.
 */
export function formatGasFlow(hass: HomeAssistant | undefined, litresPerMinute: number, volumeUnit: string): string {
  const feet = volumeUnit === "ft³";
  const value = (litresPerMinute * 60) / (feet ? 28.316846592 : 1000);
  // A pilot flame's 0.003 m³/h must not read as 0.
  const small = value !== 0 && Math.abs(value) < 0.1;
  return `${formatNumber(hass, value, small ? 3 : significant(value))} ${feet ? "ft³" : "m³"}/h`;
}

/**
 * How a gas value summed over meters with these units is shown: in kWh
 * ("energy") when every known unit is an energy, by volume ("volume") when
 * none is, and not at all ("mixed") when m³ and kWh would be added up.
 * Unknown units do not count.
 */
export function gasSumKind(units: readonly (string | null | undefined)[]): "energy" | "volume" | "mixed" {
  const known = units.filter((u): u is string => !!u);
  const energy = known.filter(isEnergyUnit).length;
  if (energy === 0) {
    return "volume";
  }
  return energy === known.length ? "energy" : "mixed";
}

/** Decimals for about three significant digits: 1.23, 12.3, 123. */
function significant(value: number): number {
  const abs = Math.abs(value);
  return abs < 10 ? 2 : abs < 100 ? 1 : 0;
}

/** Format an ISO timestamp as local date and time. */
export function formatDateTime(hass: HomeAssistant | undefined, iso: string): string {
  try {
    return new Intl.DateTimeFormat(language(hass), {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/** The error message of a failed WebSocket call, translated if possible. */
export function errorText(hass: HomeAssistant | undefined, err: unknown): string {
  const error = (err ?? {}) as WSError;
  const key = `error_${error.translation_key ?? ""}`;
  if (error.translation_key && hasKey(key)) {
    const placeholders = Object.fromEntries(
      Object.entries(error.translation_placeholders ?? {}).map(([k, v]) => [k, String(v)]),
    );
    return localize(hass, key, placeholders);
  }
  return localize(hass, "error_unknown", { message: error.message ?? String(err) });
}

/**
 * A message of Home Assistant's energy check in HA's own words (from its
 * backend translations), with the affected sensors that are not the block's.
 */
export function haIssueText(hass: HomeAssistant | undefined, issue: HaIssue, blockStat: string): string {
  const title =
    hass?.localize?.(`component.energy.issues.${issue.type}.title`, issue.placeholders ?? undefined) ||
    issue.type;
  const others = issue.entities
    .filter(([entity]) => entity !== blockStat)
    .map(([entity, detail]) => (detail === null || detail === undefined ? entity : `${entity} (${String(detail)})`));
  return others.length ? `${title}: ${others.join(", ")}` : title;
}

/** "72 % covered by devices", "over 100 %" when the devices use more. */
export function coverageText(hass: HomeAssistant | undefined, ratio: number): string {
  if (ratio > 1) {
    return localize(hass, "coverage_over");
  }
  if (ratio > 0 && ratio < 0.01) {
    return localize(hass, "coverage_below_one");
  }
  return localize(hass, "coverage_percent", { percent: formatNumber(hass, Math.round(ratio * 100)) });
}
