// Display rules the panel and the dashboard card share: how a value of the
// diagram reads, how an edge is drawn (and when it is dashed), and the texts
// of untracked consumption and of a group's devices. Colours stay with the
// caller: the card has its own (`--efm-…`).

import { html, nothing, svg, type SVGTemplateResult, type TemplateResult } from "lit";
import { coverage, type TreeNode } from "./draft";
import { arrowHead, arrowSize, type Block, dashPattern, type Edge, edgePath, strokeWidth } from "./layout";
import {
  coverageText,
  formatEnergy,
  formatFlow,
  formatGas,
  formatGasFlow,
  formatNumber,
  formatPower,
  formatVolume,
  gasSumKind,
  isEnergyUnit,
  type StringKey,
} from "./localize";
import type { DeviceKind, HomeAssistant, HomeResult, Orientation } from "./types";

export type Translate = (key: StringKey, placeholders?: Record<string, string>) => string;

/**
 * "m³" or "ft³": the unit gas volumes (and gas flow, per hour) show in. The
 * backend sends the unit of the gas meters; an energy unit there says nothing
 * about volumes, so then the unit system decides.
 */
export function gasVolumeUnit(hass: HomeAssistant | undefined, sent: string | null | undefined): string {
  return sent && !isEnergyUnit(sent) ? sent : hass?.config?.unit_system?.volume === "gal" ? "ft³" : "m³";
}

/** What the value formatting needs to know of the panel or the card. */
export interface ValueFormat {
  hass: HomeAssistant | undefined;
  kind: DeviceKind;
  /** Power or flow now, else the energy or volume of a period. */
  now: boolean;
  waterUnit: string;
  gasUnit: string;
  /** The unit of a meter (gas: by energy or by volume). */
  unitOf: (stat: string) => string | null | undefined;
  /** Whether `stat` is a gas device or source of its own. */
  isMeter: (stat: string) => boolean;
  /** The gas sources (what Home measures) and the gas devices. */
  gasSources: string[];
  gasDevices: string[];
}

/**
 * A value of the diagram; `stat` is the meter it belongs to, `members` the
 * devices a group's value adds up. A gas value without a meter of its own
 * adds up meters: a group's members, else the gas sources, else the gas
 * devices; m³ and kWh together give "–".
 */
export function formatDiagramValue(format: ValueFormat, value: number, stat?: string, members?: string[]): string {
  const { hass, kind, now } = format;
  if (kind === "water") {
    return now ? formatFlow(hass, value, format.waterUnit) : formatVolume(hass, value, format.waterUnit);
  }
  if (kind === "gas") {
    if (now) {
      return formatGasFlow(hass, value, format.gasUnit);
    }
    const own = stat === undefined ? undefined : format.unitOf(stat);
    const summed = members ?? (format.gasSources.length ? format.gasSources : format.gasDevices);
    const sum = own || (stat !== undefined && format.isMeter(stat)) ? null : gasSumKind(summed.map(format.unitOf));
    if (sum === "mixed") {
      // A sum of m³ and kWh.
      return "–";
    }
    return formatGas(hass, value, own ? isEnergyUnit(own) : sum === "energy", format.gasUnit);
  }
  return now ? formatPower(hass, value) : formatEnergy(hass, value);
}

/** Dashed: untracked, without a value, and the home meter (it measures Home, it does not feed it). */
export function edgeDashed(edge: Edge, from: Block): boolean {
  return (
    edge.kind === "untracked" ||
    ((edge.kind === "device" || edge.kind === "group") && edge.power === null) ||
    (edge.kind === "source" && from.role === "home")
  );
}

/** The block of the source an edge belongs to (it may run either way of Home). */
export function edgeSource(edge: Edge, blocks: Map<string, Block>, homeId: string): Block | undefined {
  return blocks.get(edge.from === homeId ? edge.to : edge.from);
}

/**
 * An edge of the diagram in `color`, as wide as its value against `maxValue`.
 * The line ends just inside the base of the arrowhead (flat end), so it
 * neither pokes out of the tip nor leaves a gap.
 */
export function renderEdge(
  edge: Edge,
  blocks: Map<string, Block>,
  maxValue: number,
  orientation: Orientation | undefined,
  color: string,
): SVGTemplateResult | typeof nothing {
  const from = blocks.get(edge.from);
  const to = blocks.get(edge.to);
  if (!from || !to) {
    return nothing;
  }
  const width = strokeWidth(edge.power, maxValue);
  const head = arrowSize(width);
  return svg`<g class="edge edge-${edge.kind}" data-from=${edge.from} data-to=${edge.to}>
    <path
      d=${edgePath(from, to, head.length - 1, orientation)}
      fill="none"
      stroke=${color}
      stroke-width=${width}
      stroke-dasharray=${edgeDashed(edge, from) ? dashPattern(width) : "none"}
      stroke-linecap="butt"
    ></path>
    <polygon points=${arrowHead(from, to, head.half, head.length, orientation)} fill=${color}></polygon>
  </g>`;
}

/** The top-level devices without a value: their share is in the untracked value of Home. */
export function homeMissing(roots: TreeNode[], values: Map<string, number | null>): string[] {
  return roots.filter((node) => (values.get(node.stat) ?? null) === null).map((node) => node.stat);
}

/** «without TV» / «without 2 devices», and all names for the tooltip; null without missing devices. */
export function missingHint(names: string[], t: Translate): { text: string; title: string } | null {
  if (!names.length) {
    return null;
  }
  return {
    text:
      names.length === 1
        ? t("untracked_without_one", { name: names[0] })
        : t("untracked_without_many", { count: String(names.length) }),
    title: t("untracked_missing_title", { names: names.join(", ") }),
  };
}

/** "1 device", "4 devices". */
export function devicesCountText(count: number, t: Translate, hass: HomeAssistant | undefined): string {
  return count === 1 ? t("group_devices_one") : t("group_devices_other", { count: formatNumber(hass, count) });
}

/** What the line under Home needs to know of the panel or the card. */
export interface HomeLine {
  hass: HomeAssistant | undefined;
  t: Translate;
  format: (value: number) => string;
  /** The name of a source (a stale home meter). */
  name: (stat: string) => string;
  /** Whether Home has a meter of its own: then the sum of the devices is no measurement of Home. */
  hasMeter: boolean;
  /** The values of the top-level devices, for the share of Home they cover; null hides the share. */
  tops: (() => (number | null)[]) | null;
}

/**
 * Subtitle of Home: the home consumption (measured or calculated) with the
 * share the top-level devices cover, else the sum of the top-level devices
 * (`measured`); a stale home meter says so instead.
 */
export function homeText(
  home: HomeResult | null | undefined,
  measured: number | null,
  line: HomeLine,
): TemplateResult | typeof nothing {
  if (home?.stale) {
    return html`<span class="sub">${line.t("home_stale", { name: line.name(home.stale) })}</span>`;
  }
  if (home?.value == null && line.hasMeter) {
    return nothing;
  }
  const [key, value] =
    home?.value != null
      ? ([home.basis === "calculated" ? "home_calculated" : "home_measured", home.value] as const)
      : (["home_measured", measured] as const);
  if (value === null) {
    return nothing;
  }
  const ratio = home?.value != null && line.tops ? coverage(home.value, line.tops()) : null;
  return html`<span class="sub">${line.t(key, { power: line.format(value) })}</span>${ratio === null
      ? nothing
      : html`<span class="sub coverage">${coverageText(line.hass, ratio)}</span>`}`;
}
