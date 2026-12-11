// Colors of the dashboard card. A card may set its own colors; each becomes a
// CSS variable on the diagram (`--efm-…`), which the card's styles read with
// today's theme color as the fallback. Themes and card-mod can set the same
// variables; a color set in the card wins.

import { SOURCE_COLORS } from "./layout";
import type { DeviceKind } from "./types";

export const COLOR_KEYS = ["devices", "groups", "background", "border", "text"] as const;
export const SOURCE_COLOR_KEYS = [
  "grid_import",
  "grid_export",
  "solar",
  "battery_charge",
  "battery_discharge",
  "water",
  "gas",
] as const;

export type ColorKey = (typeof COLOR_KEYS)[number];
export type SourceColorKey = (typeof SOURCE_COLOR_KEYS)[number];
export type CardColors = Partial<Record<ColorKey, string>>;
export type CardSourceColors = Partial<Record<SourceColorKey, string>>;

/** The theme colors of Home Assistant's color picker (as the tile card). */
const THEME_COLORS = new Set([
  "primary",
  "accent",
  "red",
  "pink",
  "purple",
  "deep-purple",
  "indigo",
  "blue",
  "light-blue",
  "cyan",
  "teal",
  "green",
  "light-green",
  "lime",
  "yellow",
  "amber",
  "orange",
  "deep-orange",
  "brown",
  "light-grey",
  "grey",
  "dark-grey",
  "blue-grey",
  "black",
  "white",
]);

const COLOR_VARIABLES: Record<ColorKey, string> = {
  devices: "--efm-device-color",
  groups: "--efm-group-color",
  background: "--efm-block-background",
  border: "--efm-block-border",
  text: "--efm-text-color",
};

/** The variable of a source color: `grid_import` → `--efm-grid-import-color`. */
function sourceVariable(key: SourceColorKey): string {
  return `--efm-${key.replace(/_/g, "-")}-color`;
}

/** Which source color a block of a role reads (as `SOURCE_COLORS`, plus the battery directions). */
const ROLE_KEYS: Record<string, SourceColorKey> = {
  import: "grid_import",
  export: "grid_export",
  production: "solar",
  battery: "battery_discharge",
  discharge: "battery_discharge",
  to_home: "battery_discharge",
  to_grid: "battery_discharge",
  charge: "battery_charge",
  from_grid: "battery_charge",
  from_solar: "battery_charge",
  gas: "gas",
  consumption: "gas",
  water: "water",
};

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
// Only numbers, units and separators inside: nothing that could leave the style.
const FUNCTIONAL = /^(?:rgba?|hsla?)\([0-9.,%\s/]+\)$/i;
// The named colors of CSS (theme names above win where both exist, as in Home Assistant).
const NAMED_COLORS = new Set(
  [
    "aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown ",
    "burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue ",
    "darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange ",
    "darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise ",
    "darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia ",
    "gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ",
    "ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan ",
    "lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue ",
    "lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon ",
    "mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue ",
    "mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin ",
    "navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen ",
    "paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red ",
    "rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue ",
    "slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white ",
    "whitesmoke yellow yellowgreen transparent currentcolor",
  ]
    .join("")
    .split(" "),
);

/** The source color keys the editor offers for a card of this kind. */
export function sourceColorKeys(kind: DeviceKind): SourceColorKey[] {
  if (kind === "water") {
    return ["water"];
  }
  if (kind === "gas") {
    return ["gas"];
  }
  return ["grid_import", "grid_export", "solar", "battery_charge", "battery_discharge"];
}

/** Characters and functions that could leave the inline style or load something. */
const UNSAFE = /[;{}<>"'\\]|\/\*|\b(?:url|expression|var|attr|env|image|element)\s*\(/i;

/**
 * A color of the card as CSS: a theme color name becomes its theme variable
 * (follows light and dark), an own color stays as it is. Anything else – also
 * a value that could leave the inline style – gives null and is ignored. In the
 * browser, CSS itself decides what an own color is (so a half-typed `rgb(1,2)`
 * is ignored and `oklch()` works); without it, a list of known forms does.
 */
export function cssColor(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const color = value.trim();
  const name = color.toLowerCase();
  if (THEME_COLORS.has(name)) {
    return `var(--${name}-color)`;
  }
  if (!color || UNSAFE.test(color)) {
    return null;
  }
  const css = globalThis.CSS as typeof CSS | undefined;
  if (typeof css?.supports === "function") {
    return css.supports("color", color) ? color : null;
  }
  return HEX.test(color) || FUNCTIONAL.test(color) || NAMED_COLORS.has(name) ? color : null;
}

/** The inline style of the diagram: one variable per set, valid color; "" when none. */
export function colorStyle(colors?: CardColors, sources?: CardSourceColors): string {
  const parts: string[] = [];
  for (const key of COLOR_KEYS) {
    const color = cssColor(colors?.[key]);
    if (color === null) {
      continue;
    }
    parts.push(`${COLOR_VARIABLES[key]}:${color}`);
    if (key === "text") {
      parts.push(`--efm-secondary-text-color:color-mix(in srgb, ${color} 70%, transparent)`);
    }
  }
  for (const key of SOURCE_COLOR_KEYS) {
    const color = cssColor(sources?.[key]);
    if (color !== null) {
      parts.push(`${sourceVariable(key)}:${color}`);
    }
  }
  return parts.join(";");
}

/**
 * The color of a source of a role: its card variable, else today's color;
 * `missing` is today's color of a role `SOURCE_COLORS` lacks (blocks and arrows differ).
 */
export function cardSourceColor(role: string, missing = "var(--divider-color)"): string {
  const fallback = SOURCE_COLORS[role] ?? missing;
  const key = ROLE_KEYS[role];
  return key ? `var(${sourceVariable(key)}, ${fallback})` : fallback;
}

/** The RGB list other cards use (`[255, 0, 0]`) as a CSS color; null for anything else. */
function rgbList(value: unknown): string | null {
  if (
    !Array.isArray(value) ||
    value.length !== 3 ||
    !value.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)
  ) {
    return null;
  }
  return `rgb(${value.join(", ")})`;
}

/** Keep only the known keys with text values (an RGB list becomes `rgb(…)`); anything else is no color map. */
export function colorMap<K extends string>(value: unknown, keys: readonly K[]): Partial<Record<K, string>> | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }
  const raw = value as Record<string, unknown>;
  const result: Partial<Record<K, string>> = {};
  for (const key of keys) {
    const color = typeof raw[key] === "string" ? raw[key] : rgbList(raw[key]);
    if (color !== null) {
      result[key] = color;
    }
  }
  return result;
}
