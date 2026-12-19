// Configuration of the dashboard card. Shared by the loader (which checks it
// at once, so Home Assistant can show a wrong configuration) and the card.

import { COLOR_KEYS, colorMap, SOURCE_COLOR_KEYS, type CardColors, type CardSourceColors } from "./card-color-config";
import type { DeviceKind, Orientation, Period } from "./types";

export const CARD_TAG = "energy-flow-mapper-card";
export const CARD_VIEW_TAG = "energy-flow-mapper-card-view";
export const CARD_EDITOR_TAG = "energy-flow-mapper-card-editor";

/** Gas works only where Home Assistant has gas devices (2026.12 and newer); the card says so otherwise. */
export const CARD_KINDS: readonly DeviceKind[] = ["electricity", "water", "gas"];
export const CARD_PERIODS: readonly Period[] = ["now", "today", "week", "month"];
export const CARD_ORIENTATIONS: readonly Orientation[] = ["horizontal", "vertical"];

export interface CardConfig {
  type: string;
  /** Header; empty hides it, unset uses the name of the diagram. */
  title?: string;
  kind: DeviceKind;
  period: Period;
  /** Show only this device and everything below it. */
  root?: string;
  orientation: Orientation;
  show_sources: boolean;
  show_untracked: boolean;
  /** Show how much of the home the devices cover (electricity). */
  show_coverage: boolean;
  /** Mark helpers and external statistics (off by default). */
  show_types: boolean;
  /** Own colors of the card; unset ones follow the theme. */
  colors?: CardColors;
  /** Own colors of the sources; unset ones follow the theme. */
  source_colors?: CardSourceColors;
}

/** Check a configuration and fill in the defaults; throws for invalid values. */
export function cardConfig(config: unknown): CardConfig {
  if (typeof config !== "object" || config === null) {
    throw new Error("Invalid configuration");
  }
  const raw = config as Record<string, unknown>;
  const kind = raw.kind ?? "electricity";
  const period = raw.period ?? "today";
  const orientation = raw.orientation ?? "horizontal";
  if (!CARD_KINDS.includes(kind as DeviceKind)) {
    throw new Error(`kind must be one of: ${CARD_KINDS.join(", ")}`);
  }
  if (!CARD_PERIODS.includes(period as Period)) {
    throw new Error(`period must be one of: ${CARD_PERIODS.join(", ")}`);
  }
  if (!CARD_ORIENTATIONS.includes(orientation as Orientation)) {
    throw new Error(`orientation must be one of: ${CARD_ORIENTATIONS.join(", ")}`);
  }
  // YAML gives an empty value as null and a year as a number: an empty title
  // hides the header (as the editor does), an empty root shows everything.
  const text: Record<string, unknown> = {};
  for (const key of ["title", "root"]) {
    const value = raw[key];
    if (value === undefined || (value === null && key === "root")) {
      continue;
    }
    if (value === null) {
      text[key] = "";
    } else if (typeof value === "number") {
      text[key] = String(value);
    } else if (typeof value === "string") {
      text[key] = value;
    } else {
      throw new Error(`${key} must be text`);
    }
  }
  // Colors never break a card: a wrong shape or value is dropped.
  const colors = colorMap(raw.colors, COLOR_KEYS);
  const sourceColors = colorMap(raw.source_colors, SOURCE_COLOR_KEYS);
  const { colors: _colors, source_colors: _sourceColors, title: _title, root: _root, ...rest } = raw;
  return {
    ...(rest as Partial<CardConfig>),
    ...text,
    ...(colors ? { colors } : {}),
    ...(sourceColors ? { source_colors: sourceColors } : {}),
    type: String(raw.type ?? `custom:${CARD_TAG}`),
    kind: kind as DeviceKind,
    period: period as Period,
    orientation: orientation as Orientation,
    show_sources: raw.show_sources !== false,
    show_untracked: raw.show_untracked !== false,
    show_coverage: raw.show_coverage === true,
    show_types: raw.show_types === true,
  };
}
