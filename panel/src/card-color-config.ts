// The color keys of the card's configuration and how they are read. Kept apart
// from card-colors.ts, which turns them into CSS: the loader, which every
// dashboard page loads, only reads the configuration.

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
