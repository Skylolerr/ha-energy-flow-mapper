import { css, html, LitElement, nothing, type PropertyValues, type TemplateResult } from "lit";
import { keyed } from "lit/directives/keyed.js";

import {
  applySourceChanges,
  buildTree,
  coverage,
  canMove,
  countingRests,
  displayName,
  ambiguousDevices,
  homeNow,
  isBatteryDirection,
  mixedUnitParents,
  sourceNow,
  powerStats,
  replaceChanges,
  suggestionsFor,
  moveTargets,
  rateValue,
  sourceRows,
  type SourceRole,
  tabKind,
  kindField,
  type TreeNode,
  untracked,
  untrackedMissing,
  homeUntracked,
  freeSolars,
  solarDrop,
  devicesAbove,
  followPlaces,
  solarElsewhere,
  solarPlaces,
  SOLAR_AT_HOME,
  type SourceRow,
  restParent,
} from "./draft";
import { anonymize, diagramSize, diagramSvg, type ExportBlock, type ExportEdge, svgToPng } from "./export";
import {
  applyAllChanges,
  areaGroups,
  canGroup,
  displayTree,
  GROUP_PREFIX,
  groupBlockId,
  groupDevices,
  newGroupId,
} from "./groups";
import { icon, restIcon, typeIcon, typePath } from "./icons";
import { NEWS_KEY, NEWS_URL, NEWS_VERSION, showNews } from "./news";
import {
  REST_REASON_KEYS,
  type RestAuto,
  restAuto,
  restBlocked,
  restCheck,
  restChildren,
  restInputStats,
  restPowerLost,
  type RestPrefs,
  restStats,
} from "./rest";
import {
  devicesCountText,
  edgeDashed,
  edgeSource,
  formatDiagramValue,
  gasVolumeUnit,
  homeMissing,
  homeText,
  missingHint,
  renderEdge,
} from "./diagram-text";
import { NO_EVIDENCE } from "./evidence";
import {
  emptySumCheck,
  isSolarMeter,
  type SumCheck,
  type SumContext,
  sumHolders,
  sumMembers,
  sumOptions,
  sumParent,
  sumPeriodic,
  sumRates,
  sumReason,
  sumReplaceable,
  sumSaveFirst,
  sumSolar,
  sumStateClasses,
  sumUnchecked,
} from "./sum";
import {
  canDismiss,
  hintEvent,
  hintReadme,
  dismissalRole,
  hintRole,
  hintText,
  isDismissed,
  isSafetyNet,
  signFixedByPower,
} from "./hints";
import "./solar-setup";
import type { SolarCreatedDetail, SolarSetupContext, SolarSetupState } from "./solar-setup";
import {
  arrowHead,
  arrowSize,
  type Block,
  type Edge,
  edgePath,
  type Frame,
  HOME_ID,
  HOME_PLACEHOLDER_ROLES,
  layout,
  PLACEHOLDER_ROLES,
  SOURCE_COLORS,
  strokeWidth,
  WATER_PLACEHOLDER_ROLES,
  GAS_PLACEHOLDER_ROLES,
} from "./layout";
import {
  errorText,
  formatDateTime,
  formatFlow,
  formatGas,
  formatGasFlow,
  formatNumber,
  formatPower,
  haIssueText,
  hasKey,
  isEnergyUnit,
  localize,
  type StringKey,
} from "./localize";
import type {
  AssignRole,
  BackupEntry,
  ExportDocument,
  ImportCheckResult,
  Candidate,
  Change,
  ChildPair,
  DailyCheckResult,
  Device,
  DeviceKind,
  DiffEntry,
  DismissedHint,
  EnergyResult,
  Group,
  HaIssue,
  Hint,
  HomeAssistant,
  HomeResult,
  Issue,
  Orientation,
  Period,
  PowerConfig,
  SaveResult,
  Snapshot,
  Source,
  Tab,
  StatInfo,
  StatType,
  ValidateResult,
  WSError,
} from "./types";

export { errorText };

export const PANEL_TAG = "energy-flow-mapper-panel";
export const DOMAIN = "energy_flow_mapper";
export const TOAST_MS = 4000;
const HOME = "__home__";
export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 2.5;
/** Zoom the search uses at least, so the found device is readable. */
export const FIND_ZOOM = 0.9;
/** Minimum scale and lift (px above the finger) of the drag image on touch. */
export const TOUCH_DRAG_SCALE = 0.8;
export const TOUCH_DRAG_LIFT = 48;
/** Where this browser remembers the orientation of the diagram. */
const ORIENTATION_KEY = "energy_flow_mapper.orientation";
/** Where this browser remembers that the coverage at Home is switched off. */
const COVERAGE_KEY = "energy_flow_mapper.coverage";
const TYPE_MARKS_KEY = "energy_flow_mapper.helper_marks";
const FREE_COLLAPSED_KEY = "energy_flow_mapper.free_collapsed";
/** The unsaved draft of this browser, so leaving the panel does not lose it. */
const DRAFT_KEY = "energy_flow_mapper.draft";
interface KeptDraft {
  hash: string;
  changes: Change[];
  /** The undo step of each change; changes with the same number go back together. */
  steps?: number[];
}

interface Zoom {
  x: number;
  y: number;
  k: number;
}

export const TABS: Tab[] = ["electricity", "water", "gas"];

/**
 * A dragged device, free sensor, group (`stat` is then the block id
 * `group:<id>`) or solar block (`stat`: the solar's statistic; `free` from the
 * free sensors column).
 */
type Dragged = { kind: "device" | "candidate" | "group" | "solar"; stat: string; free?: boolean };

type Dialog =
  | { kind: "actions"; stat: string }
  | { kind: "move"; stat: string }
  | { kind: "add"; stat: string }
  | { kind: "rename"; stat: string }
  | { kind: "replace"; stat: string }
  /** A placed solar block: the solar and the device it feeds into. */
  | { kind: "solar_place"; solar: string; stat: string }
  /** Pick the circuit a solar feeds into, without dragging. */
  | { kind: "solar_pick"; solar: string }
  /** The save confirmation; `auto` are the changes the save adds for rest devices. */
  | { kind: "confirm"; result: ValidateResult | null; auto?: RestAuto }
  | { kind: "backups"; entries: BackupEntry[] }
  | { kind: "restore"; backup: BackupEntry; undo: boolean }
  | { kind: "import"; file: string; document: unknown; result: ImportCheckResult | null }
  | { kind: "candidates" }
  | { kind: "details" }
  | { kind: "menu" }
  | { kind: "source"; role: string; label: string; stat: string | null }
  | { kind: "assign"; role: AssignRole; replace?: string | null }
  | { kind: "battery"; discharge: string }
  | { kind: "integral"; stat: string }
  | { kind: "export"; hideNames: boolean }
  /** The actions of a group: rename, dissolve, sum meter. */
  | { kind: "group"; id: string }
  /** A new name for a group. */
  | { kind: "group_rename"; id: string }
  /**
   * A sum meter: from a group (its devices are fixed) or free from a device
   * (`origin`, whose parent the meter takes); `added` are the chosen sensors.
   * `replace` is false once the user unticks *Replace <device>*; `named` once
   * the user typed a name, which then stays when the members change.
   * `grossOk` are members that hold the solar which the user marked as gross
   * meters already (consumption with their own solar). `error` is why the
   * last *Create* failed; the dialog stays open with it.
   */
  | {
      kind: "sum";
      group: string | null;
      origin: string | null;
      added: string[];
      picking: boolean;
      replace?: boolean;
      named?: boolean;
      grossOk?: string[];
      error?: string;
    }
  /** The name of a new group made from the selected blocks. */
  | { kind: "group_name" }
  /** Discard a draft of several changes? */
  | { kind: "discard" }
  /**
   * The power (water, gas: flow) sensor of a device or a source. `first` and
   * `second` are the picked sensors ("" is none); `second` is only used by the
   * two-sensor variant of a grid or battery. `initial` is the change the
   * dialog would write unchanged, so OK without a change adds nothing.
   * `back` is the setup that opened it, opened again after OK.
   */
  | {
      kind: "power";
      target: PowerTarget;
      variant: PowerVariant;
      first: string;
      second: string;
      initial: string;
      back?: SolarDialog;
    }
  /**
   * "Solar feeds in here" for the electricity device `stat`; its own state
   * (solar, method, choices, preview, names) lives in `<efm-solar-setup>`.
   * `solar` is the solar source the user came with (from a sum), if any;
   * `resume` the setup's state when it comes back from a power dialog.
   */
  | { kind: "solar"; stat: string; solar?: string; resume?: SolarSetupState; place?: boolean }
  /** The menu of an untracked block, and of Home: make the untracked consumption a device. */
  | { kind: "untracked"; parent: string }
  /**
   * Create the rest device of `parent` (a device's statistic or HOME_ID); the
   * name is in `_renameValue`. `error` is why the last *Create* failed.
   */
  | { kind: "rest"; parent: string; error?: string };

type RestDialog = Extract<Dialog, { kind: "rest" }>;

type SolarDialog = Extract<Dialog, { kind: "solar" }>;

type SumDialog = Extract<Dialog, { kind: "sum" }>;
type PowerDialog = Extract<Dialog, { kind: "power" }>;

/** What a power dialog edits: a device of the tab, or one role of a source. */
export type PowerTarget = { kind: "device"; stat: string } | { kind: "source"; stat: string; role: SourceRole };

/** How a grid or battery reads its power, named like HA's dialog. */
type PowerVariant = "single" | "inverted" | "two";
const POWER_VARIANTS: readonly PowerVariant[] = ["single", "inverted", "two"];
const POWER_VARIANT_KEYS = {
  single: "power_variant_single",
  inverted: "power_variant_inverted",
  two: "power_variant_two",
} as const;
/** One sentence under each variant: what the sensor measures and which sign means what. */
const POWER_VARIANT_HINTS = {
  grid: {
    single: "power_variant_single_grid",
    inverted: "power_variant_inverted_grid",
    two: "power_variant_two_grid",
  },
  battery: {
    single: "power_variant_single_battery",
    inverted: "power_variant_inverted_battery",
    two: "power_variant_two_battery",
  },
} as const;

/** Source roles with a power (flow) sensor; grid and battery roles take a `power_config`. */
const POWER_ROLES: ReadonlySet<string> = new Set([
  "import",
  "export",
  "production",
  "discharge",
  "charge",
  "gas",
  "water",
  "home",
]);
const POWER_CONFIG_ROLES: ReadonlySet<string> = new Set(["import", "export", "discharge", "charge"]);

/** A sensor text of a `power_config`, or "" when it is not one. */
function sensorOf(config: Record<string, unknown>, key: string): string {
  const value = config[key];
  return typeof value === "string" ? value : "";
}

/** Errors whose `stat` may be a group id; the panel shows the group's name instead. */
const GROUP_ERRORS: ReadonlySet<string> = new Set(["unknown_group", "group_parents_differ", "group_loop", "group_exists"]);

/** Prefix of drop targets on sources: `src:<assign role>:<block id>`. */
const SOURCE_TARGET = "src:";
/** Colour of groups: their dashed blocks and frames. */
const GROUP_COLOR = "var(--accent-color, #ff9800)";

/** The assign role of a source block role, if sensors can be dropped on it. */
export function assignRole(role: string | undefined): AssignRole | null {
  switch (role) {
    case "import":
    case "export":
    case "production":
    case "battery":
    case "water":
    case "gas":
    case "home":
      return role;
    case "discharge":
    case "charge":
      return "battery";
    default:
      return null;
  }
}

/** Local date and time for a file name, like 2026-10-24-09-30-00. */
export function fileStamp(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, "0");
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
  ].join("-");
}

/** Offer a JSON document as a file download. */
export function downloadJson(filename: string, data: unknown): void {
  downloadBlob(filename, new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
}

/** Offer a file made in the browser as a download. */
export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** A choice this browser remembers, or null; storage may be blocked. */
function stored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Remember a choice in this browser; with blocked storage it lasts until the panel is opened again. */
function store(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Blocked storage: nothing to remember it in.
  }
}

/** The draft this browser kept; storage may be blocked or hold something broken. */
function keptDraft(): KeptDraft | null {
  try {
    const value = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null") as KeptDraft | null;
    return value && typeof value.hash === "string" && Array.isArray(value.changes) ? value : null;
  } catch {
    return null;
  }
}

/** Keep the draft for these settings in this browser, or forget it when empty. */
function keepDraft(hash: string, changes: Change[], steps: number[] = []): void {
  try {
    if (changes.length) {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ hash, changes, steps }));
    } else {
      localStorage.removeItem(DRAFT_KEY);
    }
  } catch {
    // Without storage the draft lives as long as the panel.
  }
}

/** Whether `group` is the group `id` or lies inside it (through its enclosing groups). */
function within(groups: Group[], group: Group, id: string): boolean {
  const seen = new Set<string>();
  let current: Group | undefined = group;
  while (current !== undefined && !seen.has(current.id)) {
    if (current.id === id) {
      return true;
    }
    seen.add(current.id);
    const enclosing: string | null = current.group;
    current = groups.find((g) => g.id === enclosing);
  }
  return false;
}

/** Navigate inside the Home Assistant frontend without reloading the page. */
function navigate(path: string): void {
  history.pushState(null, "", path);
  window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
}

export class EnergyFlowMapperPanel extends LitElement {
  static override properties = {
    hass: { attribute: false },
    // Reflected: the phone layout sizes the host to the screen (:host([narrow])).
    narrow: { type: Boolean, reflect: true },
    _snapshot: { state: true },
    _loadError: { state: true },
    _changes: { state: true },
    _validation: { state: true },
    _selected: { state: true },
    _collapsed: { state: true },
    _dragged: { state: true },
    _dropTarget: { state: true },
    _search: { state: true },
    _dialog: { state: true },
    _busy: { state: true },
    _restFailed: { state: true },
    _toast: { state: true },
    _renameValue: { state: true },
    _zoom: { state: true },
    _period: { state: true },
    _orientation: { state: true },
    _coverage: { state: true },
    _typeMarks: { state: true },
    _freeCollapsed: { state: true },
    _news: { state: true },
    _ignored: { state: true },
    _dismissed: { state: true },
    _places: { state: true },
    _energy: { state: true },
    _tab: { state: true },
    _find: { state: true },
    _findIndex: { state: true },
    _multi: { state: true },
    _selectMode: { state: true },
    _toolsOpen: { state: true },
    _helpOpen: { state: true },
    _sumCheck: { state: true },
  };

  // Reactive properties are declared and set in the constructor, because
  // class fields would shadow Lit's accessors.
  declare hass?: HomeAssistant;
  declare narrow: boolean;

  declare _snapshot: Snapshot | null;
  declare _loadError: string | null;
  declare _changes: Change[];
  declare _validation: ValidateResult | null;
  declare _selected: string | null;
  /** Whether Home Assistant's texts for its energy check were requested. */
  private _haTexts = false;
  /** Whether an image is being made (a second click does nothing). */
  private _exporting = false;
  /** The suggestions of the last draft, so blocks do not compute them again. */
  private _suggestionMemo: { key: unknown[]; value: ChildPair[] } | null = null;
  /** The devices and groups of each list with the draft applied, per snapshot and draft. */
  private _draftMemo = new Map<DeviceKind, { key: unknown[]; value: { devices: Device[]; groups: Group[] } }>();
  /** Changes made by one user action share a step; undo takes the step back as a whole. */
  private _steps = new WeakMap<Change, object>();
  /** Group ids this panel has shown or made; only unseen saved groups start collapsed. */
  private _seenGroups = new Set<string>();
  /** Names of the groups of all settings loaded, for errors about a group that is gone. */
  private _groupNames = new Map<string, string>();
  /** Turns the picture of the diagram into a PNG; replaced in tests. */
  _toPng: (svg: string, width: number, height: number) => Promise<Blob> = svgToPng;
  declare _collapsed: Set<string>;
  declare _dragged: Dragged | null;
  declare _dropTarget: string | null;
  declare _search: string;
  declare _dialog: Dialog | null;
  declare _busy: boolean;
  /** The rest devices whose helpers the last write could not update (hints with Retry). */
  declare _restFailed: string[];
  declare _toast: string | null;
  declare _renameValue: string;
  declare _zoom: Zoom;
  declare _period: Period;
  declare _orientation: Orientation;
  declare _coverage: boolean;
  declare _typeMarks: boolean;
  declare _freeCollapsed: boolean;
  /** Whether the line about the update is shown; null until the settings are loaded. */
  declare _news: boolean | null;
  /** Suggestions an admin ignored, stored in Home Assistant. */
  declare _ignored: ChildPair[];
  /** Hints an admin dismissed for good, stored in Home Assistant. */
  declare _dismissed: DismissedHint[];
  /** Where each solar feeds in (solar → meter), written at once by `place_solar`. */
  declare _places: Record<string, string>;
  /** Gross meters made since the page opened → the meter each was made for. */
  private readonly _standsIn = new Map<string, string>();
  /** Energy of the current period and draft; null for "now" or while loading. */
  declare _energy: EnergyResult | null;
  /** The tab shown: electricity, water or gas. */
  declare _tab: Tab;
  /** Text searched in the diagram, and which match is shown. */
  declare _find: string;
  declare _findIndex: number;
  /** Blocks selected for grouping: device statistics and group block ids. */
  declare _multi: Set<string>;
  /** Touch mode in which a tap selects a block for grouping (like Ctrl+click). */
  declare _selectMode: boolean;
  /** On a phone the diagram's tools and its help text are folded away until opened. */
  declare _toolsOpen: boolean;
  declare _helpOpen: boolean;
  /** The check of the open sum dialog's members for periodic meters. */
  declare _sumCheck: SumCheck;

  private _loading = false;
  /** Whether the kept draft was looked at; until then nothing is stored. */
  private _draftChecked = false;
  private _validateRequest = 0;
  private _energyRequest = 0;
  /**
   * Counts sum dialogs opened and dialogs closed; a late answer (a member check
   * or a created sum) for an earlier one is dropped.
   */
  private _sumSession = 0;
  /** The setup left for a sensor's settings, to open again as it was. */
  private _setupResume: SolarDialog | null = null;
  private _toastTimer: ReturnType<typeof setTimeout> | undefined;
  private _fitted = false;
  /** The diagram follows the viewport size until the user zooms or pans. */
  _autoFit = true;
  private _resizeObserver?: ResizeObserver;
  private _observed: Element | null = null;
  private _footerObserver?: ResizeObserver;
  private _observedFooter: Element | null = null;
  private _pointers = new Map<number, { x: number; y: number }>();
  /** Pointer type of the last press, to tell touch drags from mouse drags. */
  _pointerType = "mouse";

  constructor() {
    super();
    this.narrow = false;
    this._snapshot = null;
    this._loadError = null;
    this._changes = [];
    this._validation = null;
    this._selected = null;
    this._collapsed = new Set();
    this._dragged = null;
    this._dropTarget = null;
    this._search = "";
    this._dialog = null;
    this._busy = false;
    this._toast = null;
    this._renameValue = "";
    this._zoom = { x: 0, y: 0, k: 1 };
    this._period = "now";
    // Coverage is on unless switched off; the other switches are off unless switched on.
    this._orientation = stored(ORIENTATION_KEY) === "vertical" ? "vertical" : "horizontal";
    this._coverage = stored(COVERAGE_KEY) !== "off";
    this._typeMarks = stored(TYPE_MARKS_KEY) === "on";
    this._freeCollapsed = stored(FREE_COLLAPSED_KEY) === "on";
    this._news = null;
    this._ignored = [];
    this._dismissed = [];
    this._restFailed = [];
    this._places = {};
    this._energy = null;
    this._tab = "electricity";
    this._find = "";
    this._findIndex = 0;
    this._multi = new Set();
    this._selectMode = false;
    this._toolsOpen = false;
    this._helpOpen = false;
    this._sumCheck = emptySumCheck();
  }

  /**
   * Ctrl+Z (Cmd+Z) takes back the last change of the draft: in the panel or
   * with nothing focused, never in a text field or editor, nor in another
   * element such as a Home Assistant dialog the panel opened.
   */
  private _onKeyDown = (event: KeyboardEvent): void => {
    const path = event.composedPath();
    const first = path[0];
    const target = first instanceof HTMLElement ? first : undefined;
    // Not an element (window, document) or the page itself: nothing is focused.
    const nowhere = !target || target === document.body || target === document.documentElement;
    const editing =
      !!target && (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable === true);
    if (
      (event.ctrlKey || event.metaKey) &&
      !event.shiftKey &&
      event.key.toLowerCase() === "z" &&
      !this._dialog &&
      this._changes.length > 0 &&
      (nowhere || path.includes(this)) &&
      !editing
    ) {
      event.preventDefault();
      this._undoChange();
    }
  };

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener("keydown", this._onKeyDown);
    window.addEventListener("dialog-closed", this._onHaDialogClosed);
  }

  private _t(key: StringKey, placeholders: Record<string, string> = {}): string {
    return localize(this.hass, key, placeholders);
  }

  /** `_t` for child elements; one function, so passing it does not update them. */
  private _localize = (key: StringKey, placeholders: Record<string, string> = {}): string => this._t(key, placeholders);

  // --- data ---------------------------------------------------------------

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("hass") && this.hass && !this._snapshot && !this._loading && !this._loadError) {
      void this._load();
    }
    // Groups made in the draft stay expanded once saved.
    if (changed.has("_changes")) {
      for (const change of this._changes) {
        if (change.type === "create_group") {
          this._seenGroups.add(change.id);
        }
      }
    }
    // The members of an open sum are checked for periodic meters, again when they change.
    if (this._dialog?.kind === "sum") {
      const sum = this._sumContext();
      const { all } = sumMembers(sum, this._dialog);
      const { evidence, failed, pending } = this._sumCheck;
      const missing = all.filter((stat) => !(stat in evidence) && !failed.includes(stat) && !pending.includes(stat));
      if (missing.length > 0 && sumSolar(sum, all, this._dialog.grossOk) === null) {
        void this._checkSum(missing);
      }
    }
    // Every meter an open rest dialog counts (the parent or Home's sources, and
    // the devices it subtracts) is checked the same way.
    if (this._dialog?.kind === "rest") {
      const { evidence, failed, pending } = this._sumCheck;
      const missing = restInputStats(this._restPrefs(), this._dialog.parent, [...this._rests()]).filter(
        (stat) => !(stat in evidence) && !failed.includes(stat) && !pending.includes(stat),
      );
      if (missing.length > 0) {
        void this._checkSum(missing);
      }
    }
    // Selected blocks the draft no longer has (undo, removed) leave the selection.
    if ((changed.has("_changes") || changed.has("_snapshot")) && this._multi.size) {
      const devices = this.draft;
      const groups = this._groups;
      const kept = [...this._multi].filter((id) =>
        id.startsWith(GROUP_PREFIX)
          ? groups.some((g) => groupBlockId(g.id) === id)
          : devices.some((d) => d.stat_consumption === id),
      );
      if (kept.length !== this._multi.size) {
        this._multi = new Set(kept);
      }
    }
  }

  async _load(): Promise<void> {
    if (!this.hass) {
      return;
    }
    this._loading = true;
    try {
      this._snapshot = await this.hass.callWS<Snapshot>({ type: `${DOMAIN}/get` });
      this._loadError = null;
      this._ignored = this._snapshot.ignored_suggestions ?? [];
      this._dismissed = this._snapshot.dismissed_hints ?? [];
      this._places = this._snapshot.solar_places ?? {};
      this._checkNews(this._snapshot.used === true);
      this._collapseGroups(this._snapshot);
      this._restoreDraft(this._snapshot.hash);
      // A draft kept over a reload (conflict) now belongs to the new settings.
      this._keepDraft();
      this._loadHaTexts();
    } catch (err) {
      this._loadError = errorText(this.hass, err);
    } finally {
      this._loading = false;
    }
    await Promise.all([this._validate(), this._loadEnergy()]);
  }

  /**
   * Saved groups this panel has not seen yet start collapsed. Groups the user
   * expanded or made in this panel stay as they are across reloads.
   */
  private _collapseGroups(snapshot: Snapshot): void {
    for (const group of Object.values(snapshot.groups ?? {}).flatMap((groups) => groups ?? [])) {
      this._groupNames.set(group.id, group.name);
    }
    const ids = Object.values(snapshot.groups ?? {})
      .flatMap((groups) => (groups ?? []).map((g) => g.id))
      .filter((id) => !this._seenGroups.has(id));
    for (const id of ids) {
      this._seenGroups.add(id);
    }
    if (ids.length) {
      this._collapsed = new Set([...this._collapsed, ...ids.map(groupBlockId)]);
    }
  }

  /**
   * Bring back the draft kept when the panel was left, once per panel. A
   * draft for settings that changed meanwhile cannot be applied and is dropped.
   */
  private _restoreDraft(hash: string): void {
    if (this._draftChecked) {
      return;
    }
    this._draftChecked = true;
    const kept = keptDraft();
    if (!kept || this._changes.length) {
      return;
    }
    if (kept.hash === hash) {
      this._restoreSteps(kept);
      this._changes = kept.changes;
      this._showToast(this._t("draft_restored"));
    } else {
      keepDraft(hash, []);
      this._showToast(this._t("draft_outdated"));
    }
  }

  /** Bundle the changes of a kept draft into their undo steps again (none: one each). */
  private _restoreSteps(kept: KeptDraft): void {
    const steps = kept.steps;
    if (!Array.isArray(steps) || steps.length !== kept.changes.length) {
      return;
    }
    let start = 0;
    for (let index = 1; index <= steps.length; index++) {
      if (index === steps.length || steps[index] !== steps[start]) {
        this._bundle(kept.changes.slice(start, index));
        start = index;
      }
    }
  }

  /** Keep the draft in this browser for the loaded settings, once it was checked. */
  private _keepDraft(): void {
    if (!this._draftChecked || !this._snapshot) {
      return;
    }
    // Number the undo steps: changes of one user action share a number.
    const steps: number[] = [];
    let previous: object | undefined;
    for (const [index, change] of this._changes.entries()) {
      const step = this._steps.get(change);
      steps.push(index > 0 && step !== undefined && step === previous ? steps[index - 1] : index);
      previous = step;
    }
    keepDraft(this._snapshot.hash, this._changes, steps);
  }

  /** Load Home Assistant's texts for its energy check, once. */
  private _loadHaTexts(): void {
    if (this._haTexts || !this.hass?.loadBackendTranslation) {
      return;
    }
    this._haTexts = true;
    this.hass
      .loadBackendTranslation("issues", "energy")
      .then(() => this.requestUpdate())
      .catch(() => {
        // Tried again with the next load.
        this._haTexts = false;
      });
  }

  /** Show live power ("now") or the energy of a period. */
  setPeriod(period: Period): void {
    this._period = period;
    this._energy = null;
    void this._loadEnergy();
  }

  /** Fetch the energy of the period for the draft; outdated answers are ignored. */
  async _loadEnergy(): Promise<void> {
    const request = ++this._energyRequest;
    if (!this.hass || !this._snapshot || this._period === "now") {
      this._energy = null;
      return;
    }
    try {
      const result = await this.hass.callWS<EnergyResult>({
        type: `${DOMAIN}/energy`,
        period: this._period,
        ...(this._changes.length
          ? { base_hash: this._snapshot.hash, changes: this._changes }
          : {}),
      });
      if (request === this._energyRequest) {
        this._energy = result;
      }
    } catch (err) {
      if (request === this._energyRequest) {
        await this._handleError(err);
      }
    }
  }

  /** Switch between the electricity, water and gas tabs. */
  setTab(tab: Tab): void {
    if (tab === this._tab) {
      return;
    }
    this._tab = tab;
    this._selected = null;
    this._multi = new Set();
    this._selectMode = false;
    this._find = "";
    this._findIndex = 0;
    this._autoFit = true;
    this._fitted = false;
  }

  /**
   * Values shown in the diagram: power in W (water, gas: flow in L/min), or
   * for a period energy in kWh (water and gas in the units of the energy result).
   */
  _values(devices: Device[]): Map<string, number | null> {
    if (this._period === "now") {
      const kind = this._deviceKind();
      return new Map(
        devices.map((d) => [d.stat_consumption, this.hass ? rateValue(this.hass, d.stat_rate, kind) : null]),
      );
    }
    const energy = this._energy?.energy ?? {};
    return new Map(devices.map((d) => [d.stat_consumption, energy[d.stat_consumption] ?? null]));
  }

  /** "L" or "gal": how water is shown. */
  _waterUnit(): string {
    return this._energy?.water_unit ?? (this.hass?.config?.unit_system?.volume === "gal" ? "gal" : "L");
  }

  /** "m³" or "ft³": how gas volumes (and gas flow, per hour) are shown. */
  _gasUnit(): string {
    return gasVolumeUnit(this.hass, this._energy?.gas_unit);
  }

  /**
   * Gas devices of a period whose children count in another kind of unit
   * (m³ and kWh): their untracked value would mean nothing.
   */
  private _gasMixed(roots: TreeNode[]): Set<string> {
    if (this._deviceKind() !== "gas" || this._period === "now") {
      return new Set();
    }
    return mixedUnitParents(roots, (stat) => {
      const unit = this._info(stat)?.unit;
      return unit ? isEnergyUnit(unit) : null;
    });
  }

  /**
   * Format a value of `_values` for the current period and tab; `stat` is the
   * meter it belongs to, `members` the devices a group's value adds up.
   */
  _formatValue(value: number, stat?: string, members?: string[]): string {
    const kind = this._deviceKind();
    const now = this._period === "now";
    // Only a gas period needs the gas meters (whether a sum mixes m³ and kWh).
    const gas = kind === "gas" && !now;
    const gasSources = gas
      ? this.draftSources
          .filter((source) => source.type === "gas" && typeof source.stat_energy_from === "string")
          .map((source) => source.stat_energy_from!)
      : [];
    const gasDevices = gas ? this.draftOf("gas").map((d) => d.stat_consumption) : [];
    return formatDiagramValue(
      {
        hass: this.hass,
        kind,
        now,
        waterUnit: this._waterUnit(),
        gasUnit: this._gasUnit(),
        unitOf: (meter) => this._info(meter)?.unit,
        isMeter: (meter) =>
          gasDevices.includes(meter) || this.draftSources.some((source) => source.stat_energy_from === meter),
        gasSources,
        gasDevices,
      },
      value,
      stat,
      members,
    );
  }

  /**
   * The devices and groups of a list with the draft applied, in order: a
   * `move_group` moves devices, so the devices come from here too.
   */
  private _draftState(kind: DeviceKind): { devices: Device[]; groups: Group[] } {
    const key = [this._snapshot, this._changes];
    const memo = this._draftMemo.get(kind);
    if (memo && memo.key.every((part, i) => part === key[i])) {
      return memo.value;
    }
    const prefs = this._snapshot?.prefs;
    const devices = {
      electricity: prefs?.device_consumption,
      water: prefs?.device_consumption_water,
      gas: prefs?.device_consumption_gas,
    }[kind];
    const value = applyAllChanges(
      devices ?? [],
      this._snapshot?.groups?.[kind] ?? [],
      this._changes,
      kind,
      prefs?.energy_sources ?? [],
    );
    this._draftMemo.set(kind, { key, value });
    return value;
  }

  /** The device list of a tab with the draft applied. */
  draftOf(kind: DeviceKind): Device[] {
    return this._draftState(kind).devices;
  }

  /** The groups of a list with the draft applied. */
  groupsOf(kind: DeviceKind): Group[] {
    return this._draftState(kind).groups;
  }

  /** The groups of the current tab with the draft applied; none on a gas tab without devices. */
  get _groups(): Group[] {
    return this._hasDevices() ? this.groupsOf(this._tab) : [];
  }

  /** The device list of the current tab with the draft applied; none on a gas tab without devices. */
  get draft(): Device[] {
    return this._hasDevices() ? this.draftOf(this._tab) : [];
  }

  /** Whether Home Assistant has gas devices (2026.12 and newer). */
  private _gasDevices(): boolean {
    return this._snapshot?.gas_devices_supported === true;
  }

  /** Whether a tab has devices: gas only where Home Assistant has gas devices. */
  private _hasDevices(tab: Tab = this._tab): boolean {
    return tab !== "gas" || this._gasDevices();
  }

  /** The device list of the current tab (electricity on a gas tab without devices, which shows none). */
  private _deviceKind(): DeviceKind {
    return tabKind(this._tab, this._gasDevices());
  }

  /** Device changes of the water and gas tabs name their list. */
  private _kind(): { kind?: DeviceKind } {
    return kindField(this._deviceKind());
  }

  /** The devices of every list, the current tab's first (for names). */
  private _allDevices(): Device[] {
    const kind = this._deviceKind();
    const others = (["electricity", "water", "gas"] as const).filter((k) => k !== kind);
    return [kind, ...others].flatMap((k) => this.draftOf(k));
  }

  /** «Energy», «Water» or «Gas»: the suffix of a new meter's name in the current tab. */
  private _meterSuffix(): string {
    const kind = this._deviceKind();
    return this._t(kind === "water" ? "water_suffix" : kind === "gas" ? "gas_suffix" : "energy_suffix");
  }

  /**
   * Flow sensors without a meter of the current tab's kind: gas devices have
   * their own list (no gallons); a gas tab without devices keeps the water
   * list for its gas meter's flow sensor, as before.
   */
  private _flowCandidates(): StatInfo[] {
    const snapshot = this._snapshot;
    return (this._deviceKind() === "gas" ? snapshot?.gas_flow_candidates : snapshot?.flow_candidates) ?? [];
  }

  /** Free meters of a tab, as the backend found them. */
  _candidates(kind: Tab = this._tab): Candidate[] {
    const snapshot = this._snapshot;
    const lists = {
      electricity: snapshot?.candidates,
      water: snapshot?.water_candidates,
      gas: snapshot?.gas_candidates,
    };
    return lists[kind] ?? [];
  }

  /** Free meters of every tab. */
  private _allCandidates(): Candidate[] {
    return [...this._candidates("electricity"), ...this._candidates("water"), ...this._candidates("gas")];
  }

  /** The sources with the draft applied. */
  get draftSources(): Source[] {
    const prefs = this._snapshot?.prefs;
    return applySourceChanges(prefs?.energy_sources ?? [], this._changes, prefs?.device_consumption ?? []);
  }

  /**
   * Whether the home meter can be offered: HA knows it, electricity, none set
   * yet; with `stat`, only for a top-level device.
   */
  private _canUseHomeMeter(stat?: string): boolean {
    const top = stat === undefined || !this.draft.find((d) => d.stat_consumption === stat)?.included_in_stat;
    return (
      top &&
      this._snapshot?.home_supported === true &&
      this._tab === "electricity" &&
      !this.draftSources.some((s) => s.type === "home")
    );
  }

  /**
   * What the whole home uses in the current period (null on the water tab):
   * now from the home meter's power sensor, in a period from the backend.
   */
  _home(): HomeResult | null {
    if (this._tab !== "electricity") {
      return null;
    }
    if (this._period !== "now") {
      return this._energy?.home ?? null;
    }
    const value = this.hass ? homeNow(this.hass, this.draftSources) : null;
    if (value === null) {
      return null;
    }
    const devices = this.draft;
    const power = this._values(devices);
    return { value, basis: "measured", stale: null, untracked: homeUntracked(buildTree(devices), power, value) };
  }

  /**
   * The devices without a value whose share is in the untracked value of
   * `stat` (a device, or Home): its children, or Home's top-level devices.
   */
  _missingFor(stat: string, devices: Device[], values = this._values(devices)): string[] {
    const roots = buildTree(devices);
    if (stat === HOME_ID) {
      return this._home()?.value != null ? homeMissing(roots, values) : [];
    }
    return untrackedMissing(roots, values).get(stat) ?? [];
  }

  /** The untracked value with «without …» when devices without a value are in it. */
  _untrackedText(
    stat: string,
    value: number | null | undefined,
    devices: Device[],
    values?: Map<string, number | null>,
  ): { value: string; text: string; title: string | null; hint: string | null } {
    const valueText = value == null ? this._t("none") : this._formatValue(value, stat === HOME_ID ? undefined : stat);
    const hint = value == null ? null : this._missingText(this._missingFor(stat, devices, values), devices);
    return {
      value: valueText,
      text: hint ? `${valueText} · ${hint.text}` : valueText,
      title: hint?.title ?? null,
      hint: hint?.text ?? null,
    };
  }

  /** «without TV» / «without 2 devices», and all names for the tooltip; null without missing devices. */
  _missingText(missing: string[], devices: Device[]): { text: string; title: string } | null {
    return missingHint(
      missing.map((stat) => this._name(stat, devices)),
      (key, placeholders) => this._t(key, placeholders),
    );
  }

  /** «without TV» for a rest device with a value: the devices beside it that count as 0 now. */
  private _restMissing(
    stat: string,
    value: number | null,
    devices: Device[],
  ): { text: string; title: string } | null {
    const device = devices.find((d) => d.stat_consumption === stat);
    if (value === null || !device || !this._isRest(stat)) {
      return null;
    }
    return this._missingText(this._missingFor(restParent(device), devices), devices);
  }

  private _info(stat: string): StatInfo | undefined {
    return (
      this._snapshot?.stats[stat] ??
      this._allCandidates().find((c) => c.stat === stat) ??
      this._snapshot?.power_candidates?.find((c) => c.stat === stat) ??
      this._snapshot?.flow_candidates?.find((c) => c.stat === stat) ??
      this._snapshot?.gas_flow_candidates?.find((c) => c.stat === stat)
    );
  }

  /** Display name; devices of the current tab come first, then the other tabs. */
  private _name(stat: string, devices: Device[] = this._allDevices()): string {
    const candidates = this._allCandidates();
    const stats = {
      ...this._snapshot?.stats,
      ...Object.fromEntries(candidates.map((c) => [c.stat, c])),
    };
    return displayName(stat, devices, stats, this._ambiguous(stats));
  }

  /**
   * Devices whose name another device of the same list shares (each list on
   * its own, as in Home Assistant); they are named with the entity part.
   */
  private _ambiguous(stats: Record<string, StatInfo | undefined>): Set<string> {
    const distinct = this._snapshot?.entity_part_when_distinct === true;
    const electricity = ambiguousDevices(this.draftOf("electricity"), stats, distinct);
    const water = ambiguousDevices(this.draftOf("water"), stats, distinct);
    const gas = ambiguousDevices(this.draftOf("gas"), stats, distinct);
    return new Set([...electricity, ...water, ...gas]);
  }

  private _issues(): Issue[] {
    const base = this._validation?.issues ?? this._snapshot?.issues ?? [];
    return this._period === "now" ? base : [...base, ...(this._energy?.issues ?? [])];
  }

  /** Child device suggestions that still apply to the draft of this tab. */
  _suggestions(): ChildPair[] {
    const key = [this._snapshot, this._changes, this._ignored, this._tab];
    const memo = this._suggestionMemo;
    if (memo && memo.key.every((part, i) => part === key[i])) {
      return memo.value;
    }
    const value = suggestionsFor(this.draft, this._snapshot?.child_pairs ?? [], this._ignored, this._deviceKind());
    this._suggestionMemo = { key, value };
    return value;
  }

  private _suggestionFor(stat: string): ChildPair | undefined {
    return this._suggestions().find((s) => s.stat === stat);
  }

  /** Put a device below the device Home Assistant names as its parent. */
  _applySuggestion(pair: ChildPair): void {
    this._change(this._suggestionChange(pair));
  }

  private _suggestionChange(pair: ChildPair): Change {
    return { type: "move", stat: pair.stat, parent: pair.parent, ...this._kind() };
  }

  /** Apply every suggestion that still fits after the ones before it, checked once, as one step. */
  _applyAllSuggestions(): void {
    const added: Change[] = [];
    for (const pair of this._suggestions()) {
      if (suggestionsFor(this.draft, [pair], this._ignored, this._deviceKind()).length) {
        const change = this._suggestionChange(pair);
        added.push(change);
        this._changes = [...this._changes, change];
      }
    }
    if (added.length) {
      this._bundle(added);
      void this._validate();
      void this._loadEnergy();
    }
  }

  /**
   * Put the ungrouped children of each parent that share an area into one
   * group per area, as one step; says so when there is nothing to suggest.
   */
  _suggestGroups(): void {
    const changes = areaGroups(
      this.draft.filter((d) => !this._isRest(d.stat_consumption)),
      this._groups,
      this._snapshot?.stats ?? {},
      (area) => area,
      this._deviceKind(),
    );
    if (changes.length === 0) {
      this._showToast(this._t("suggest_groups_none"));
      return;
    }
    this._changeAll(changes);
  }

  /** Stop suggesting this, for every admin and device. */
  async _ignoreSuggestion(pair: ChildPair): Promise<void> {
    if (!this.hass) {
      return;
    }
    try {
      const result = await this.hass.callWS<{ ignored: ChildPair[] }>({
        type: `${DOMAIN}/ignore_suggestion`,
        kind: pair.kind,
        stat: pair.stat,
        parent: pair.parent,
      });
      this._ignored = result.ignored;
    } catch (err) {
      this._showToast(errorText(this.hass, err));
    }
  }

  /** Show the ignored suggestions and dismissed hints of this tab again. */
  async _clearIgnored(): Promise<void> {
    if (!this.hass) {
      return;
    }
    const kind = this._tab;
    try {
      const result = await this.hass.callWS<{ ignored: ChildPair[] }>({
        type: `${DOMAIN}/clear_suggestions`,
        kind,
      });
      this._ignored = result.ignored;
      // The answer only lists the suggestions; the tab's hints are back too.
      this._dismissed = this._dismissed.filter((d) => d.kind !== kind);
    } catch (err) {
      this._showToast(errorText(this.hass, err));
    }
  }

  /** Home Assistant's own check messages for a block in the current tab. */
  private _haIssuesFor(stat: string): HaIssue[] {
    return (this._snapshot?.ha_issues ?? []).filter((issue) => issue.stat === stat && issue.kind === this._tab);
  }

  /** Power sensors of grid connections without an energy meter (shown at grid import). */
  private _powerOnlyGridStats(): string[] {
    return this.draftSources
      .filter((s) => s.type === "grid" && !s.stat_energy_from && !s.stat_energy_to)
      .flatMap((s) => powerStats(s));
  }

  /** Every message of a block, ours first, as badge tooltip. */
  private _badgeTitle(stat: string, issues: Issue[]): string {
    return [
      ...issues.map((i) => this._issueText(i)),
      ...this._haIssuesFor(stat).map((i) => haIssueText(this.hass, i, stat)),
    ].join("\n");
  }

  /** Issues of a device in the current tab. */
  private _issuesFor(stat: string): Issue[] {
    return this._issues().filter(
      (issue) => issue.stat === stat && (issue.kind ?? "electricity") === this._tab,
    );
  }

  // --- hints ------------------------------------------------------------------

  /** Whether an admin dismissed the hint (see `isDismissed`). */
  _isDismissed(hint: Hint): boolean {
    return isDismissed(hint, this._dismissed);
  }

  /** Whether a hint still fits the draft (the backend computed it for the saved settings). */
  /** Where each solar feeds in, in the draft: at the gross meter that took the place of its meter. */
  private get _placed(): Record<string, string> {
    return followPlaces(this.draftOf("electricity"), this._places, this._standsIn);
  }

  _hintApplies(hint: Hint): boolean {
    if (hint.code === "returned_energy") {
      // A placed solar, or one a meter of the draft counts, is held, also
      // before the draft is saved.
      const counted = new Set(
        this.draftOf("electricity").flatMap((d) => this._snapshot?.solar_counted?.[d.stat_consumption] ?? []),
      );
      // The house connection is no circuit: it holds nothing, as in the backend.
      const inCircuits = Object.fromEntries(Object.entries(this._placed).filter(([, at]) => at !== SOLAR_AT_HOME));
      return (
        this._hasSolar() &&
        freeSolars(this.draftSources, this.draftOf("electricity"), inCircuits).some((solar) => !counted.has(solar))
      );
    }
    if (hint.code === "solar_above") {
      // The solar still feeds in at or below this meter, and the meter misses it.
      const solar = String(hint.data?.solar);
      const at = this._placed[solar];
      const devices = this.draftOf("electricity");
      return (
        at !== undefined &&
        this._setupSolars().includes(solar) &&
        devices.some((d) => d.stat_consumption === at) &&
        (at === hint.stat || devicesAbove(devices, at).includes(hint.stat))
      );
    }
    if (signFixedByPower(hint)) {
      // Its fix is to set the device's power to none; the backend then stops comparing.
      return Boolean(this.draft.find((d) => d.stat_consumption === hint.stat)?.stat_rate);
    }
    if (hint.code !== "power_available") {
      return true;
    }
    const role = hintRole(hint);
    if (role === null) {
      const device = this.draft.find((d) => d.stat_consumption === hint.stat);
      return device !== undefined && !device.stat_rate;
    }
    const row = sourceRows(this.draftSources).find((r) => r.stat === hint.stat && r.role === role);
    return row !== undefined && !row.stat_rate && !row.power_config;
  }

  /**
   * The hints of a block of the current tab that are not dismissed and still
   * fit the draft. For a source block (`role`), a hint that names another
   * role is left out.
   */
  _hintsFor(stat: string, role?: string): Hint[] {
    const own = role === undefined ? [...this._solarElsewhereHints(stat), ...this._restHints(stat)] : [];
    return [...(this._snapshot?.hints ?? []), ...own].filter((hint) => {
      const named = hintRole(hint);
      return (
        hint.stat === stat &&
        hint.kind === this._tab &&
        (role === undefined ? named === null : named === null || named === role) &&
        !this._isDismissed(hint) &&
        this._hintApplies(hint)
      );
    });
  }

  /** Whether a dismissed hint of this tab would come back with "show ignored suggestions again". */
  private _hasDismissedHints(): boolean {
    return (this._snapshot?.hints ?? []).some((hint) => hint.kind === this._tab && this._isDismissed(hint));
  }

  /** The text of a hint. */
  _hintText(hint: Hint): string {
    return hintText(hint, {
      hass: this.hass,
      t: (key, placeholders) => this._t(key, placeholders),
      name: (stat) => this._name(stat),
      sensorName: (entityId) => this._sensorName(entityId),
      solarName: (stat) => this._solarName(stat),
      isSolarMeter: (stat) => this._isSolarMeter(stat),
      dailyMeters: (parent) =>
        this._meterNames(
          restCheck(this._restPrefs(), parent, [...this._rests()], (stat) => this._info(stat)).daily ?? [],
        ),
    });
  }

  /** Meters to look up in Home Assistant: each name with its entity ID. */
  private _meterNames(stats: readonly string[]): string {
    return stats
      .map((stat) => {
        const name = this._name(stat);
        return name === stat ? stat : `${name} (${stat})`;
      })
      .join(", ");
  }

  /**
   * The solar power a solar-term hint is about: as the backend names it, else
   * the power sensor of the solar source in the draft.
   */
  _hintPower(hint: Hint): string | null {
    if (typeof hint.data?.power === "string") {
      return hint.data.power;
    }
    const rate = this.draftSources.find((s) => s.type === "solar" && s.stat_energy_from === hint.stat)?.stat_rate;
    return typeof rate === "string" ? rate : null;
  }

  /** The README section a hint links to, or null. */
  _hintReadme(hint: Hint): string | null {
    return hintReadme(hint);
  }

  /**
   * Hide a hint for every admin; a source's hint names its role, a
   * safety-net hint its event (it is hidden for that event only).
   */
  async _dismissHint(hint: Hint): Promise<void> {
    if (!this.hass || !canDismiss(hint)) {
      return;
    }
    const role = dismissalRole(hint);
    try {
      const result = await this.hass.callWS<{ dismissed: DismissedHint[] }>({
        type: `${DOMAIN}/dismiss_hint`,
        code: hint.code,
        kind: hint.kind,
        stat: hint.stat,
        ...(role !== null ? { role } : {}),
        ...hintEvent(hint),
      });
      this._dismissed = result.dismissed;
    } catch (err) {
      this._showToast(errorText(this.hass, err));
    }
  }

  /**
   * Open an entity's settings in Home Assistant's more-info dialog. The
   * panel's own dialog closes first, so it cannot cover HA's.
   */
  private _openEntitySettings(entityId: string): void {
    this._close();
    this._setupResume = null;
    this.dispatchEvent(
      new CustomEvent("hass-more-info", { detail: { entityId, view: "settings" }, bubbles: true, composed: true }),
    );
  }

  /** Show an entity in Home Assistant's more-info dialog: its value and history. */
  private _openMoreInfo(entityId: string): void {
    this._close();
    this._setupResume = null;
    this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }));
  }

  _change(change: Change): void {
    this._changeAll([change]);
  }

  /** Add several changes to the draft as one step (one undo), checked once. */
  _changeAll(changes: Change[]): void {
    this._bundle(changes);
    this._changes = [...this._changes, ...changes];
    void this._validate();
    void this._loadEnergy();
  }

  /** Mark changes made by one user action, so undo takes them back together. */
  private _bundle(changes: Change[]): void {
    if (changes.length > 1) {
      const step = {};
      for (const change of changes) {
        this._steps.set(change, step);
      }
    }
  }

  /** Ask the backend to check the draft; outdated answers are ignored. */
  async _validate(): Promise<ValidateResult | null> {
    const request = ++this._validateRequest;
    if (!this.hass || !this._snapshot || this._changes.length === 0) {
      this._validation = null;
      return null;
    }
    try {
      const result = await this.hass.callWS<ValidateResult>({
        type: `${DOMAIN}/validate`,
        base_hash: this._snapshot.hash,
        changes: this._changes,
      });
      if (request === this._validateRequest) {
        this._validation = result;
      }
      return result;
    } catch (err) {
      // No result for this draft: the footer must not show the last one.
      if (request === this._validateRequest) {
        this._validation = null;
      }
      await this._handleError(err);
      return null;
    }
  }

  /** The name of a group of the draft or of any settings loaded so far. */
  private _groupName(id: string): string | null {
    for (const change of [...this._changes].reverse()) {
      if ((change.type === "create_group" || change.type === "rename_group") && change.id === id) {
        const name = (change.name ?? "").trim();
        if (name) {
          return name;
        }
      }
    }
    return this._groupNames.get(id) ?? null;
  }

  /** The error text, with a group's name instead of its id where the panel knows it. */
  private _errorText(err: unknown): string {
    const error = (err ?? {}) as WSError;
    const stat = error.translation_placeholders?.stat;
    const name = GROUP_ERRORS.has(error.translation_key ?? "") && typeof stat === "string" ? this._groupName(stat) : null;
    if (name === null) {
      return errorText(this.hass, err);
    }
    return errorText(this.hass, {
      translation_key: error.translation_key,
      translation_placeholders: { ...error.translation_placeholders, stat: name },
    });
  }

  private async _handleError(err: unknown): Promise<void> {
    this._showToast(this._errorText(err));
    if ((err as WSError)?.translation_key === "conflict") {
      this._snapshot = null;
      await this._load();
    }
  }

  /** Take back the last step of the draft: one change, or the changes of one action. */
  _undoChange(): void {
    const changes = this._changes;
    if (changes.length === 0) {
      return;
    }
    const step = this._steps.get(changes[changes.length - 1]);
    let count = 1;
    while (step !== undefined && count < changes.length && this._steps.get(changes[changes.length - 1 - count]) === step) {
      count++;
    }
    this._changes = changes.slice(0, changes.length - count);
    this._showToast(this._t("change_undone"));
    void this._validate();
    void this._loadEnergy();
  }

  /** The number of changes the footer shows: the checked diff, else the draft's changes. */
  private _changeCount(): number {
    return this._validation?.diff.length ?? this._changes.length;
  }

  /**
   * Discard from the footer: a draft of one change goes right away, a bigger
   * one only after confirming, since it is kept across visits and cannot be
   * brought back.
   */
  _askDiscard(): void {
    // Count what the footer shows, so the question never says "all 1 changes".
    if (this._changeCount() > 1) {
      this._dialog = { kind: "discard" };
    } else {
      this._discard();
    }
  }

  _discard(): void {
    this._changes = [];
    this._validation = null;
    void this._loadEnergy();
  }

  /**
   * Open the save confirmation. The changes the save adds for rest devices
   * are worked out now and checked with the draft; they stay out of the
   * draft, so cancelling changes nothing.
   */
  async _openConfirm(): Promise<void> {
    const auto = this._restAuto();
    const opened: Dialog = { kind: "confirm", result: null, auto };
    this._dialog = opened;
    const result = auto.changes.length ? await this._check([...this._changes, ...auto.changes]) : await this._validate();
    // Cancelled while checking (or another dialog opened): the late result is ignored.
    if (this._dialog === opened) {
      this._dialog = result ? { ...opened, result } : null;
    }
  }

  /** Ask the backend to check changes other than the draft's (the footer keeps its result). */
  private async _check(changes: Change[]): Promise<ValidateResult | null> {
    if (!this.hass || !this._snapshot) {
      return null;
    }
    try {
      return await this.hass.callWS<ValidateResult>({
        type: `${DOMAIN}/validate`,
        base_hash: this._snapshot.hash,
        changes,
      });
    } catch (err) {
      await this._handleError(err);
      return null;
    }
  }

  /** Save the draft, with the changes the confirmation added for rest devices (`auto`). */
  async _save(auto: Change[] = []): Promise<void> {
    if (!this.hass || !this._snapshot) {
      return;
    }
    this._busy = true;
    try {
      const result = await this.hass.callWS<SaveResult>({
        type: `${DOMAIN}/save`,
        base_hash: this._snapshot.hash,
        changes: [...this._changes, ...auto],
      });
      this._dialog = null;
      this._discard();
      this._restSynced(result, this._t(result.backup_id ? "saved" : "nothing_to_save"));
      await this._load();
    } catch (err) {
      this._dialog = null;
      await this._handleError(err);
    } finally {
      this._busy = false;
    }
  }

  async _openBackups(undo: boolean): Promise<void> {
    if (!this.hass) {
      return;
    }
    try {
      const { backups } = await this.hass.callWS<{ backups: BackupEntry[] }>({
        type: `${DOMAIN}/backups`,
      });
      if (undo && backups.length > 0) {
        this._dialog = { kind: "restore", backup: backups[0], undo: true };
      } else {
        this._dialog = { kind: "backups", entries: backups };
      }
    } catch (err) {
      await this._handleError(err);
    }
  }

  async _restore(backup: BackupEntry): Promise<void> {
    if (!this.hass || !this._snapshot) {
      return;
    }
    this._busy = true;
    try {
      const result = await this.hass.callWS<SaveResult>({
        type: `${DOMAIN}/restore`,
        backup_id: backup.id,
        base_hash: this._snapshot.hash,
      });
      this._dialog = null;
      this._discard();
      this._restSynced(result, this._t("restored"));
      await this._load();
    } catch (err) {
      this._dialog = null;
      await this._handleError(err);
    } finally {
      this._busy = false;
    }
  }

  /** Download the current settings, or a backup, as a JSON file. */
  async _export(backup?: BackupEntry): Promise<void> {
    if (!this.hass) {
      return;
    }
    try {
      const document = await this.hass.callWS<ExportDocument>({
        type: `${DOMAIN}/export`,
        ...(backup ? { backup_id: backup.id } : {}),
      });
      const stamp = fileStamp(backup?.created ?? document.exported);
      downloadJson(`energy-flow-mapper-${backup ? "backup" : "settings"}-${stamp}.json`, document);
    } catch (err) {
      await this._handleError(err);
    }
  }

  /** Let the user pick an exported file; it is checked before anything is written. */
  _pickImportFile(): void {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (file) {
        void this._readImport(file);
      }
    });
    input.click();
  }

  async _readImport(file: File): Promise<void> {
    if (!this.hass || !this._snapshot) {
      return;
    }
    let document: unknown;
    try {
      document = JSON.parse(await file.text());
    } catch {
      this._showToast(this._t("import_invalid_file"));
      return;
    }
    const opened: Dialog = { kind: "import", file: file.name, document, result: null };
    this._dialog = opened;
    try {
      const result = await this.hass.callWS<ImportCheckResult>({
        type: `${DOMAIN}/import_check`,
        base_hash: this._snapshot.hash,
        document,
      });
      // Cancelled while checking (or another dialog opened): the late result is ignored.
      if (this._dialog === opened) {
        this._dialog = { ...opened, result };
      }
    } catch (err) {
      if (this._dialog !== opened) {
        return;
      }
      this._dialog = null;
      await this._handleError(err);
    }
  }

  async _import(document: unknown): Promise<void> {
    if (!this.hass || !this._snapshot) {
      return;
    }
    this._busy = true;
    try {
      const result = await this.hass.callWS<SaveResult>({
        type: `${DOMAIN}/import`,
        base_hash: this._snapshot.hash,
        document,
      });
      this._dialog = null;
      this._discard();
      this._restSynced(result, this._t(result.backup_id ? "imported" : "nothing_to_save"));
      await this._load();
    } catch (err) {
      this._dialog = null;
      await this._handleError(err);
    } finally {
      this._busy = false;
    }
  }

  private _showToast(text: string): void {
    this._toast = text;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this._toast = null;
    }, TOAST_MS);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener("keydown", this._onKeyDown);
    window.removeEventListener("dialog-closed", this._onHaDialogClosed);
    clearTimeout(this._toastTimer);
    this._resizeObserver?.disconnect();
    this._observed = null;
    this._footerObserver?.disconnect();
    this._observedFooter = null;
  }

  /** Keep the diagram fitted while its viewport changes size (window, layout). */
  _onViewportResize(): void {
    if (this._autoFit) {
      this.fit();
    }
  }

  private _observeViewport(): void {
    const viewport = this._viewport();
    if (viewport === this._observed || typeof ResizeObserver === "undefined") {
      return;
    }
    this._resizeObserver ??= new ResizeObserver(() => this._onViewportResize());
    this._resizeObserver.disconnect();
    if (viewport) {
      this._resizeObserver.observe(viewport);
    }
    this._observed = viewport;
  }

  /**
   * Tell the toast how tall the footer is (it wraps on phones; on a wide screen it
   * includes the navigation bar, on a phone the panel ends above it), so the toast
   * sits above it instead of on its buttons.
   */
  _measureFooter(): void {
    const footer = this.renderRoot.querySelector<HTMLElement>(".footer");
    this.style.setProperty("--efm-footer-height", `${footer?.offsetHeight ?? 0}px`);
  }

  /**
   * Measure the footer when it appears, goes or is replaced, and watch its size
   * from then on: not on every update, as Home Assistant re-renders the panel
   * with each state push and reading its height forces a layout.
   */
  private _observeFooter(): void {
    const footer = this.renderRoot.querySelector(".footer");
    if (typeof ResizeObserver === "undefined") {
      this._measureFooter();
      return;
    }
    if (footer === this._observedFooter) {
      return;
    }
    this._measureFooter();
    this._footerObserver ??= new ResizeObserver(() => this._measureFooter());
    this._footerObserver.disconnect();
    if (footer) {
      this._footerObserver.observe(footer);
    }
    this._observedFooter = footer;
  }

  // --- drag and drop --------------------------------------------------------

  /** Can the dragged item be dropped on `target` (HOME: top level)? */
  _canDrop(target: string): boolean {
    const dragged = this._dragged;
    if (dragged === null) {
      return false;
    }
    // A rest device takes no children or solar and moves only with its parent.
    if (this._isRest(target) || (dragged.kind === "device" && this._isRest(dragged.stat))) {
      return false;
    }
    if (dragged.kind === "solar") {
      return !target.startsWith(SOURCE_TARGET) && this._solarDrop(dragged.stat, this._solarTarget(target)) !== null;
    }
    if (target.startsWith(SOURCE_TARGET)) {
      if (dragged.kind === "device") {
        return target.startsWith(`${SOURCE_TARGET}home:`) && this._canUseHomeMeter(dragged.stat);
      }
      return dragged.kind === "candidate";
    }
    if (dragged.kind === "candidate") {
      // Gas before HA 2026.12 has no devices: a free gas meter only goes onto
      // a gas source. A group is no parent: free sensors go onto devices or Home.
      return this._hasDevices() && !target.startsWith(GROUP_PREFIX);
    }
    return this._dropPlan(dragged, target) !== null;
  }

  /**
   * The draft changes of dropping a device or group on `target` (a device,
   * HOME, or a group's block or frame), or null when it cannot go there:
   * - onto a group: it joins the group; with another real parent it also
   *   moves there (`move` + `set_group` for a device, `move_group` for a group);
   * - onto its own real parent: it leaves its group (`set_group` with null);
   * - onto another device or Home: a device moves, a group moves with all its
   *   devices (`move_group`).
   */
  private _dropPlan(dragged: Dragged, target: string): Change[] | null {
    const devices = this.draft;
    const groups = this._groups;
    const kind = this._kind();
    const into = target.startsWith(GROUP_PREFIX) ? groups.find((g) => groupBlockId(g.id) === target) : undefined;
    if (target.startsWith(GROUP_PREFIX) && into === undefined) {
      return null;
    }
    const parent = target === HOME ? null : target;
    if (dragged.kind === "device") {
      const stat = dragged.stat;
      const device = devices.find((d) => d.stat_consumption === stat);
      if (device === undefined) {
        return null;
      }
      const own = device.included_in_stat ?? null;
      const current = groups.find((g) => g.members.includes(stat));
      if (into !== undefined) {
        if (current?.id === into.id) {
          return null;
        }
        const join: Change = { type: "set_group", stat, group: into.id, ...kind };
        if (into.parent === own) {
          return [join];
        }
        return canMove(devices, stat, into.parent) ? [{ type: "move", stat, parent: into.parent, ...kind }, join] : null;
      }
      if (parent === own) {
        return current ? [{ type: "set_group", stat, group: null, ...kind }] : null;
      }
      return canMove(devices, stat, parent) ? [{ type: "move", stat, parent, ...kind }] : null;
    }
    const group = groups.find((g) => groupBlockId(g.id) === dragged.stat);
    if (group === undefined) {
      return null;
    }
    // The group and the groups inside it move together.
    const moving = new Set(groups.filter((g) => within(groups, g, group.id)).map((g) => g.id));
    const members = groupDevices(groups, group.id);
    // A rest device moves only with its parent, so its group stays at that parent.
    const movable = (to: string | null) =>
      !members.some((stat) => this._isRest(stat)) &&
      members.every((stat) => canMove(devices, stat, to)) &&
      !groups.some((g) => !moving.has(g.id) && g.parent === to && groups.some((m) => moving.has(m.id) && m.name === g.name));
    if (into !== undefined) {
      if (moving.has(into.id) || group.group === into.id) {
        return null;
      }
      if (into.parent === group.parent) {
        return [{ type: "set_group", group_id: group.id, group: into.id, ...kind }];
      }
      return movable(into.parent)
        ? [{ type: "move_group", id: group.id, parent: into.parent, group: into.id, ...kind }]
        : null;
    }
    if (parent === group.parent) {
      return group.group !== null ? [{ type: "set_group", group_id: group.id, group: null, ...kind }] : null;
    }
    return movable(parent) ? [{ type: "move_group", id: group.id, parent, ...kind }] : null;
  }

  _drop(target: string): void {
    const dragged = this._dragged;
    const allowed = this._canDrop(target);
    this._dragged = null;
    this._dropTarget = null;
    if (dragged === null || !allowed) {
      return;
    }
    if (dragged.kind === "solar") {
      this._putSolar(dragged.stat, this._solarTarget(target));
      return;
    }
    if (target.startsWith(SOURCE_TARGET)) {
      // `src:<assign role>:<block id>`; a block with a meter gets it replaced.
      const rest = target.slice(SOURCE_TARGET.length);
      const separator = rest.indexOf(":");
      const blockId = rest.slice(separator + 1);
      if (dragged.kind === "device") {
        this._change({ type: "use_as_home_meter", stat: dragged.stat });
        return;
      }
      const block = this.diagramLayout().blocks.find((b) => b.id === blockId && b.kind === "source");
      this._assign(rest.slice(0, separator) as AssignRole, dragged.stat, block?.stat ?? null);
      return;
    }
    if (dragged.kind === "candidate") {
      this._addCandidate(dragged.stat, target === HOME ? null : target);
    } else {
      this._changeAll(this._dropPlan(dragged, target) ?? []);
    }
  }

  private _dragHandlers(target: string) {
    return {
      over: (event: DragEvent) => {
        if (this._canDrop(target)) {
          event.preventDefault();
          this._dropTarget = target;
        }
      },
      leave: () => {
        if (this._dropTarget === target) {
          this._dropTarget = null;
        }
      },
      drop: (event: DragEvent) => {
        event.preventDefault();
        this._drop(target);
      },
    };
  }

  /** The drop classes of a target: "drop" while hovered, "can-drop" while something may drop there. */
  private _dropClass(target: string): string {
    return `${this._dropTarget === target ? "drop" : ""} ${this._dragged && this._canDrop(target) ? "can-drop" : ""}`;
  }

  /** A drag ended, dropped or not. */
  private _endDrag = (): void => {
    this._dragged = null;
    this._dropTarget = null;
  };

  private _startDrag(event: DragEvent, dragged: Dragged): void {
    event.dataTransfer?.setData("text/plain", dragged.stat);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move";
    }
    if (dragged.kind !== "candidate" && !dragged.free) {
      this._setDragImage(event);
    }
    this._dragged = dragged;
  }

  /**
   * Browsers draw the drag image at the block's unzoomed size, which looks
   * huge in a zoomed-out diagram. Use a copy scaled like the diagram instead.
   */
  _setDragImage(event: DragEvent): void {
    const block = event.currentTarget as HTMLElement | null;
    const transfer = event.dataTransfer;
    if (!block || !transfer?.setDragImage) {
      return;
    }
    // On touch the finger covers the image: show it a bit larger and above it.
    const touch = this._pointerType === "touch" || this._pointerType === "pen";
    const k = touch ? Math.max(this._zoom.k, TOUCH_DRAG_SCALE) : this._zoom.k;
    const width = block.offsetWidth * k;
    const height = block.offsetHeight * k;
    const ghost = document.createElement("div");
    ghost.className = "drag-ghost";
    ghost.style.cssText = `position:fixed;left:0;top:-${Math.ceil(height) + 100}px;width:${width}px;height:${height}px;overflow:hidden;pointer-events:none`;
    const copy = block.cloneNode(true) as HTMLElement;
    copy.style.left = "0";
    copy.style.top = "0";
    copy.style.transform = `scale(${k})`;
    copy.style.transformOrigin = "0 0";
    ghost.append(copy);
    this.renderRoot.append(ghost);
    const rect = block.getBoundingClientRect();
    if (touch) {
      transfer.setDragImage(ghost, width / 2, height + TOUCH_DRAG_LIFT);
    } else {
      transfer.setDragImage(
        ghost,
        Math.min(width, Math.max(0, event.clientX - rect.left)),
        Math.min(height, Math.max(0, event.clientY - rect.top)),
      );
    }
    // The browser takes its snapshot synchronously; the copy can go right after.
    setTimeout(() => ghost.remove(), 0);
  }

  _addCandidate(stat: string, parent: string | null): void {
    const candidate = this._candidates().find((c) => c.stat === stat);
    this._change({
      type: "add",
      stat,
      parent,
      stat_rate: candidate?.power ?? null,
      ...this._kind(),
    });
    this._selected = stat;
  }

  /**
   * Assign a free sensor to a source role; a battery asks for its second
   * meter. `replace` names the grid, water or gas meter it replaces, so that the
   * right source changes when there are several.
   */
  _assign(role: AssignRole, stat: string, replace: string | null = null): void {
    if (role === "battery") {
      this._dialog = { kind: "battery", discharge: stat };
      return;
    }
    this._dialog = null;
    const replaces = role === "import" || role === "export" || role === "water" || role === "gas";
    this._change({ type: "assign_source", role, stat, ...(replaces && replace ? { replace } : {}) });
  }

  /** Statistics used by the draft's devices (every tab) and sources, with their power sensors. */
  private _usedInDraft(): Set<string> {
    const used = new Set<string>();
    for (const device of [...this.draftOf("electricity"), ...this.draftOf("water"), ...this.draftOf("gas")]) {
      used.add(device.stat_consumption);
      if (device.stat_rate) {
        used.add(device.stat_rate);
      }
    }
    for (const row of sourceRows(this.draftSources)) {
      used.add(row.stat);
    }
    for (const source of this.draftSources) {
      for (const power of powerStats(source)) {
        used.add(power);
      }
    }
    return used;
  }

  /**
   * Power (water and gas tab: flow) sensors without meter that the draft does
   * not use yet; none on a gas tab without devices.
   */
  _freePowerSensors(): StatInfo[] {
    const used = this._usedInDraft();
    const sensors = !this._hasDevices()
      ? []
      : this._tab === "electricity"
        ? (this._snapshot?.power_candidates ?? [])
        : this._flowCandidates();
    return sensors.filter((c) => !used.has(c.stat));
  }

  /** Name of the meter helper for a power or flow sensor. */
  private _meterName(stat: string): string {
    return `${this._info(stat)?.name || stat} ${this._meterSuffix()}`;
  }

  async _createMeter(stat: string): Promise<void> {
    if (!this.hass) {
      return;
    }
    const name = this._meterName(stat);
    const tab = this._tab;
    // A flow sensor may measure water or gas: the tab tells which meter it becomes.
    const deviceKind = this._deviceKind();
    // Only this meter's dialog closes, not one opened while it was created.
    const closeOwn = () => {
      if (this._dialog?.kind === "integral" && this._dialog.stat === stat) {
        this._dialog = null;
      }
    };
    this._busy = true;
    try {
      const result = await this.hass.callWS<{ entity_id: string; stat_rate: string; kind?: DeviceKind }>({
        type: `${DOMAIN}/create_integral`,
        power_entity_id: stat,
        name,
        ...kindField(deviceKind),
      });
      closeOwn();
      await this._load();
      this._change({
        type: "add",
        stat: result.entity_id,
        parent: null,
        stat_rate: result.stat_rate,
        ...kindField(result.kind ?? deviceKind),
      });
      if (this._tab === tab) {
        this._selected = result.entity_id;
      }
      this._showToast(this._t("meter_created", { name }));
    } catch (err) {
      closeOwn();
      await this._handleError(err);
    } finally {
      this._busy = false;
    }
  }

  // --- power sensors ----------------------------------------------------------

  /**
   * Open the power (water, gas: flow) sensor dialog of a device or a source,
   * with the draft's current sensors preselected; a grid or battery also with
   * the variant its `power_config` uses. `preselect` (a hint's sensor) is
   * picked instead of the current one.
   */
  _openPowerDialog(target: PowerTarget, preselect?: string): void {
    let variant: PowerVariant = "single";
    let first = "";
    let second = "";
    if (target.kind === "device") {
      first = this.draft.find((d) => d.stat_consumption === target.stat)?.stat_rate ?? "";
    } else {
      const row = sourceRows(this.draftSources).find((r) => r.stat === target.stat && r.role === target.role);
      const config = (row?.power_config ?? {}) as Record<string, unknown>;
      if (sensorOf(config, "stat_rate_inverted")) {
        variant = "inverted";
        first = sensorOf(config, "stat_rate_inverted");
      } else if (sensorOf(config, "stat_rate_from") || sensorOf(config, "stat_rate_to")) {
        variant = "two";
        first = sensorOf(config, "stat_rate_from");
        second = sensorOf(config, "stat_rate_to");
      } else {
        first = sensorOf(config, "stat_rate") || (row?.stat_rate ?? "");
      }
    }
    const dialog: PowerDialog = { kind: "power", target, variant, first, second, initial: "" };
    // A sensor a hint suggests is picked, but OK still has to write it.
    this._dialog = {
      ...dialog,
      initial: JSON.stringify(this._powerChange(dialog)),
      ...(preselect ? { first: preselect } : {}),
    };
  }

  /**
   * The change a power dialog writes: `set_rate` for a device; for a source
   * `set_source_rate`, with a `power_config` for grid and battery (null
   * without a sensor) and a plain `stat_rate` for the others. Null while the
   * two-sensor variant has only one of its sensors.
   */
  private _powerChange(dialog: PowerDialog): Change | null {
    const { target, variant } = dialog;
    const first = dialog.first || null;
    if (target.kind === "device") {
      return { type: "set_rate", stat: target.stat, stat_rate: first, ...this._kind() };
    }
    const role = target.role;
    // A battery measured per direction is changed in HA's settings only.
    if (role === "consumption" || isBatteryDirection(role)) {
      return null;
    }
    const editable = role as Exclude<SourceRole, "consumption" | "from_grid" | "from_solar" | "to_home" | "to_grid">;
    if (!POWER_CONFIG_ROLES.has(role)) {
      return { type: "set_source_rate", stat: target.stat, role: editable, stat_rate: first };
    }
    const second = variant === "two" ? dialog.second || null : null;
    if (variant === "two" && (first === null) !== (second === null)) {
      return null;
    }
    const power_config: PowerConfig | null =
      first === null
        ? null
        : variant === "two"
          ? { stat_rate_from: first, stat_rate_to: second! }
          : variant === "inverted"
            ? { stat_rate_inverted: first }
            : { stat_rate: first };
    return { type: "set_source_rate", stat: target.stat, role: editable, power_config };
  }

  /**
   * The sensors a power dialog offers for the meter `stat`: power sensors
   * (water and gas tab: flow sensors) of Home Assistant and the backend's
   * candidates; those of the meter's own HA device first, then by name.
   */
  _powerOptions(stat: string): { entity_id: string; sameDevice: boolean }[] {
    const flow = this._tab !== "electricity";
    const deviceClass = flow ? "volume_flow_rate" : "power";
    const ids = new Set(
      Object.entries(this.hass?.states ?? {})
        .filter(([id, state]) => id.startsWith("sensor.") && state?.attributes?.device_class === deviceClass)
        .map(([id]) => id),
    );
    for (const candidate of flow ? this._flowCandidates() : (this._snapshot?.power_candidates ?? [])) {
      ids.add(candidate.stat);
    }
    // Saved meters, else the candidates: a meter added in the draft has its device too.
    const device = this._info(stat)?.device_id ?? null;
    const entities = this.hass?.entities ?? {};
    return [...ids]
      .map((entity_id) => ({
        entity_id,
        sameDevice: device !== null && entities[entity_id]?.device_id === device,
        name: this._sensorName(entity_id),
      }))
      .sort((a, b) => Number(b.sameDevice) - Number(a.sameDevice) || a.name.localeCompare(b.name))
      .map(({ entity_id, sameDevice }) => ({ entity_id, sameDevice }));
  }

  /** The name of a sensor: its friendly name, the backend's name, or its entity id. */
  private _sensorName(entityId: string): string {
    const known = [
      ...(this._snapshot?.power_candidates ?? []),
      ...(this._snapshot?.flow_candidates ?? []),
      ...(this._snapshot?.gas_flow_candidates ?? []),
    ].find((c) => c.stat === entityId);
    return (
      String(this.hass?.states[entityId]?.attributes.friendly_name ?? "") ||
      known?.name ||
      this._info(entityId)?.name ||
      entityId
    );
  }

  // --- sum meter --------------------------------------------------------------

  /**
   * Open the sum meter dialog: from a group (its devices are fixed) or freely
   * from a device, which is preselected. The name defaults to «<name> Energy».
   */
  _openSum(from: { group: string } | { origin: string }): void {
    this._resetSumCheck();
    this._setSum(
      "group" in from
        ? { kind: "sum", group: from.group, origin: null, added: [], picking: false }
        : { kind: "sum", group: null, origin: from.origin, added: [from.origin], picking: false },
    );
  }

  /**
   * Show the sum dialog `dialog`. Until the user types a name, the name
   * follows the members: the user-set name of the device the sum replaces,
   * else «<group or device> Energy» (water: «… Water», gas: «… Gas»).
   */
  private _setSum(changed: SumDialog): void {
    const dialog = { ...changed };
    delete dialog.error;
    this._dialog = dialog;
    if (dialog.named) {
      return;
    }
    const sum = this._sumContext();
    const { all } = sumMembers(sum, dialog);
    const replacing = dialog.replace === false ? null : sumReplaceable(sum, all);
    const own = replacing === null ? undefined : this.draft.find((d) => d.stat_consumption === replacing)?.name;
    const base =
      dialog.group !== null
        ? (this._groups.find((g) => g.id === dialog.group)?.name ?? "")
        : this._name(dialog.origin ?? "", this.draft);
    this._renameValue = own || `${base} ${this._meterSuffix()}`;
  }

  /**
   * Whether an entity already has this friendly name: a new helper of that name
   * would be a second one with the same name (only a hint, it is allowed).
   */
  private _entityNamed(name: string): boolean {
    const wanted = name.trim().toLowerCase();
    return (
      wanted !== "" &&
      Object.values(this.hass?.states ?? {}).some(
        (state) => String(state.attributes.friendly_name ?? "").trim().toLowerCase() === wanted,
      )
    );
  }

  /** Whether `stat` is the meter of a solar source of the draft. */
  private _isSolarMeter(stat: string): boolean {
    return isSolarMeter(this.draftSources, stat);
  }

  /** What the sum dialog's checks read: the draft and the last load. */
  private _sumContext(): SumContext {
    return {
      rests: this._tab === "electricity" ? this._rests() : new Set(),
      hass: this.hass,
      t: (key, placeholders) => this._t(key, placeholders),
      tab: this._tab,
      kind: this._deviceKind(),
      devices: this.draft,
      groups: this._groups,
      sources: this.draftSources,
      savedSources: this._snapshot?.prefs.energy_sources ?? [],
      inputs: this._snapshot?.inputs ?? {},
      solarHolds: this._snapshot?.solar_holds ?? {},
      info: (stat) => this._info(stat),
    };
  }

  /** A new sum dialog (or none): nothing checked yet, and late answers are dropped. */
  private _resetSumCheck(): void {
    this._sumSession++;
    this._sumCheck = emptySumCheck();
  }

  /**
   * Check `stats` (members of the open sum, saved or only in the draft) for
   * periodic meters, with the draft's power sensors of the devices to explain
   * their falls. A failed request leaves them unchecked (`failed`); a member
   * the answer leaves out has no evidence. An answer for an earlier dialog
   * is dropped.
   */
  async _checkSum(stats: string[]): Promise<void> {
    if (!this.hass) {
      return;
    }
    const session = this._sumSession;
    this._sumCheck = { ...this._sumCheck, pending: [...this._sumCheck.pending, ...stats] };
    const power: Record<string, string> = {};
    if (this._tab === "electricity") {
      for (const stat of stats) {
        const rate = this.draft.find((d) => d.stat_consumption === stat)?.stat_rate;
        if (typeof rate === "string" && rate !== "") {
          power[stat] = rate;
        }
      }
    }
    let result: DailyCheckResult | null = null;
    try {
      result = await this.hass.callWS<DailyCheckResult>({
        type: `${DOMAIN}/daily_check`,
        stats,
        ...(Object.keys(power).length ? { power } : {}),
      });
    } catch {
      result = null;
    }
    if (session !== this._sumSession) {
      return;
    }
    const check = this._sumCheck;
    const pending = check.pending.filter((stat) => !stats.includes(stat));
    if (result === null || result === undefined || result.unknown) {
      this._sumCheck = { ...check, pending, failed: [...check.failed, ...stats] };
      return;
    }
    const found = Object.fromEntries(stats.map((stat) => [stat, result.evidence?.[stat] ?? NO_EVIDENCE]));
    this._sumCheck = { ...check, pending, evidence: { ...check.evidence, ...found } };
  }

  /** «Kitchen Power» for the meter «Kitchen Energy» (water, gas: «… Flow»). */
  private _sumRateName(name: string): string {
    const flow = this._deviceKind() !== "electricity";
    const suffix = ` ${this._meterSuffix()}`;
    const base = name.endsWith(suffix) ? name.slice(0, -suffix.length) : name;
    return `${base} ${this._t(flow ? "flow_suffix" : "power_suffix")}`;
  }

  // --- rest devices -----------------------------------------------------------

  /** The electricity settings of the draft, as the rest rules read them. */
  private _restPrefs(): RestPrefs {
    return { energy_sources: this.draftSources, device_consumption: this.draftOf("electricity") };
  }

  /**
   * The rest devices: the recorded ones in the saved settings, and the
   * recorded ones the draft adds (created in this draft, not saved yet).
   */
  _rests(): Set<string> {
    return new Set(restStats(this._snapshot?.rest, this.draftOf("electricity")));
  }

  /** Whether `stat` is a rest device of the electricity tab. */
  private _isRest(stat: string): boolean {
    return this._tab === "electricity" && this._rests().has(stat);
  }

  /** The parents (HOME_ID for Home) whose rest device counts their untracked consumption. */
  private _withRest(): Set<string> {
    if (this._tab !== "electricity") {
      return new Set();
    }
    return new Set(countingRests(this._restPrefs(), [...this._rests()]).keys());
  }

  /** The name of a rest device's parent: a device, or Home. */
  private _restParentName(parent: string): string {
    return parent === HOME_ID ? this._t("home") : this._name(parent, this.draftOf("electricity"));
  }

  /** «Kitchen untracked power» for the rest device «Kitchen untracked». */
  private _restPowerName(name: string): string {
    return `${name} ${this._t("rest_power_suffix")}`;
  }

  /** Whether the menu of a device offers a rest device: electricity, a device with children. */
  private _offersRest(stat: string): boolean {
    return (
      this._tab === "electricity" &&
      !this._rests().has(stat) &&
      this.draft.some((d) => d.included_in_stat === stat)
    );
  }

  /**
   * The menu entry that opens the rest dialog for `parent`, disabled with the
   * reason when no rest device can be made (a daily reset known from the last
   * load; the dialog checks the children again).
   */
  private _restEntry(parent: string, label: "rest_create" | "rest_create_here"): TemplateResult {
    const rest = [this._restPrefs(), parent, [...this._rests()], (stat: string) => this._info(stat)] as const;
    const reason = restBlocked(...rest);
    const why =
      reason === null
        ? null
        : this._t(REST_REASON_KEYS[reason], { meters: this._meterNames(restCheck(...rest).daily ?? []) });
    return html`<button
        class="rest-create"
        ?disabled=${why !== null}
        title=${why ?? nothing}
        @click=${() => this._openRest(parent)}
      >
        ${this._t(label)}
      </button>
      ${why !== null ? html`<p class="hint rest-reason">${why}</p>` : nothing}`;
  }

  /** Open the rest dialog of `parent`; the name defaults to «<parent> untracked». */
  _openRest(parent: string): void {
    this._resetSumCheck();
    this._renameValue = `${this._restParentName(parent)} ${this._t("rest_suffix")}`;
    this._dialog = { kind: "rest", parent };
  }

  /**
   * Create the rest device's helpers right away, then put the device into the
   * draft below its parent (Home: at the top level) as one step. Undo takes
   * back the draft; the helpers go at the next save that does not hold them.
   */
  async _createRest(dialog: RestDialog): Promise<void> {
    if (!this.hass) {
      return;
    }
    const name = this._renameValue.trim();
    const parent = dialog.parent;
    const session = this._sumSession;
    this._busy = true;
    try {
      const result = await this.hass.callWS<{ entity_id: string; stat_rate: string | null }>({
        type: `${DOMAIN}/create_rest_device`,
        parent,
        name,
        power_name: this._restPowerName(name),
      });
      if (this._dialog?.kind === "rest" && this._sumSession === session) {
        this._dialog = null;
      }
      // The new helper and its record (the panel knows it as a rest device by it).
      await this._load();
      const stat = result.entity_id;
      this._change({
        type: "add",
        stat,
        parent: parent === HOME_ID ? null : parent,
        ...(result.stat_rate ? { stat_rate: result.stat_rate } : {}),
        ...kindField("electricity"),
      });
      if (this._tab === "electricity") {
        this._selected = stat;
      }
      this._showToast(this._t("rest_created", { name }));
    } catch (err) {
      // Nothing was created: the dialog stays with the reason, the name kept.
      const open = this._dialog;
      if (open?.kind === "rest" && this._sumSession === session) {
        this._dialog = { ...open, error: this._errorText(err) };
      } else {
        await this._handleError(err);
      }
    } finally {
      this._busy = false;
    }
  }

  /** Create the power helper of a rest device that can have one now, and set it in the draft. */
  async _addRestPower(stat: string): Promise<void> {
    if (!this.hass) {
      return;
    }
    const name = this._restPowerName(this._name(stat, this.draftOf("electricity")));
    this._busy = true;
    try {
      const result = await this.hass.callWS<{ stat_rate: string }>({ type: `${DOMAIN}/add_rest_power`, stat, name });
      if (this._dialog?.kind === "actions" && this._dialog.stat === stat) {
        this._dialog = null;
      }
      await this._load();
      this._change({ type: "set_rate", stat, stat_rate: result.stat_rate, ...kindField("electricity") });
      this._showToast(this._t("rest_power_added", { name }));
    } catch (err) {
      await this._handleError(err);
    } finally {
      this._busy = false;
    }
  }

  /** The changes a save adds for the rest devices of the draft (see `restAuto`). */
  _restAuto(): RestAuto {
    return restAuto(
      this._restPrefs(),
      this._snapshot?.prefs.device_consumption ?? [],
      this._changes,
      [...this._rests()],
    );
  }

  /** The lines of the save confirmation for what the save adds for rest devices. */
  private _renderRestAuto(auto: RestAuto | undefined): TemplateResult | typeof nothing {
    if (!auto?.changes.length) {
      return nothing;
    }
    const devices = this.draftOf("electricity");
    const name = (stat: string) => this._name(stat, devices);
    const powerLine = (stat: string) => {
      const device = devices.find((d) => d.stat_consumption === stat);
      const parent = device ? restParent(device) : HOME_ID;
      // Home's power needs the home meter's power sensor and one on every top-level device.
      return parent === HOME_ID
        ? this._t("rest_auto_power_removed_home", { name: name(stat) })
        : this._t("rest_auto_power_removed", { name: name(stat), parent: this._restParentName(parent) });
    };
    return html`<ul class="rest-auto">
      ${auto.removed.map((stat) => html`<li>${this._t("rest_auto_removed", { name: name(stat) })}</li>`)}
      ${auto.power.map((stat) => html`<li>${powerLine(stat)}</li>`)}
    </ul>`;
  }

  /**
   * After a write: the rest devices whose helpers could not be updated (a
   * missing list means none) get a hint with Retry, and the toast of the
   * write (`done`) says so too.
   */
  private _restSynced(result: { rest_failed?: string[] }, done: string | null): void {
    this._restFailed = Array.isArray(result.rest_failed) ? result.rest_failed : [];
    const failed = this._restFailed;
    const failure =
      failed.length === 1
        ? this._t("rest_sync_failed", { name: this._name(failed[0]) })
        : failed.length > 1
          ? this._t("rest_sync_failed_many", { count: String(failed.length) })
          : null;
    const text = [done, failure].filter(Boolean).join(" ");
    if (text) {
      this._showToast(text);
    }
  }

  /** Bring the rest helpers in line with the saved settings again. */
  async _retryRestSync(): Promise<void> {
    if (!this.hass) {
      return;
    }
    this._busy = true;
    try {
      const result = await this.hass.callWS<{ rest_failed: string[] }>({ type: `${DOMAIN}/retry_rest_sync` });
      this._restSynced(result, null);
      if (this._restFailed.length === 0) {
        this._showToast(this._t("rest_sync_done"));
      }
      await this._load();
    } catch (err) {
      await this._handleError(err);
    } finally {
      this._busy = false;
    }
  }

  /**
   * Delete the helpers of a rest device that was removed outside the panel,
   * or (`power`) only the power helper its device no longer uses.
   */
  async _deleteRestHelpers(stat: string, power = false): Promise<void> {
    if (!this.hass) {
      return;
    }
    const name = this._name(stat);
    this._busy = true;
    try {
      await this.hass.callWS({ type: `${DOMAIN}/delete_rest_helpers`, stat, ...(power ? { power: true } : {}) });
      if (this._dialog?.kind === "untracked") {
        this._dialog = null;
      }
      if (!power) {
        this._restFailed = this._restFailed.filter((s) => s !== stat);
      }
      this._showToast(this._t(power ? "rest_power_helper_deleted" : "rest_helpers_deleted", { name }));
      await this._load();
    } catch (err) {
      await this._handleError(err);
    } finally {
      this._busy = false;
    }
  }

  /**
   * Whether the saved settings give the rest device `stat` a power sensor its
   * formula can no longer calculate (changed outside the panel), and the
   * draft still does: the next save removes it (`restAuto`).
   */
  private _restPowerLost(stat: string): boolean {
    const prefs = this._snapshot?.prefs;
    const saved: RestPrefs = {
      energy_sources: prefs?.energy_sources ?? [],
      device_consumption: prefs?.device_consumption ?? [],
    };
    const rests = restStats(this._snapshot?.rest, saved.device_consumption);
    return restPowerLost(saved, stat, rests) && restPowerLost(this._restPrefs(), stat, [...this._rests()]);
  }

  /**
   * The panel's hints of rest devices at a block: a rest device's problem
   * (saved settings), a power it can no longer calculate or a power helper
   * that is no longer its power sensor (unless the draft makes it that
   * again), at Home each rest device removed outside the panel that the draft
   * does not add again and that a saved setting held (R7; never saved, it
   * may be another draft's), and a failed update at its rest device, or at
   * Home when the draft has no such device.
   */
  private _restHints(stat: string): Hint[] {
    if (this._tab !== "electricity") {
      return [];
    }
    const status = this._snapshot?.rest;
    const present = new Set(this.draftOf("electricity").map((d) => d.stat_consumption));
    const hint = (code: string, data: Record<string, unknown>): Hint => ({ code, stat, kind: "electricity", data });
    const hints: Hint[] = [];
    const entry = stat !== "removed_outside" && stat !== "unsaved" ? status?.[stat] : undefined;
    if (entry !== undefined && !Array.isArray(entry) && entry.problem && present.has(stat)) {
      hints.push(hint("rest_problem", { problem: entry.problem, parent: entry.parent }));
    }
    if (entry !== undefined && !Array.isArray(entry) && present.has(stat) && this._restPowerLost(stat)) {
      hints.push(hint("rest_power_lost", { parent: entry.parent }));
    }
    const rate = this.draftOf("electricity").find((d) => d.stat_consumption === stat)?.stat_rate;
    if (entry !== undefined && !Array.isArray(entry) && entry.power_unused && entry.power && rate !== entry.power) {
      hints.push(hint("rest_power_unused", { power: entry.power }));
    }
    if (stat === HOME_ID) {
      const removed = Array.isArray(status?.removed_outside) ? status.removed_outside : [];
      const unsaved = Array.isArray(status?.unsaved) ? status.unsaved : [];
      hints.push(
        ...removed
          .filter((rest) => !present.has(rest) && !unsaved.includes(rest))
          .map((rest) => hint("rest_removed_outside", { rest })),
      );
    }
    for (const rest of this._restFailed) {
      if ((present.has(rest) ? rest : HOME_ID) === stat) {
        hints.push(hint("rest_sync_failed", { rest }));
      }
    }
    return hints;
  }

  /**
   * Create the sum helper(s) right away, then put the new meter into the
   * draft as one step: at the parent, the group's nested groups and every
   * device of the sum below it (sources stay sources). When the sum replaces
   * its only device (see `sumReplaceable`), the new meter takes that
   * device's place instead (`_replaceSteps`). A group left empty disappears
   * by itself. Undo takes back the draft; the helper stays.
   */
  async _createSum(dialog: SumDialog): Promise<void> {
    if (!this.hass) {
      return;
    }
    const name = this._renameValue.trim();
    const devices = this.draft;
    const groups = this._groups;
    const sum = this._sumContext();
    const { all } = sumMembers(sum, dialog);
    const parent = sumParent(sum, dialog);
    // A group inside another group: the meter takes its place there.
    const enclosing = dialog.group !== null ? (groups.find((g) => g.id === dialog.group)?.group ?? null) : null;
    const nested = dialog.group !== null ? groups.filter((g) => g.group === dialog.group).map((g) => g.id) : [];
    const following = new Set(nested.flatMap((id) => groupDevices(groups, id)));
    const moves = all.filter((stat) => devices.some((d) => d.stat_consumption === stat) && !following.has(stat));
    const { rates } = sumRates(sum, all);
    const grossOk = sumHolders(sum, all, sumSaveFirst(sum, all)).filter((stat) => dialog.grossOk?.includes(stat));
    const replacing = dialog.replace === false ? null : sumReplaceable(sum, all);
    // A group's meter takes the group's place, a free one the device's group.
    const replaceGroup =
      dialog.group !== null ? enclosing : (groups.find((g) => g.members.includes(replacing ?? ""))?.id ?? null);
    // The list the sum is for: the user may switch tabs while it is created.
    const tab = this._tab;
    const deviceKind = this._deviceKind();
    const kind = this._kind();
    const session = this._sumSession;
    this._busy = true;
    try {
      const result = await this.hass.callWS<{ entity_id: string; stat_rate: string | null }>({
        type: `${DOMAIN}/create_sum_meter`,
        kind: deviceKind,
        name,
        entity_ids: all,
        ...(rates.length ? { rate_entity_ids: rates, rate_name: this._sumRateName(name) } : {}),
        ...(grossOk.length ? { gross_ok: grossOk } : {}),
      });
      // Only this sum's dialog closes, not one opened while it was created.
      if (this._dialog?.kind === "sum" && this._sumSession === session) {
        this._dialog = null;
      }
      await this._load();
      const stat = result.entity_id;
      const groupMoves = nested.map((id) => ({ type: "move_group" as const, id, parent: stat, ...kind }));
      // The field named the helper; a user-set name of the replaced device becomes it too.
      const replaced = (
        replacing !== null
          ? this._replaceSteps(replacing, stat, result.stat_rate, replaceGroup, groupMoves, deviceKind)
          : []
      ).map((change) => (change.type === "add" && change.name !== undefined ? { ...change, name } : change));
      this._changeAll(
        replaced.length
          ? replaced
          : [
              { type: "add", stat, parent, ...(result.stat_rate ? { stat_rate: result.stat_rate } : {}), ...kind },
              ...(enclosing !== null ? [{ type: "set_group" as const, stat, group: enclosing, ...kind }] : []),
              ...groupMoves,
              ...moves.map((member) => ({ type: "move" as const, stat: member, parent: stat, ...kind })),
            ],
      );
      if (this._tab === tab) {
        this._selected = stat;
      }
      this._showToast(this._t("sum_created", { name }));
    } catch (err) {
      // Nothing was created: the dialog stays with the reason, the input kept.
      const open = this._dialog;
      if (open?.kind === "sum" && this._sumSession === session) {
        this._dialog = { ...open, error: this._errorText(err) };
      } else {
        await this._handleError(err);
      }
    } finally {
      this._busy = false;
    }
  }

  /**
   * Put the free sensor `newStat` in the place of the device `oldStat` as one
   * step (one undo): same parent, group, child devices and the name the user
   * set; `newRate` becomes its power sensor. Groups below the old meter move
   * along to the new one, so its children keep their groups. The new meter
   * is selected.
   */
  _replace(oldStat: string, newStat: string, newRate: string | null = null): void {
    const groupOf = this._groups.find((g) => g.members.includes(oldStat))?.id ?? null;
    const changes = this._replaceSteps(oldStat, newStat, newRate, groupOf);
    if (changes.length === 0) {
      return;
    }
    this._changeAll(changes);
    this._selected = newStat;
  }

  /**
   * The changes of `_replace` in the list `deviceKind` (default: the tab's),
   * with the new meter in the group `groupOf`; `groupMoves` (a sum's nested
   * groups) move along with the groups below the old meter. The last argument
   * is the list the steps start from (default: the draft). Nothing for an
   * unknown device. `newStat` must not be in the draft yet.
   */
  private _replaceSteps(
    oldStat: string,
    newStat: string,
    newRate: string | null,
    groupOf: string | null,
    groupMoves: Change[] = [],
    deviceKind: DeviceKind = this._deviceKind(),
    { devices, groups }: { devices: Device[]; groups: Group[] } = this._draftState(deviceKind),
  ): Change[] {
    const kind = kindField(deviceKind);
    const changes = replaceChanges(devices, groupOf, oldStat, newStat, { kind: deviceKind, newRate });
    if (changes.length === 0) {
      return [];
    }
    const below = groups
      .filter((g) => g.parent === oldStat && g.group === null)
      .map((g) => ({ type: "move_group" as const, id: g.id, parent: newStat, ...kind }));
    // Before the device moves, which would take the children out of their groups.
    const firstMove = changes.findIndex((c) => c.type === "move" || c.type === "remove");
    changes.splice(firstMove, 0, ...groupMoves, ...below);
    return changes;
  }

  // --- solar setup ------------------------------------------------------------

  /** Whether the draft has a solar source. */
  private _hasSolar(): boolean {
    return this.draftSources.some((s) => s.type === "solar" && !!s.stat_energy_from);
  }

  /** The solar sources the setup can use: the draft's (saved or new). */
  private _setupSolars(): string[] {
    return this.draftSources
      .filter((s) => s.type === "solar" && typeof s.stat_energy_from === "string" && s.stat_energy_from !== "")
      .map((s) => s.stat_energy_from as string);
  }

  /** Whether "Solar feeds in here…" is offered for a device: electricity with a solar source. */
  private _offersSolarSetup(stat: string): boolean {
    return (
      this._tab === "electricity" &&
      this._hasSolar() &&
      !this._isRest(stat) &&
      this.draft.some((d) => d.stat_consumption === stat)
    );
  }

  /**
   * Open "Solar feeds in here…" for a device; the setup preselects the only
   * solar source. From a sum, `solar` is the solar source that was in it.
   */
  _openSolarSetup(stat: string, solar?: string, fromBlock = false): void {
    this._sumSession++;
    // Left for a sensor's settings: as the user left it, once.
    const resume = this._setupResume;
    this._setupResume = null;
    if (resume !== null && resume.stat === stat) {
      this._dialog = { ...resume };
      return;
    }
    this._dialog = solar
      ? { kind: "solar", stat, solar, ...(fromBlock ? { place: true } : {}) }
      : { kind: "solar", stat };
  }

  /**
   * The setup created its helpers: put the gross meter in the device's place
   * in the draft (`_replaceSteps`, one undo step), with the gross power as its
   * power sensor. The user saves as usual. The answer may come after the
   * dialog was closed (Cancel or Escape while "Creating …"): it then closes
   * no dialog opened since, only one of the replaced device (or a sum it is
   * in), and the place is taken in the electricity list the setup was opened
   * on, whichever tab shows now.
   */
  private async _onSolarCreated(dialog: SolarDialog, detail: SolarCreatedDetail): Promise<void> {
    const { stat, entity_id, name, old, above } = detail;
    // The setup is only offered on the electricity tab; the tab cannot
    // change while its dialog is open.
    const deviceKind: DeviceKind = "electricity";
    this._busy = true;
    const oldNames = [old, ...above.map((made) => this._name(made.stat, this.draftOf(deviceKind)))];
    try {
      const open = this._dialog;
      if (open === dialog || (open?.kind === "solar" && open.stat === stat)) {
        this._dialog = null;
      }
      await this._load();
      // One step for all meters: each replacement starts from the one before.
      let state = this._draftState(deviceKind);
      const changes: Change[] = [];
      const replaced: string[] = [];
      const made = [detail, ...above];
      for (const { stat: from, entity_id: to } of made) {
        this._standsIn.set(to, from);
      }
      for (const { stat: from, entity_id: to, stat_rate: power } of made) {
        const groupOf = state.groups.find((g) => g.members.includes(from))?.id ?? null;
        const steps = this._replaceSteps(from, to, power, groupOf, [], deviceKind, state);
        if (steps.length) {
          state = applyAllChanges(state.devices, state.groups, steps, deviceKind);
          changes.push(...steps);
          replaced.push(from);
        }
      }
      if (changes.length) {
        // A dialog of the replaced device would leave a change on a removed one.
        if (replaced.some((gone) => this._dialogOf(gone))) {
          this._close();
        }
        this._changeAll(changes);
        if (this._tab === deviceKind && replaced.includes(stat)) {
          this._selected = entity_id;
        }
      }
      // A device may have left the draft meanwhile: then its meter is only created.
      const done = made.flatMap((m, i) => (replaced.includes(m.stat) ? [i] : []));
      const texts = made.flatMap((m, i) =>
        done.includes(i)
          ? []
          : [
              this._t("solar_setup_created_only", {
                name: i ? this._name(m.entity_id, this.draftOf(deviceKind)) : name,
                old: oldNames[i],
              }),
            ],
      );
      if (done.length) {
        texts.unshift(
          above.length
            ? this._t("solar_setup_done_above", { names: done.map((i) => oldNames[i]).join(", ") })
            : this._t("solar_setup_done", { name, old }),
        );
      }
      this._showToast(texts.join(" "));
    } catch (err) {
      await this._handleError(err);
    } finally {
      this._busy = false;
    }
  }

  /** Whether the open dialog is about the device `stat`: its own, or a sum it is in. */
  private _dialogOf(stat: string): boolean {
    const open = this._dialog;
    if (open === null) {
      return false;
    }
    if (open.kind === "power") {
      return open.target.kind === "device" && open.target.stat === stat;
    }
    if (open.kind === "sum") {
      return sumMembers(this._sumContext(), open).all.includes(stat);
    }
    return "stat" in open && open.stat === stat;
  }

  /** *Set up* failed: the dialog stays open. */
  private async _onSolarFailed(err: unknown): Promise<void> {
    this._busy = true;
    try {
      await this._handleError(err);
    } finally {
      this._busy = false;
    }
  }

  /** Free sensors of the tab that are not added in the draft yet, matching `search`. */
  _freeCandidates(search: string = this._search): Candidate[] {
    const used = this._usedInDraft();
    search = search.trim().toLowerCase();
    return this._candidates().filter(
      (c) =>
        !used.has(c.stat) &&
        (!search ||
          [c.name, c.stat, c.area_name, c.device_name].some((v) =>
            v?.toLowerCase().includes(search),
          )),
    );
  }

  // --- rendering ------------------------------------------------------------

  protected override updated(changed: PropertyValues<this>): void {
    if (changed.has("_changes")) {
      this._keepDraft();
    }
    // The first fit waits for a sized viewport; a zoom or search before it wins.
    if (!this._fitted && this._autoFit && this._snapshot) {
      this._fitted = this.fit();
    }
    this._observeViewport();
    this._observeFooter();
    if (this._dialog?.kind === "power") {
      // A select's own bindings come before its options, and a new list of
      // sensors (states pushed by HA) may shift them: pick the sensor by value.
      for (const select of this.renderRoot.querySelectorAll<HTMLSelectElement>("select.power-picker")) {
        select.value = select.dataset.value ?? "";
      }
    }
    if (!changed.has("_dialog")) {
      return;
    }
    const dialog = this.renderRoot.querySelector<HTMLDialogElement>("dialog");
    if (!dialog) {
      return;
    }
    if (this._dialog && !dialog.open) {
      dialog.showModal?.();
    } else if (!this._dialog && dialog.open) {
      dialog.close?.();
    }
  }

  private _reload(): void {
    this._snapshot = null;
    this._loadError = null;
    void this._load();
  }

  protected override render(): TemplateResult {
    return html`
      <div class="header">
        ${this.narrow
          ? html`<button
              class="icon"
              aria-label=${this._t("menu")}
              @click=${() =>
                this.dispatchEvent(new Event("hass-toggle-menu", { bubbles: true, composed: true }))}
            >
              ${icon("menu")}
            </button>`
          : nothing}
        <h1>${this._t("title")}</h1>
        ${this.narrow
          ? html`<button
              class="icon"
              aria-label=${this._t("more")}
              @click=${() => (this._dialog = { kind: "menu" })}
            >
              ${icon("dots")}
            </button>`
          : html`<div class="header-actions">
              <button ?disabled=${!this._snapshot} @click=${() => this._openBackups(true)}>
                ${icon("undo")} ${this._t("undo")}
              </button>
              <button ?disabled=${!this._snapshot} @click=${() => this._openBackups(false)}>
                ${icon("history")} ${this._t("backups")}
              </button>
              <button
                class="icon"
                aria-label=${this._t("reload")}
                title=${this._t("reload")}
                @click=${() => this._reload()}
              >
                ${icon("refresh")}
              </button>
            </div>`}
      </div>
      ${this._renderBody()} ${this._renderFooter()} ${this._renderDialog()}
      ${this._toast && !this._dialog ? this._renderToast() : nothing}
    `;
  }

  /**
   * The message of the moment. While a dialog is open it is shown inside the
   * dialog: a modal dialog sits in the top layer, above everything else.
   */
  private _renderToast(): TemplateResult {
    const overFooter = !this._dialog && (this._changes.length > 0 || this._multi.size > 0);
    return html`<div class="toast ${overFooter ? "over-footer" : ""}" role="status">${this._toast}</div>`;
  }

  private _renderBody(): TemplateResult {
    if (this._loadError) {
      return html`<div class="message error">${this._t("load_failed")}<br />${this._loadError}</div>`;
    }
    if (!this._snapshot) {
      return html`<div class="message">${this._t("loading")}</div>`;
    }
    return html`
      <div class="tabs" role="tablist" aria-label=${this._t("tabs_label")}>
        ${TABS.map(
          (tab) => html`<button
            role="tab"
            class=${this._tab === tab ? "active" : ""}
            aria-selected=${String(this._tab === tab)}
            data-tab=${tab}
            @click=${() => this.setTab(tab)}
          >
            ${icon(tab === "water" ? "water" : tab === "gas" ? "fire" : "flash")} ${this._t(`tab_${tab}`)}
          </button>`,
        )}
      </div>
      ${this._news ? this._renderNews() : nothing}
      <div
        class="content ${this.narrow ? "narrow" : ""} ${!this.narrow && this._freeCollapsed ? "free-collapsed" : ""} ${this._changes.length || this._multi.size || this._selectMode ? "above-footer" : ""}"
      >
        ${this.narrow
          ? nothing
          : html`<aside class="column free">
              ${this._freeCollapsed ? this._renderFreeStrip() : this._renderCandidates(true)}
            </aside>`}
        <main class="column main">
          ${this._renderDiagram()}
        </main>
        ${this.narrow ? nothing : html`<aside class="column details">${this._renderDetails()}</aside>`}
      </div>
    `;
  }

  /** Decide once per opened panel; a fresh installation has nothing new, also not later. */
  private _checkNews(used: boolean): void {
    if (this._news !== null) {
      return;
    }
    this._news = showNews(stored(NEWS_KEY), used);
    if (!used) {
      store(NEWS_KEY, NEWS_VERSION);
    }
  }

  /** One line after an update: what is new, once in this browser. */
  private _renderNews(): TemplateResult {
    const done = () => {
      store(NEWS_KEY, NEWS_VERSION);
      this._news = false;
    };
    return html`<p class="news" role="note">
      <span
        ><strong>${this._t("news_title", { version: NEWS_VERSION })}</strong> ${this._t("news_text")}
        <a href=${NEWS_URL} target="_blank" rel="noreferrer" @click=${done}>${this._t("news_details")}</a></span
      >
      <button class="icon" aria-label=${this._t("close")} title=${this._t("close")} @click=${done}>✕</button>
    </p>`;
  }

  // --- diagram --------------------------------------------------------------

  /** The diagram layout of the current draft and tab. */
  diagramLayout() {
    const devices = this.draft;
    const roots = buildTree(devices);
    const values = this._values(devices);
    const rest = untracked(roots, values);
    for (const stat of this._gasMixed(roots)) {
      rest.set(stat, null);
    }
    const home = this._home();
    if (home?.value != null) {
      rest.set(HOME_ID, home.untracked);
    }
    const rows = sourceRows(this.draftSources, this._tab);
    return layout(
      displayTree(roots, this._groups),
      rows,
      values,
      rest,
      this._collapsed,
      this._tab === "water"
        ? WATER_PLACEHOLDER_ROLES
        : this._tab === "gas"
          ? GAS_PLACEHOLDER_ROLES
          : this._snapshot?.home_supported
          ? HOME_PLACEHOLDER_ROLES
          : PLACEHOLDER_ROLES,
      true,
      this._orientation,
      home?.value != null,
      this._solarRows(rows),
      this._withRest(),
    );
  }

  /** The solar sources placed at each device of the draft, as source rows (electricity only). */
  private _solarRows(rows: SourceRow[]): Map<string, SourceRow[]> {
    const found = new Map<string, SourceRow[]>();
    if (this._tab !== "electricity") {
      return found;
    }
    for (const [stat, solars] of solarPlaces(this.draftSources, this.draft, this._placed)) {
      found.set(
        stat,
        solars.flatMap((solar) => rows.filter((r) => r.stat === solar && r.role === "production")),
      );
    }
    return found;
  }

  /**
   * The solar sources placed nowhere in the draft, for the free sensors
   * column (electricity tab only; `any`: whatever tab shows).
   */
  _freeSolarStats(any = false): string[] {
    if (!any && this._tab !== "electricity") {
      return [];
    }
    return freeSolars(this.draftSources, this.draftOf("electricity"), this._placed);
  }

  /** What dropping the block of `solar` on `target` does (`solarDrop`), on the electricity tab. */
  _solarDrop(solar: string, target: string): "place" | "setup" | null {
    // A rest device is a calculated rest: no solar feeds into it.
    if (this._tab !== "electricity" || this._isRest(target)) {
      return null;
    }
    return solarDrop(
      solar,
      target,
      this.draft,
      this._placed,
      this._snapshot?.solar_counted ?? {},
      this._snapshot?.solar_holds ?? {},
    );
  }

  /** The name of a solar source, as its source block shows it. */
  _solarName(solar: string): string {
    return sourceRows(this.draftSources).find((r) => r.stat === solar && r.role === "production")?.name || this._name(solar);
  }

  /**
   * The panel's own hint at a device whose meter still counts a solar that
   * is placed at another device (after moving it): replace the meter.
   */
  private _solarElsewhereHints(stat: string): Hint[] {
    if (this._tab !== "electricity") {
      return [];
    }
    const found = solarElsewhere(this.draftSources, this.draft, this._placed, this._snapshot?.solar_counted ?? {}).get(stat);
    return (found ?? []).map(({ solar, placedAt }) => ({
      code: "solar_elsewhere",
      stat,
      kind: "electricity",
      data: { solar, placed_at: placedAt },
    }));
  }

  /** Home, as a target of a solar block, is the house connection. */
  private _solarTarget(target: string): string {
    return target === HOME ? SOLAR_AT_HOME : target;
  }

  /** A solar dropped or picked at `target`: on a meter that counts it, only placed; else the setup opens. */
  _putSolar(solar: string, target: string): void {
    if (this._solarDrop(solar, target) === "place") {
      void this._placeSolar(solar, target);
    } else {
      this._openSolarSetup(target, solar, true);
    }
  }

  /** Place a solar at the meter `stat` (null: nowhere); written at once. */
  async _placeSolar(solar: string, stat: string | null): Promise<void> {
    if (!this.hass) {
      return;
    }
    try {
      const result = await this.hass.callWS<{ places: Record<string, string> }>({
        type: `${DOMAIN}/place_solar`,
        solar,
        stat,
      });
      this._places = result.places;
      this._showToast(
        stat === null
          ? this._t("solar_block_removed", { solar: this._solarName(solar) })
          : stat === SOLAR_AT_HOME
            ? this._t("solar_block_at_home", { solar: this._solarName(solar) })
            : this._t("solar_block_placed", { solar: this._solarName(solar), device: this._name(stat) }),
      );
      await this._refreshHints();
    } catch (err) {
      this._showToast(errorText(this.hass, err));
    }
  }

  /**
   * The hints of the meters above a solar depend on its place: fetch them
   * again. Only the hints, and only for the same settings, so a change made
   * elsewhere is still noticed when the draft is saved. Without an answer the
   * hints stay as they are.
   */
  private async _refreshHints(): Promise<void> {
    try {
      const fresh = await this.hass!.callWS<Snapshot>({ type: `${DOMAIN}/get` });
      if (this._snapshot && fresh.hash === this._snapshot.hash) {
        this._snapshot = { ...this._snapshot, hints: fresh.hints };
      }
    } catch {
      // The next load brings them.
    }
  }

  /** A colour of the theme as a plain value, for the picture. */
  private _cssColor(value: string, fallback = "#888888"): string {
    const match = /^var\((--[^,)]+)(?:,\s*([^)]+))?\)$/.exec(value.trim());
    if (!match) {
      return value;
    }
    const resolved = getComputedStyle(this).getPropertyValue(match[1]).trim();
    return resolved || match[2]?.trim() || fallback;
  }

  /** One block of the picture, with the texts the diagram shows; `flows` maps block ids to their value. */
  private _exportBlock(
    block: Block,
    element: Element | undefined,
    devices: Device[],
    flows: Map<string, number | null>,
  ): ExportBlock {
    const title = element?.querySelector(".node-name")?.textContent?.trim() ?? "";
    const subs = [...(element?.querySelectorAll(".sub") ?? [])]
      .map((e) => e.textContent?.trim() ?? "")
      .filter(Boolean);
    const warn = Boolean(element?.querySelector(".badge"));
    // Only the marks the diagram shows: dismissed hints have none.
    const info = Boolean(element?.querySelector(".hint-mark"));
    if (block.kind === "device") {
      const stat = block.stat!;
      const device = devices.find((d) => d.stat_consumption === stat);
      const value = device ? (this._values([device]).get(stat) ?? null) : null;
      return {
        block,
        title: this._name(stat, devices),
        sub: value === null ? null : this._formatValue(value, stat),
        area:
          [this._restMissing(stat, value, devices)?.text, this._info(stat)?.area_name].filter(Boolean).join(" · ") ||
          null,
        color: this._cssColor("var(--primary-color, #03a9f4)"),
        warn,
        info,
        hidden: this._collapsed.has(stat) ? (block.node?.children.length ?? 0) : 0,
        mark: this._typeMarks && this._info(stat)?.stat_type ? typePath(this._info(stat)!.stat_type!) : null,
      };
    }
    if (block.kind === "group") {
      // A collapsed group: its devices and value; the header of a frame: its value.
      const value = flows.get(block.id) ?? null;
      const valueText =
        value === null ? null : this._formatValue(value, undefined, groupDevices(this._groups, block.group!.id));
      const lines = this._collapsed.has(block.id) ? [this._devicesText(block.group!.id), valueText] : [valueText];
      return {
        block,
        title: block.group!.name,
        sub: lines.filter(Boolean).join(" · ") || null,
        area: null,
        color: this._cssColor(GROUP_COLOR),
        warn: false,
      };
    }
    if (block.kind === "solar") {
      // Like a source: its role, the value, then the solar's name (which hiding names drops).
      return {
        block,
        title: this._roleLabel("production"),
        sub: this._sourceValueText(block),
        area: this._solarName(block.stat!),
        color: this._cssColor(SOURCE_COLORS.production),
        warn: false,
      };
    }
    const color =
      block.kind === "source" || block.kind === "placeholder"
        ? (SOURCE_COLORS[block.role ?? ""] ?? "var(--divider-color, #e0e0e0)")
        : "var(--secondary-text-color, #727272)";
    if (block.kind === "untracked") {
      // «without …» names devices, so it goes where hiding names drops it.
      const rest = this._untrackedText(block.stat!, flows.get(block.id), devices);
      return { block, title, sub: rest.value, area: rest.hint, color: this._cssColor(color), warn };
    }
    if (block.kind === "source" && block.stat) {
      // Like a device: the value, then the sensor name (which hiding names drops).
      return {
        block,
        title,
        sub: this._sourceValueText(block),
        area: block.source?.name || this._name(block.stat),
        color: this._cssColor(color),
        warn,
        info,
      };
    }
    // A late home meter is named in the text of Home.
    const named = block.kind === "home" && this._home()?.stale != null;
    return { block, title, sub: subs.join("\n") || null, area: null, color: this._cssColor(color), warn, named };
  }

  /** Save the whole diagram of this tab as a PNG, optionally without names. */
  async _saveImage(hideNames: boolean): Promise<void> {
    if (this._exporting) {
      return;
    }
    this._exporting = true;
    try {
      await this._writeImage(hideNames);
    } finally {
      this._exporting = false;
    }
  }

  private async _writeImage(hideNames: boolean): Promise<void> {
    const result = this.diagramLayout();
    const byId = new Map(result.blocks.map((b) => [b.id, b]));
    const devices = this.draft;
    const elements = [...(this.shadowRoot?.querySelectorAll(".canvas > .block") ?? [])];
    const flows = new Map(result.edges.map((e) => [e.to, e.power]));
    let items = result.blocks.map((block, index) => this._exportBlock(block, elements[index], devices, flows));
    if (hideNames) {
      items = anonymize(
        items,
        (n) => this._t("export_device", { n: String(n) }),
        (n) => this._t("export_group", { n: String(n) }),
      );
    }
    const maxPower = Math.max(0, ...result.edges.map((e) => e.power ?? 0));
    const edges: ExportEdge[] = result.edges.flatMap((edge) => {
      const from = byId.get(edge.from);
      const to = byId.get(edge.to);
      if (!from || !to) {
        return [];
      }
      const width = strokeWidth(edge.power, maxPower);
      const head = arrowSize(width);
      return [
        {
          d: edgePath(from, to, head.length - 1, this._orientation),
          color: this._cssColor(this._edgeColor(edge, byId), "#727272"),
          width,
          dashed: edgeDashed(edge, from),
          head: arrowHead(from, to, head.half, head.length, this._orientation),
        },
      ];
    });
    const now = new Date().toISOString();
    const footer = [
      this._t("export_footer", {
        tab: this._t(`tab_${this._tab}`),
        period: this._t(`period_${this._period}`),
        time: formatDateTime(this.hass, now),
      }),
      ...(this._changes.length ? [this._t("export_draft")] : []),
    ].join(" · ");
    const theme = {
      background: this._cssColor("var(--primary-background-color, #fafafa)"),
      text: this._cssColor("var(--primary-text-color, #212121)"),
      secondary: this._cssColor("var(--secondary-text-color, #727272)"),
      card: this._cssColor("var(--card-background-color, #ffffff)"),
      divider: this._cssColor("var(--divider-color, #e0e0e0)"),
      group: this._cssColor(GROUP_COLOR),
    };
    const svg = diagramSvg(result, items, edges, { theme, footer });
    // The picture may be wider than the diagram (a long footer): the canvas takes its size.
    const size = diagramSize(result, footer);
    try {
      const png = await this._toPng(svg, size.width, size.height);
      downloadBlob(`energy-flow-mapper-${this._tab}-${fileStamp(now).slice(0, 10)}.png`, png);
      this._close();
    } catch {
      // Closed first: the message would be hidden behind the dialog.
      this._close();
      this._showToast(this._t("export_failed"));
    }
  }

  /** Show or hide the coverage at Home and remember the choice. */
  setCoverage(on: boolean): void {
    this._coverage = on;
    store(COVERAGE_KEY, on ? "on" : "off");
  }

  /** Fold the free sensors to a strip (more room for the diagram) or open them; remembered. */
  setFreeCollapsed(on: boolean): void {
    this._freeCollapsed = on;
    store(FREE_COLLAPSED_KEY, on ? "on" : "off");
  }

  /** Show or hide the marks of helpers and external statistics and remember the choice. */
  setTypeMarks(on: boolean): void {
    this._typeMarks = on;
    store(TYPE_MARKS_KEY, on ? "on" : "off");
  }

  /**
   * What a helper or external statistic is, for its mark («Helper: integral»);
   * null for a device's own sensor.
   */
  _typeText(stat: string): string | null {
    const info = this._info(stat);
    const type: StatType | null | undefined = info?.stat_type;
    if (!type) {
      return null;
    }
    const text =
      type === "external"
        ? this._t("type_external")
        : type === "helper"
          ? this._t("type_helper")
          : this._t("type_helper_kind", { kind: this._t(`type_${type}`) });
    return info?.created_helper ? `${text} · ${this._t("created_by")}` : text;
  }

  /** Run the diagram the other way, fit it again and remember the choice. */
  setOrientation(orientation: Orientation): void {
    this._orientation = orientation;
    store(ORIENTATION_KEY, orientation);
    this._autoFit = true;
    this.fit();
  }

  /** A switch of the toolbar: highlighted and pressed while on; a click turns it over. */
  private _switchButton(
    cls: string,
    on: boolean,
    label: StringKey,
    set: (on: boolean) => void,
    title?: StringKey,
  ): TemplateResult {
    return html`<button
      class="${cls} ${on ? "active" : ""}"
      aria-pressed=${String(on)}
      title=${title ? this._t(title) : nothing}
      @click=${() => set(!on)}
    >
      ${this._t(label)}
    </button>`;
  }

  private _viewport(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>(".viewport");
  }

  /**
   * Devices of the tab whose name, area or statistic contains the search text.
   * Only the part of the statistic after the domain counts, so "sensor" does
   * not match every device.
   */
  findMatches(query: string = this._find): string[] {
    const text = query.trim().toLowerCase();
    if (!text) {
      return [];
    }
    const devices = this.draft;
    return devices
      .map((d) => d.stat_consumption)
      .filter((stat) =>
        [this._name(stat, devices), stat.slice(stat.indexOf(".") + 1), this._info(stat)?.area_name].some((v) =>
          v?.toLowerCase().includes(text),
        ),
      );
  }

  /** Search the diagram and show the first match. */
  setFind(query: string): void {
    this._find = query;
    this._findIndex = 0;
    this._showMatch();
  }

  /** Show the next match (Enter in the search field). */
  nextMatch(): void {
    const count = this.findMatches().length;
    if (count > 0) {
      this._findIndex = (this._findIndex + 1) % count;
      this._showMatch();
    }
  }

  /**
   * Open the collapsed devices above the current match, select it and move it
   * to the middle of the viewport, zooming in if the diagram is very small.
   */
  private _showMatch(): void {
    const stat = this.findMatches()[this._findIndex];
    if (stat !== undefined) {
      this._reveal(stat);
    }
  }

  /**
   * Open the collapsed devices and groups above a block, select it and move
   * it to the middle.
   */
  private _reveal(stat: string): void {
    const devices = this.draft;
    const groups = this._groups;
    const collapsed = new Set(this._collapsed);
    // The group of a device and the groups around it.
    const openGroups = (member: string) => {
      let group = groups.find((g) => g.members.includes(member));
      const opened = new Set<string>();
      while (group !== undefined && !opened.has(group.id)) {
        opened.add(group.id);
        collapsed.delete(groupBlockId(group.id));
        const enclosing = group.group;
        group = groups.find((g) => g.id === enclosing);
      }
    };
    openGroups(stat);
    let parent = devices.find((d) => d.stat_consumption === stat)?.included_in_stat;
    const seen = new Set<string>();
    while (parent && !seen.has(parent)) {
      seen.add(parent);
      collapsed.delete(parent);
      openGroups(parent);
      parent = devices.find((d) => d.stat_consumption === parent)?.included_in_stat;
    }
    this._collapsed = collapsed;
    this._selected = stat;
    const blocks = this.diagramLayout().blocks;
    const block =
      blocks.find((b) => b.kind === "device" && b.stat === stat) ??
      blocks.find((b) => b.kind === "source" && b.stat === stat);
    const viewport = this._viewport();
    if (!block || !viewport?.clientWidth) {
      return;
    }
    this._autoFit = false;
    const k = Math.min(MAX_ZOOM, Math.max(this._zoom.k, FIND_ZOOM));
    this._zoom = {
      k,
      x: viewport.clientWidth / 2 - (block.x + block.w / 2) * k,
      y: viewport.clientHeight / 2 - (block.y + block.h / 2) * k,
    };
  }

  /** CSS class of a device block while searching: the current match, another match, or dimmed. */
  private _findClass(stat: string): string {
    if (!this._find.trim()) {
      return "";
    }
    const matches = this.findMatches();
    if (!matches.includes(stat)) {
      return "dim";
    }
    return matches[this._findIndex] === stat ? "match current" : "match";
  }

  /** Fit the whole diagram into the viewport; false while it has no size yet. */
  fit(): boolean {
    const viewport = this._viewport();
    const width = viewport?.clientWidth ?? 0;
    const height = viewport?.clientHeight ?? 0;
    if (!width || !height) {
      return false;
    }
    const { width: w, height: h } = this.diagramLayout();
    const k = Math.min(1.4, Math.max(MIN_ZOOM, Math.min(width / w, height / h)));
    this._zoom = { k, x: (width - w * k) / 2, y: Math.max(0, (height - h * k) / 2) };
    return true;
  }

  /** Zoom by `factor`, keeping the point (px, py) of the viewport in place. */
  zoomAt(px: number, py: number, factor: number): void {
    const { x, y, k } = this._zoom;
    const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k * factor));
    const ratio = next / k;
    this._zoom = { k: next, x: px - (px - x) * ratio, y: py - (py - y) * ratio };
  }

  private _zoomCenter(factor: number): void {
    this._autoFit = false;
    const viewport = this._viewport();
    this.zoomAt((viewport?.clientWidth ?? 0) / 2, (viewport?.clientHeight ?? 0) / 2, factor);
  }

  private _local(event: PointerEvent | WheelEvent): { x: number; y: number } {
    const rect = this._viewport()?.getBoundingClientRect();
    return { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) };
  }

  _onWheel(event: WheelEvent): void {
    event.preventDefault();
    this._autoFit = false;
    const { x, y } = this._local(event);
    this.zoomAt(x, y, Math.exp(-event.deltaY * 0.0015));
  }

  _onPointerDown(event: PointerEvent): void {
    this._pointerType = event.pointerType || "mouse";
    if ((event.target as Element).closest?.(".block, button, a")) {
      return;
    }
    (event.currentTarget as Element | null)?.setPointerCapture?.(event.pointerId);
    this._pointers.set(event.pointerId, this._local(event));
  }

  /** One pointer pans; two pointers pinch-zoom around their midpoint. */
  _onPointerMove(event: PointerEvent): void {
    const previous = this._pointers.get(event.pointerId);
    if (!previous) {
      return;
    }
    this._autoFit = false;
    const before = [...this._pointers.values()];
    const current = this._local(event);
    this._pointers.set(event.pointerId, current);
    if (this._pointers.size === 1) {
      this._zoom = {
        ...this._zoom,
        x: this._zoom.x + current.x - previous.x,
        y: this._zoom.y + current.y - previous.y,
      };
      return;
    }
    const after = [...this._pointers.values()];
    const distance = (points: { x: number; y: number }[]) =>
      Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
    const middle = (points: { x: number; y: number }[]) => ({
      x: (points[0].x + points[1].x) / 2,
      y: (points[0].y + points[1].y) / 2,
    });
    const [m0, m1] = [middle(before), middle(after)];
    this._zoom = { ...this._zoom, x: this._zoom.x + m1.x - m0.x, y: this._zoom.y + m1.y - m0.y };
    if (distance(before) > 0) {
      this.zoomAt(m1.x, m1.y, distance(after) / distance(before));
    }
  }

  _onPointerUp(event: PointerEvent): void {
    this._pointers.delete(event.pointerId);
  }

  private _renderDiagram(): TemplateResult {
    const devices = this.draft;
    const result = this.diagramLayout();
    const blocks = new Map(result.blocks.map((b) => [b.id, b]));
    const maxPower = Math.max(0, ...result.edges.map((e) => e.power ?? 0));
    // The edge into a block carries its value; for groups the layout sums it.
    const flows = new Map(result.edges.map((e) => [e.to, e.power]));
    const power = this._values(devices);
    const rest = untracked(buildTree(devices), power);
    for (const stat of this._gasMixed(buildTree(devices))) {
      rest.set(stat, null);
    }
    const home = this._home();
    if (home?.value != null) {
      rest.set(HOME_ID, home.untracked);
    }
    const known = buildTree(devices)
      .map((n) => power.get(n.stat))
      .filter((v): v is number => v != null);
    // A negative sum (a meter that went backwards) is no consumption of Home.
    const sum = known.reduce((a, b) => a + b, 0);
    const measured = known.length && sum >= 0 ? sum : null;
    const { x, y, k } = this._zoom;
    return html`
      <section class="card diagram-card">
        <div class="card-header">
          <h2>${this._t(this._diagramTitle())}</h2>
          <div class="periods" role="group" aria-label=${this._t("period_label")}>
            ${(["now", "today", "week", "month"] as const).map(
              (period) => html`<button
                class=${this._period === period ? "active" : ""}
                aria-pressed=${String(this._period === period)}
                data-period=${period}
                @click=${() => this.setPeriod(period)}
              >
                ${this._t(`period_${period}`)}
              </button>`,
            )}
          </div>
          ${this._renderToolbar()}
        </div>
        ${this._renderHint()} ${this._renderFind()}
        <div
          class="viewport ${this._dragged ? "dragging" : ""}"
          @wheel=${(e: WheelEvent) => this._onWheel(e)}
          @pointerdown=${(e: PointerEvent) => this._onPointerDown(e)}
          @pointermove=${(e: PointerEvent) => this._onPointerMove(e)}
          @pointerup=${(e: PointerEvent) => this._onPointerUp(e)}
          @pointercancel=${(e: PointerEvent) => this._onPointerUp(e)}
        >
          <div
            class="canvas"
            style="width:${result.width}px;height:${result.height}px;transform:translate(${x}px, ${y}px) scale(${k})"
          >
            <svg class="edges" width=${result.width} height=${result.height} aria-hidden="true">
              ${result.edges.map((edge) => this._renderEdge(edge, blocks, maxPower))}
            </svg>
            ${result.frames.map((frame) => this._renderFrame(frame))}
            ${result.blocks.map((block) => this._renderBlock(block, devices, measured, rest, flows))}
          </div>
        </div>
      </section>
    `;
  }

  /** The diagram's tools; on a phone only once opened, so the diagram keeps the room. */
  private _renderToolbar(): TemplateResult | typeof nothing {
    if (this.narrow && !this._toolsOpen) {
      return nothing;
    }
    return html`<div class="toolbar">
            ${this._suggestions().length >= 2
              ? html`<button class="apply-all" @click=${() => this._applyAllSuggestions()}>
                  ${icon("lightbulb")} ${this._t("suggestion_apply_all")}
                </button>`
              : nothing}
            ${this._hasDevices()
              ? html`${this._switchButton("select-mode", this._selectMode, "select_mode", (on) => this.setSelectMode(on), "select_mode_hint")}
                <button class="suggest-groups" @click=${() => this._suggestGroups()}>${this._t("suggest_groups")}</button>`
              : nothing}
            ${this._tab === "electricity" && (this._coverageRatio() !== null || this._energyLoading())
              ? this._switchButton("coverage-toggle", this._coverage, "coverage_toggle", (on) => this.setCoverage(on))
              : nothing}
            ${this._hasDevices()
              ? this._switchButton("types-toggle", this._typeMarks, "types_toggle", (on) => this.setTypeMarks(on))
              : nothing}
            <div class="orientation" role="group" aria-label=${this._t("orientation_label")}>
              ${(["horizontal", "vertical"] as const).map(
                (orientation) => html`<button
                  class=${this._orientation === orientation ? "active" : ""}
                  aria-pressed=${String(this._orientation === orientation)}
                  @click=${() => this.setOrientation(orientation)}
                >
                  ${this._t(`orientation_${orientation}`)}
                </button>`,
              )}
            </div>
            <button
              class="icon"
              aria-label=${this._t("zoom_out")}
              title=${this._t("zoom_out")}
              @click=${() => this._zoomCenter(1 / 1.25)}
            >
              −
            </button>
            <button
              class="icon"
              aria-label=${this._t("zoom_in")}
              title=${this._t("zoom_in")}
              @click=${() => this._zoomCenter(1.25)}
            >
              +
            </button>
            <button
              @click=${() => {
                this._autoFit = true;
                this.fit();
              }}
            >
              ${this._t("fit")}
            </button>
            <button class="export-image" @click=${() => (this._dialog = { kind: "export", hideNames: false })}>
              ${this._t("export_image")}
            </button>
          </div>`;
  }

  /**
   * How to use the diagram, the link to ignored suggestions and the loading
   * note. On a phone the help text shows only once asked for.
   */
  private _renderHint(): TemplateResult | typeof nothing {
    const ignored = this._ignored.some((p) => p.kind === this._tab) || this._hasDismissedHints();
    const help = !this.narrow || this._helpOpen;
    const loading = this._energyLoading();
    if (!ignored && !help && !loading) {
      return nothing;
    }
    return html`<p class="hint">
      ${ignored
        ? html`<button class="link" @click=${() => void this._clearIgnored()}>
            ${this._t("suggestion_show_ignored")}
          </button>`
        : nothing}
      ${help ? html`${this._t("devices_hint")} ${this._t("sources_hint")} ${this._t("zoom_hint")}` : nothing}
      ${loading ? html`<span class="loading">${this._t("energy_loading")}</span>` : nothing}
    </p>`;
  }

  /** On a phone: open and close the tools and the help text, next to the search. */
  private _renderPhoneToggles(): TemplateResult | typeof nothing {
    if (!this.narrow) {
      return nothing;
    }
    return html`<button
        class="tools-toggle ${this._toolsOpen ? "active" : ""}"
        aria-expanded=${String(this._toolsOpen)}
        @click=${() => (this._toolsOpen = !this._toolsOpen)}
      >
        ${this._t("tools")} ${this._toolsOpen ? "▴" : "▾"}
      </button>
      <button
        class="help-toggle icon ${this._helpOpen ? "active" : ""}"
        aria-expanded=${String(this._helpOpen)}
        aria-label=${this._t("help")}
        title=${this._t("help")}
        @click=${() => (this._helpOpen = !this._helpOpen)}
      >
        ?
      </button>`;
  }

  private _renderFind(): TemplateResult {
    const matches = this.findMatches();
    const searching = this._find.trim() !== "";
    return html`<div class="find">
      <input
        type="search"
        placeholder=${this._t("find_device")}
        aria-label=${this._t("find_device")}
        .value=${this._find}
        @input=${(e: Event) => this.setFind((e.target as HTMLInputElement).value)}
        @keydown=${(e: KeyboardEvent) => {
          if (e.key === "Enter") {
            e.preventDefault();
            this.nextMatch();
          }
        }}
      />
      ${searching
        ? html`<span class="find-count" role="status">
              ${matches.length === 0
                ? this._t("find_none")
                : this._t("find_count", {
                    index: formatNumber(this.hass, this._findIndex + 1),
                    count: formatNumber(this.hass, matches.length),
                  })}
            </span>
            ${matches.length > 1
              ? html`<button class="find-next" @click=${() => this.nextMatch()}>${this._t("find_next")}</button>`
              : nothing}`
        : nothing}
      ${this._renderPhoneToggles()}
    </div>`;
  }

  private _edgeColor(edge: Edge, blocks: Map<string, Block>): string {
    if (edge.kind === "untracked") {
      return "var(--secondary-text-color)";
    }
    if (edge.kind === "solar") {
      return SOURCE_COLORS.production;
    }
    if (edge.kind === "source") {
      return SOURCE_COLORS[edgeSource(edge, blocks, HOME_ID)?.role ?? ""] ?? "var(--secondary-text-color)";
    }
    return "var(--primary-color)";
  }

  private _renderEdge(edge: Edge, blocks: Map<string, Block>, maxPower: number) {
    return renderEdge(edge, blocks, maxPower, this._orientation, this._edgeColor(edge, blocks));
  }

  /** Subtitle of Home: the home consumption, or the sum of the top-level devices. */
  private _homeText(measured: number | null): TemplateResult | typeof nothing {
    return homeText(this._home(), measured, {
      hass: this.hass,
      t: (key, placeholders) => this._t(key, placeholders),
      format: (value) => this._formatValue(value),
      name: (stat) => this._name(stat),
      hasMeter: this._tab === "electricity" && this.draftSources.some((s) => s.type === "home"),
      tops: this._coverage ? () => this._tops() : null,
    });
  }

  /** Share of Home the top-level devices cover, or null without one. */
  private _coverageRatio(): number | null {
    const home = this._home();
    return home?.value != null && !home.stale ? coverage(home.value, this._tops()) : null;
  }

  /** Whether the energy of the chosen period is still being loaded. */
  private _energyLoading(): boolean {
    return this._period !== "now" && this._energy === null;
  }

  /** Values of the top-level devices of the draft. */
  private _tops(): (number | null)[] {
    const devices = this.draft;
    const values = this._values(devices);
    return buildTree(devices).map((node) => values.get(node.stat) ?? null);
  }

  private _blockStyle(block: Pick<Block, "x" | "y" | "w" | "h">): string {
    return `left:${block.x}px;top:${block.y}px;width:${block.w}px;height:${block.h}px`;
  }

  private _renderBlock(
    block: Block,
    devices: Device[],
    measured: number | null,
    rest: Map<string, number | null>,
    flows: Map<string, number | null>,
  ): TemplateResult {
    const style = this._blockStyle(block);
    switch (block.kind) {
      case "group":
        return this._renderGroupBlock(block, flows.get(block.id) ?? null);
      case "home": {
        const drop = this._dragHandlers(HOME);
        const menu = this._restMenu(HOME_ID);
        return html`<div
          class="block home ${this._dropClass(HOME)} ${menu ? "has-menu" : ""}"
          style=${style}
          role=${menu ? "button" : nothing}
          tabindex=${menu ? "0" : nothing}
          aria-haspopup=${menu ? "dialog" : nothing}
          @dragover=${drop.over}
          @dragleave=${drop.leave}
          @drop=${drop.drop}
          @click=${menu?.click ?? nothing}
          @keydown=${menu?.keydown ?? nothing}
        >
          ${icon("home")}
          <div class="block-text">
            <span class="node-name">${this._t("home")}</span>
            ${this._homeText(measured)}
          </div>
          ${this._issuesFor(HOME_ID).length
            ? html`<span class="badge" title=${this._issuesFor(HOME_ID).map((i) => this._issueText(i)).join("\n")}
                >!</span
              >`
            : nothing}
          ${this._renderHintMark(this._hintsFor(HOME_ID))}
        </div>`;
      }
      case "source":
      case "placeholder": {
        const role = block.role ?? "import";
        // A source type the panel does not know (a newer HA) shows its raw type.
        const label = this._roleLabel(role === "consumption" ? (block.source?.type ?? "gas") : role);
        const assign = assignRole(role);
        const key = assign ? `${SOURCE_TARGET}${assign}:${block.id}` : null;
        const haStats = block.stat
          ? [block.stat]
          : block.kind === "placeholder" && role === "import"
            ? this._powerOnlyGridStats()
            : [];
        const drop = key ? this._dragHandlers(key) : null;
        return html`<button
          class="block source ${block.kind} ${key ? this._dropClass(key) : ""}"
          style="${style};--source-color:${SOURCE_COLORS[role] ?? "var(--divider-color)"}"
          title=${this._t("sources_hint")}
          data-role=${role}
          @dragover=${drop?.over}
          @dragleave=${drop?.leave}
          @drop=${drop?.drop}
          @click=${() => {
            if (block.kind === "placeholder" && assign) {
              this._dialog = { kind: "assign", role: assign };
            } else {
              this._dialog = { kind: "source", role, label, stat: block.stat ?? null };
            }
          }}
        >
          <div class="block-text">
            <span class="node-name">${block.kind === "placeholder" ? `+ ${label}` : label}</span>
            ${block.stat ? this._renderSourceSub(block) : nothing}
          </div>
          ${haStats.some((stat) => this._haIssuesFor(stat).length)
            ? html`<span class="badge" title=${haStats.map((stat) => this._badgeTitle(stat, [])).filter(Boolean).join("\n")}
                >!</span
              >`
            : nothing}
          ${block.kind === "source" && block.stat ? this._renderHintMark(this._hintsFor(block.stat, role)) : nothing}
        </button>`;
      }
      case "solar":
        return this._renderSolarBlock(block);
      case "untracked": {
        const restText = this._untrackedText(block.stat!, rest.get(block.stat!), devices);
        const menu = this._restMenu(block.stat!);
        return html`<div
          class="block untracked ${menu ? "has-menu" : ""}"
          style=${style}
          data-parent=${block.stat!}
          role=${menu ? "button" : nothing}
          tabindex=${menu ? "0" : nothing}
          aria-haspopup=${menu ? "dialog" : nothing}
          @click=${menu?.click ?? nothing}
          @keydown=${menu?.keydown ?? nothing}
        >
          <div class="block-text">
            <span class="node-name">${this._t("untracked")}</span>
            <span class="sub" title=${restText.title ?? nothing}>${restText.text}</span>
          </div>
        </div>`;
      }
      default:
        return this._renderDeviceBlock(block, devices);
    }
  }

  /**
   * The handlers that open the untracked menu of `parent` (a device or
   * HOME_ID) by click, Enter or Space; null where there are no rest devices.
   */
  private _restMenu(parent: string): { click: () => void; keydown: (e: KeyboardEvent) => void } | null {
    if (this._tab !== "electricity") {
      return null;
    }
    const open = () => {
      this._dialog = { kind: "untracked", parent };
    };
    return {
      click: open,
      keydown: (e: KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      },
    };
  }

  /** A placed solar below its device: drag it to move it, click for its actions. */
  private _renderSolarBlock(block: Block): TemplateResult {
    const solar = block.stat!;
    const at = block.placedAt!;
    const value = this._sourceValueText(block);
    return html`<div
      class="block solar placed ${this._dragged?.kind === "solar" && this._dragged.stat === solar ? "dragged" : ""}"
      style="${this._blockStyle(block)};--source-color:${SOURCE_COLORS.production}"
      draggable="true"
      data-solar=${solar}
      data-at=${at}
      title=${this._t("solar_block_placed_title")}
      @dragstart=${(e: DragEvent) => this._startDrag(e, { kind: "solar", stat: solar })}
      @dragend=${this._endDrag}
      @click=${() => (this._dialog = { kind: "solar_place", solar, stat: at })}
    >
      ${icon("sun")}
      <div class="block-text">
        <span class="node-name">${this._solarName(solar)}</span>
        ${value === null ? nothing : html`<span class="sub">${value}</span>`}
      </div>
    </div>`;
  }

  /**
   * The line below a source's role: its value first, as with devices, then its
   * sensor name («800 W · Roof PV»), so the role may take two lines.
   */
  private _renderSourceSub(block: Block): TemplateResult {
    const name = block.source?.name || this._name(block.stat!);
    const value = block.kind === "source" ? this._sourceValueText(block) : null;
    return html`<span class="sub"
      >${value === null ? nothing : html`<span class="value">${value}</span> · `}${name}</span
    >`;
  }

  /**
   * What a source delivered or took in the period, or its power (water: flow)
   * now from Home Assistant's power sensor of the source; gas has its own.
   * A home meter whose data is late shows no part value (Home names it).
   */
  _sourceValueText(block: Block): string | null {
    const role = block.role ?? "import";
    // A source type the panel does not know has no known unit.
    if (!block.stat || role === "consumption") {
      return null;
    }
    if (role === "gas") {
      return this._gasValueText(block.stat);
    }
    if (this._period !== "now" && this._home()?.stale === block.stat) {
      return null;
    }
    const value =
      this._period === "now"
        ? this.hass
          ? sourceNow(this.hass, block.source, role as SourceRole)
          : null
        : (this._energy?.energy[block.stat] ?? null);
    return value === null ? null : this._formatValue(value, block.stat);
  }

  /**
   * What a gas meter used in the period, or its flow now. Gas is measured by
   * volume (in `gas_unit`) or by energy (in kWh); the flow is shown as its
   * sensor reports it.
   */
  private _gasValueText(stat: string): string | null {
    if (this._period === "now") {
      const rate = this.draftSources.find((s) => s.type === "gas" && s.stat_energy_from === stat)?.stat_rate;
      if (this._hasDevices() && typeof rate === "string" && this.hass) {
        // With gas devices: in the same m³/h (ft³/h) as they are.
        const flow = rateValue(this.hass, rate, "gas");
        return flow === null ? null : formatGasFlow(this.hass, flow, this._gasUnit());
      }
      const state = typeof rate === "string" ? this.hass?.states[rate] : undefined;
      const value = state ? Number(state.state) : NaN;
      return state && state.state !== "" && Number.isFinite(value)
        ? `${formatNumber(this.hass, value, 2)} ${state.attributes.unit_of_measurement ?? ""}`.trim()
        : null;
    }
    const value = this._energy?.energy[stat];
    if (value == null) {
      return null;
    }
    const unit = this._info(stat)?.unit;
    return formatGas(this.hass, value, isEnergyUnit(unit), this._gasUnit());
  }

  private _renderDeviceBlock(block: Block, devices: Device[]): TemplateResult {
    const stat = block.stat!;
    const node = block.node!;
    const name = this._name(stat, devices);
    const issues = this._issuesFor(stat);
    const warned = issues.length > 0 || this._haIssuesFor(stat).length > 0;
    const suggestion = this._suggestionFor(stat);
    const hasError = issues.some((i) => i.severity === "error") || node.problem !== null;
    const handlers = this._dragHandlers(stat);
    const device = devices.find((d) => d.stat_consumption === stat);
    const value = device ? (this._values([device]).get(stat) ?? null) : null;
    const info = this._info(stat);
    const missing = this._restMissing(stat, value, devices);
    const sub = [value === null ? null : this._formatValue(value, stat), missing?.text, info?.area_name]
      .filter(Boolean)
      .join(" · ");
    const collapsed = this._collapsed.has(stat);
    // A rest device moves only with its parent.
    const rest = this._isRest(stat);
    return html`<div
      class="block device node ${rest ? "rest" : ""} ${suggestion ? "suggested" : ""} ${this._findClass(stat)} ${this._selected === stat ? "selected" : ""} ${this._multi.has(stat) ? "multi" : ""} ${this._dropTarget ===
      stat
        ? "drop"
        : ""} ${hasError ? "has-error" : warned ? "has-warning" : ""} ${this._dragged?.kind !== "solar" &&
      this._dragged?.stat === stat
        ? "dragged"
        : this._dragged && this._canDrop(stat)
          ? "can-drop"
          : ""}"
      style=${this._blockStyle(block)}
      draggable=${rest ? "false" : "true"}
      data-stat=${stat}
      @dragstart=${(e: DragEvent) => (rest ? e.preventDefault() : this._startDrag(e, { kind: "device", stat }))}
      @dragend=${this._endDrag}
      @dragover=${handlers.over}
      @dragleave=${handlers.leave}
      @drop=${handlers.drop}
      @click=${(e: MouseEvent) => {
        if (this._selecting(e)) {
          this._toggleMulti(stat);
          return;
        }
        this._selected = stat;
        if (this.narrow) {
          this._dialog = { kind: "details" };
        }
      }}
    >
      ${node.children.length
        ? html`<button
            class="icon toggle"
            aria-label=${name}
            aria-expanded=${String(!collapsed)}
            @click=${(e: Event) => {
              e.stopPropagation();
              this._toggle(stat);
            }}
          >
            ${collapsed ? "▸" : "▾"}
          </button>`
        : nothing}
      <div class="block-text">
        <span class="node-name" title=${name}>${name}</span>
        ${sub ? html`<span class="sub" title=${missing?.title ?? nothing}>${sub}</span>` : nothing}
      </div>
      ${warned || node.problem
        ? html`<span class="badge" title=${this._badgeTitle(stat, issues)}>!</span>`
        : nothing}
      ${this._renderHintMark(this._hintsFor(stat))}
      ${rest
        ? html`<span class="type-mark rest-mark" title=${this._restMarkText(stat, devices)}>${restIcon()}</span>`
        : this._typeMarks && this._info(stat)?.stat_type
          ? html`<span class="type-mark" title=${this._typeText(stat) ?? nothing}>${typeIcon(this._info(stat)!.stat_type!)}</span>`
          : nothing}
      ${suggestion
        ? html`<span class="suggestion" title=${this._t("suggestion_text", { parent: this._name(suggestion.parent, devices) })}
            >${icon("lightbulb")}</span
          >`
        : nothing}
      <button
        class="icon"
        aria-label=${this._t("actions", { name })}
        @click=${(e: Event) => {
          e.stopPropagation();
          this._dialog = { kind: "actions", stat };
        }}
      >
        ${icon("dots")}
      </button>
    </div>`;
  }

  /** «Untracked consumption of Kitchen, kept up to date by Energy Flow Mapper». */
  private _restMarkText(stat: string, devices: Device[]): string {
    const device = devices.find((d) => d.stat_consumption === stat);
    return this._t("rest_mark", { parent: this._restParentName(device ? restParent(device) : HOME_ID) });
  }

  /** Where a solar source feeds in (a circuit or the house connection), with Remove placement. */
  private _renderSolarWhere(solar: string): TemplateResult | typeof nothing {
    const place = this._placed[solar];
    const atDevice = this.draftOf("electricity").some((d) => d.stat_consumption === place);
    if (place !== SOLAR_AT_HOME && !atDevice) {
      return nothing;
    }
    return html`<p class="solar-where">
        ${icon("sun")}
        ${place === SOLAR_AT_HOME
          ? this._t("solar_source_at_home")
          : this._t("solar_source_in", { device: this._name(place) })}
      </p>
      <button
        class="solar-unplace"
        @click=${() => {
          this._close();
          void this._placeSolar(solar, null);
        }}
      >
        ${this._t("solar_place_remove")}
      </button>`;
  }

  /** "1 device", "4 devices": all devices in a group, also in the groups inside it. */
  private _devicesText(id: string): string {
    return this._countText(groupDevices(this._groups, id).length);
  }

  private _countText(count: number): string {
    return devicesCountText(count, (key, placeholders) => this._t(key, placeholders), this.hass);
  }

  /**
   * A group: collapsed, a dashed block with its name, devices and value;
   * expanded, the header of its frame «▾ name · value». A tap opens or closes
   * it, ⋮ opens its actions.
   */
  private _renderGroupBlock(block: Block, value: number | null): TemplateResult {
    const group = block.group!;
    const id = block.id;
    const collapsed = this._collapsed.has(id);
    const valueText = value === null ? null : this._formatValue(value, undefined, groupDevices(this._groups, group.id));
    const handlers = this._dragHandlers(id);
    return html`<div
      class="block group ${collapsed ? "collapsed" : "header"} ${this._multi.has(id) ? "multi" : ""} ${this._dropTarget ===
      id
        ? "drop"
        : ""} ${this._dragged?.stat === id ? "dragged" : this._dragged && this._canDrop(id) ? "can-drop" : ""}"
      style=${this._blockStyle(block)}
      draggable="true"
      data-group=${group.id}
      @dragstart=${(e: DragEvent) => this._startDrag(e, { kind: "group", stat: id })}
      @dragend=${this._endDrag}
      @dragover=${handlers.over}
      @dragleave=${handlers.leave}
      @drop=${handlers.drop}
      @click=${(e: MouseEvent) => {
        // A tap opens or closes the group (the whole block is easy to hit on a
        // phone); its actions are behind ⋮, as with devices.
        if (this._selecting(e)) {
          this._toggleMulti(id);
        } else {
          this._toggle(id);
        }
      }}
    >
      <button
        class="icon toggle"
        aria-label=${group.name}
        aria-expanded=${String(!collapsed)}
        @click=${(e: Event) => {
          e.stopPropagation();
          this._toggle(id);
        }}
      >
        ${collapsed ? "▸" : "▾"}
      </button>
      <div class="block-text">
        ${collapsed
          ? html`<span class="node-name" title=${group.name}>${group.name}</span>
              <span class="sub">${[this._devicesText(group.id), valueText].filter(Boolean).join(" · ")}</span>`
          : html`<span class="node-name" title=${group.name}>${[group.name, valueText].filter(Boolean).join(" · ")}</span>
              <span class="sub">${this._devicesText(group.id)}</span>`}
      </div>
      <button
        class="icon"
        aria-label=${this._t("group_actions", { name: group.name })}
        @click=${(e: Event) => {
          e.stopPropagation();
          this._dialog = { kind: "group", id: group.id };
        }}
      >
        ${icon("dots")}
      </button>
    </div>`;
  }

  /** The dashed frame around an expanded group; dropping on it joins the group. */
  private _renderFrame(frame: Frame): TemplateResult {
    const handlers = this._dragHandlers(frame.id);
    return html`<div
      class="frame ${this._dropClass(frame.id)}"
      style=${this._blockStyle(frame)}
      data-group=${frame.group.id}
      @dragover=${handlers.over}
      @dragleave=${handlers.leave}
      @drop=${handlers.drop}
    ></div>`;
  }

  private _toggle(stat: string): void {
    const next = new Set(this._collapsed);
    if (next.has(stat)) {
      next.delete(stat);
    } else {
      next.add(stat);
    }
    this._collapsed = next;
  }

  // --- selecting and grouping -------------------------------------------------

  /** Whether a click selects for grouping: Ctrl/Cmd+click, or any tap in the select mode. */
  private _selecting(event: MouseEvent): boolean {
    return this._selectMode || event.ctrlKey || event.metaKey;
  }

  /** Switch the select mode for touch; leaving it drops the selection. */
  setSelectMode(on: boolean): void {
    this._selectMode = on;
    if (!on) {
      this._multi = new Set();
    }
  }

  /** Add a block (device statistic or group block id) to the selection, or take it out. */
  _toggleMulti(id: string): void {
    // A rest device joins no group: a group that moves would take it along.
    if (this._isRest(id)) {
      return;
    }
    const next = new Set(this._multi);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    this._multi = next;
  }

  /** The real parent of the selection (that of its first block). */
  private _selectionParent(): string | null {
    const [first] = this._multi;
    if (first?.startsWith(GROUP_PREFIX)) {
      return this._groups.find((g) => groupBlockId(g.id) === first)?.parent ?? null;
    }
    return this.draft.find((d) => d.stat_consumption === first)?.included_in_stat ?? null;
  }

  /**
   * Make a group of the selected devices and groups. When all of them sit in
   * the same group, the new group goes inside it; a new group starts expanded.
   */
  _groupSelection(name: string): void {
    const ids = [...this._multi];
    const groups = this._groups;
    if (!canGroup(this.draft, groups, ids)) {
      return;
    }
    const members = ids.filter((id) => !id.startsWith(GROUP_PREFIX));
    const nested = ids.filter((id) => id.startsWith(GROUP_PREFIX)).map((id) => id.slice(GROUP_PREFIX.length));
    const enclosing = new Set([
      ...members.map((stat) => groups.find((g) => g.members.includes(stat))?.id ?? null),
      ...nested.map((id) => groups.find((g) => g.id === id)?.group ?? null),
    ]);
    const change: Change = {
      type: "create_group",
      id: newGroupId(),
      name: name.trim(),
      parent: this._selectionParent(),
      group: enclosing.size === 1 ? [...enclosing][0] : null,
      members,
      groups: nested,
      ...this._kind(),
    };
    this._close();
    this._multi = new Set();
    this._change(change);
  }

  /** The folded free sensors: a strip that opens them again. */
  private _renderFreeStrip(): TemplateResult {
    return html`<button
      class="free-strip"
      aria-expanded="false"
      title=${this._t("free_expand")}
      @click=${() => this.setFreeCollapsed(false)}
    >
      ${icon("chevronRight")}
      <span class="free-strip-label">${this._t("free_sensors")}</span>
      <span class="free-strip-count"
        >${formatNumber(this.hass, this._freeCandidates().filter((c) => this._holderOf()(c) === null).length)}</span
      >
      ${this._freeSolarStats().length
        ? html`<span class="free-strip-solar" title=${this._t("solar_block_strip")}>${icon("sun")}</span>`
        : nothing}
    </button>`;
  }

  private _renderCandidates(foldable = false): TemplateResult {
    const candidates = this._freeCandidates();
    // A sensor a meter of the draft already counts (an input of a sum or
    // template, a helper of the setup) is folded away: adding it counts twice.
    const holder = this._holderOf();
    const free = candidates.filter((c) => holder(c) === null);
    const contained = candidates.filter((c) => holder(c) !== null);
    return html`
      <section class="card">
        <div class="card-header">
          <h2>${this._t("free_sensors")}</h2>
          ${foldable
            ? html`<button
                class="icon fold"
                aria-label=${this._t("free_collapse")}
                title=${this._t("free_collapse")}
                aria-expanded="true"
                @click=${() => this.setFreeCollapsed(true)}
              >
                ${icon("chevronLeft")}
              </button>`
            : nothing}
        </div>
        <p class="hint">${this._t(this._tabKey("free_sensors_hint"))}</p>
        ${this._renderFreeSolars()}
        <input
          type="search"
          placeholder=${this._t("search")}
          aria-label=${this._t("search")}
          .value=${this._search}
          @input=${(e: Event) => (this._search = (e.target as HTMLInputElement).value)}
        />
        ${candidates.length === 0
          ? html`<p class="empty">${this._t(this._tabKey("no_candidates"))}</p>`
          : html`<ul class="candidates">
              ${free.map((c) => this._renderCandidate(c))}
            </ul>`}
        ${contained.length
          ? html`<details class="contained">
              <summary>
                ${this._t("free_contained")} <span class="contained-count">${formatNumber(this.hass, contained.length)}</span>
              </summary>
              <p class="hint">${this._t("free_contained_hint")}</p>
              <ul class="candidates contained-list">
                ${contained.map((c) =>
                  this._renderCandidate(c, this._t("free_contained_in", { meter: this._name(holder(c)!) })),
                )}
              </ul>
            </details>`
          : nothing}
        ${this._renderPowerSensors()}
      </section>
    `;
  }

  /** The solar sources placed nowhere yet: a block each, to drag onto the circuit it feeds into. */
  private _renderFreeSolars(): TemplateResult | typeof nothing {
    if (this._tab === "electricity" && !this._hasSolar()) {
      // The block needs the solar as a source first, as Home Assistant has it.
      return html`<details class="solar-howto">
        <summary>${icon("sun")} ${this._t("solar_howto_title")}</summary>
        <p class="hint">${this._t("solar_howto_text")}</p>
        <button @click=${() => (this._dialog = { kind: "assign", role: "production" })}>
          ${this._t("solar_howto_button")}
        </button>
      </details>`;
    }
    const solars = this._freeSolarStats();
    if (!solars.length) {
      return nothing;
    }
    return html`<ul class="candidates solar-free">
      ${solars.map(
        (solar) => html`<li
          class="candidate solar-block"
          draggable="true"
          data-solar=${solar}
          @dragstart=${(e: DragEvent) => this._startDrag(e, { kind: "solar", stat: solar, free: true })}
          @dragend=${this._endDrag}
        >
          ${icon("sun")}
          <div class="candidate-text">
            <span class="node-name">${this._t("solar_block_free", { solar: this._solarName(solar) })}</span>
            <span class="sub">${this._t("solar_block_free_hint")}</span>
          </div>
          <button class="solar-pick" @click=${() => (this._dialog = { kind: "solar_pick", solar })}>
            ${this._t("solar_block_pick")}
          </button>
        </li>`,
      )}
    </ul>`;
  }

  /**
   * The meter of the draft that already holds a free sensor (an input of a
   * sum or template, a helper of the setup), or null. Only the innermost
   * holder the backend found counts, and only while the draft still uses it.
   */
  private _holderOf(): (c: Candidate) => string | null {
    const used = this._usedInDraft();
    return (c) => (c.contained_in && used.has(c.contained_in) ? c.contained_in : null);
  }

  /** Free sensors no meter of the draft holds (other than `except`) first; the order stays otherwise. */
  private _heldLast(candidates: Candidate[], except: string | null = null): Candidate[] {
    const holder = this._holderOf();
    const held = (c: Candidate) => holder(c) !== null && holder(c) !== except;
    return [...candidates.filter((c) => !held(c)), ...candidates.filter(held)];
  }

  /** «Part of X» for a free sensor a meter of the draft holds (not `except`), else null. */
  private _heldText(c: Candidate, except: string | null = null): string | null {
    const meter = this._holderOf()(c);
    return meter === null || meter === except ? null : this._t("free_contained_in", { meter: this._name(meter) });
  }

  /** A free sensor to drag or add; `sub` replaces its area and device. */
  private _renderCandidate(c: Candidate, sub?: string): TemplateResult {
    return html`<li
      class="candidate"
      draggable="true"
      data-stat=${c.stat}
      @dragstart=${(e: DragEvent) => this._startDrag(e, { kind: "candidate", stat: c.stat })}
      @dragend=${this._endDrag}
    >
      <div class="candidate-text">
        <span class="node-name">${c.name || c.stat}</span>
        <span class="sub"
          >${sub ??
          ([
            c.external ? this._t("external_statistic") : null,
            c.area_name,
            c.device_name,
            c.created_helper ? this._t("created_by") : null,
          ]
            .filter(Boolean)
            .join(" · ") ||
            c.stat)}</span
        >
      </div>
      <button
        @click=${() => (this._hasDevices() ? (this._dialog = { kind: "add", stat: c.stat }) : this._assign("gas", c.stat))}
      >
        ${this._t("add")}
      </button>
    </li>`;
  }

  private _renderPowerSensors(): TemplateResult | typeof nothing {
    const sensors = this._freePowerSensors();
    if (sensors.length === 0) {
      return nothing;
    }
    const kind = this._deviceKind();
    const hint = kind === "water" ? "flow_only_hint" : kind === "gas" ? "flow_only_hint_gas" : "power_only_hint";
    return html`<h3>${this._t(kind === "electricity" ? "power_only" : "flow_only")}</h3>
      <p class="hint">${this._t(hint)}</p>
      <ul class="candidates power-only">
        ${sensors.map(
          (s) => html`<li data-stat=${s.stat}>
            <div class="candidate-text">
              <span class="node-name">${s.name || s.stat}</span>
              <span class="sub">${[s.area_name, s.device_name].filter(Boolean).join(" · ") || s.stat}</span>
            </div>
            <button @click=${() => (this._dialog = { kind: "integral", stat: s.stat })}>
              ${this._t("create_meter")}
            </button>
          </li>`,
        )}
      </ul>`;
  }

  private _renderDetails(): TemplateResult {
    const stat = this._selected;
    const devices = this.draft;
    const device = devices.find((d) => d.stat_consumption === stat);
    if (!stat || !device) {
      return html`<section class="card">
        <div class="card-header"><h2>${this._t("details")}</h2></div>
        <p class="empty">${this._t("select_hint")}</p>
      </section>`;
    }
    const info = this._info(stat);
    const kind = this._deviceKind();
    const flow = kind !== "electricity";
    const rate = this.hass ? rateValue(this.hass, device.stat_rate, kind) : null;
    const rateText =
      rate === null
        ? null
        : kind === "water"
          ? formatFlow(this.hass, rate, this._waterUnit())
          : kind === "gas"
            ? formatGasFlow(this.hass, rate, this._gasUnit())
            : formatPower(this.hass, rate);
    const volumeKey = kind === "water" ? "detail_volume" : kind === "gas" ? "detail_volume_gas" : "detail_energy";
    const roots = buildTree(devices);
    const values = this._values(devices);
    const rest = this._gasMixed(roots).has(stat) ? null : untracked(roots, values).get(stat);
    const energy = this._period === "now" ? undefined : (values.get(stat) ?? null);
    const issues = this._issuesFor(stat);
    const row = (label: StringKey, value: string | null | undefined) =>
      html`<dt>${this._t(label)}</dt>
        <dd>${value || this._t("none")}</dd>`;
    return html`
      <section class="card">
        <div class="card-header"><h2>${this._name(stat, devices)}</h2></div>
        <dl>
          ${row("detail_statistic", stat)}
          ${row(flow ? "detail_flow_sensor" : "detail_power_sensor", device.stat_rate)}
          ${row("detail_device", info?.device_name)} ${row("detail_area", info?.area_name)}
          ${row(flow ? "detail_flow" : "detail_power", rateText)}
          ${energy !== undefined
            ? row(volumeKey, energy === null ? null : this._formatValue(energy, stat))
            : nothing}
          ${row("detail_type", info?.stat_type ? this._typeText(stat) : this._t("type_sensor"))}
          ${info?.created_helper ? row("detail_helper", this._t("created_by")) : nothing}
          ${rest !== undefined
            ? row("detail_untracked", rest === null ? null : this._untrackedText(stat, rest, devices).text)
            : nothing}
        </dl>
        ${issues.length
          ? html`<h3>${this._t("detail_issues")}</h3>
              <ul class="issues">
                ${issues.map(
                  (i) => html`<li class=${i.severity}>
                    ${this._issueText(i)}
                    ${i.code === "children_exceed_parent" &&
                    this._offersSolarSetup(stat) &&
                    // Known by its hint below, with the solar's name.
                    !this._hintsFor(stat).some((hint) => hint.code === "solar_above")
                      ? html`<p class="hint children-solar">${this._t("hint_children_solar")}</p>
                          <button class="link" @click=${() => this._openSolarSetup(stat)}>
                            ${this._t("solar_setup")}
                          </button>`
                      : nothing}
                  </li>`,
                )}
              </ul>`
          : nothing}
        ${this._renderHaIssues(stat)} ${this._renderHints(stat)} ${this._renderSuggestion(stat, devices)}
      </section>
    `;
  }

  /** «N selected · Group · Clear selection» while blocks are selected for grouping. */
  private _renderSelection(): TemplateResult | typeof nothing {
    const selected = this._multi.size;
    if (selected === 0 && !this._selectMode) {
      return nothing;
    }
    // In select mode the bar shows even before the first tap, with a way out:
    // on a phone the "Select" toggle may be folded away with the tools.
    const done = this._selectMode
      ? html`<button class="select-done" @click=${() => this.setSelectMode(false)}>${this._t("select_done")}</button>`
      : nothing;
    if (selected === 0) {
      return html`<div class="selection">
        <span>${this._t("selected_count", { count: formatNumber(this.hass, 0) })}</span>
        ${done}
      </div>`;
    }
    const groupable = canGroup(this.draft, this._groups, [...this._multi]);
    return html`<div class="selection">
      <span>${this._t("selected_count", { count: formatNumber(this.hass, selected) })}</span>
      <button
        class="group-selection"
        ?disabled=${!groupable}
        title=${groupable ? "" : this._t("group_parents_hint")}
        @click=${() => {
          this._renameValue = "";
          this._dialog = { kind: "group_name" };
        }}
      >
        ${this._t("group_selection")}
      </button>
      <button class="clear-selection" @click=${() => (this._multi = new Set())}>${this._t("clear_selection")}</button>
      ${done}
      ${groupable ? nothing : html`<span class="group-hint">${this._t("group_parents_hint")}</span>`}
    </div>`;
  }

  private _renderFooter(): TemplateResult | typeof nothing {
    if (this._changes.length === 0 && this._multi.size === 0 && !this._selectMode) {
      return nothing;
    }
    return html`<div class="footer">${this._renderSelection()} ${this._changes.length ? this._renderDraftBar() : nothing}</div>`;
  }

  /** The draft's changes, what blocks saving, and undo, discard and save. */
  private _renderDraftBar(): TemplateResult {
    const count = this._changeCount();
    // Errors the settings had before do not block saving; only new ones count.
    const errors = this._validation?.issues.filter((i) => i.severity === "error" && !i.existing).length ?? 0;
    return html`
      <span class="count"
        >${count === 1
          ? this._t("change_one")
          : this._t("change_other", { count: formatNumber(this.hass, count) })}</span
      >
      ${errors
        ? html`<span class="blocked" title=${this._t("blocked_hint")}
            >${icon("alert")}
            ${errors === 1
              ? this._t("blocked_one")
              : this._t("blocked_other", { count: formatNumber(this.hass, errors) })}</span
          >`
        : nothing}
      <button
        class="undo-change"
        title=${this._t("undo_change_hint")}
        aria-label=${this._t("undo_change")}
        @click=${() => this._undoChange()}
      >
        ${icon("undo")} <span class="label">${this._t("undo_change")}</span>
      </button>
      <button class="discard" @click=${() => this._askDiscard()}>${this._t("discard")}</button>
      <button class="primary" @click=${() => this._openConfirm()}>${this._t("save")}</button>
    `;
  }

  /** The info mark of a block with hints: an outline «i», unlike the «!» of checks and warnings. */
  private _renderHintMark(hints: Hint[]): TemplateResult | typeof nothing {
    return hints.length
      ? html`<span class="hint-mark" title=${hints.map((h) => this._hintText(h)).join("\n")}>i</span>`
      : nothing;
  }

  /** The button of a hint, or nothing when it has none here. */
  private _hintAction(hint: Hint): TemplateResult | typeof nothing {
    switch (hint.code) {
      case "returned_energy":
        return this._offersSolarSetup(hint.stat)
          ? html`<button class="primary" @click=${() => this._openSolarSetup(hint.stat)}>${this._t("solar_setup")}</button>`
          : nothing;
      case "solar_above":
        return this._offersSolarSetup(hint.stat)
          ? html`<button
              class="primary"
              @click=${() => this._openSolarSetup(hint.stat, String(hint.data?.solar))}
            >
              ${this._t("hint_solar_above_setup")}
            </button>`
          : nothing;
      case "solar_elsewhere":
        return html`<button class="primary" @click=${() => (this._dialog = { kind: "replace", stat: hint.stat })}>
          ${this._t("replace_with")}
        </button>`;
      case "rest_removed_outside":
        return html`<button
          class="primary"
          ?disabled=${this._busy}
          @click=${() => void this._deleteRestHelpers(String(hint.data.rest))}
        >
          ${this._t("rest_delete_helpers")}
        </button>`;
      case "rest_power_unused":
        return html`<button
          class="primary"
          ?disabled=${this._busy}
          @click=${() => void this._deleteRestHelpers(hint.stat, true)}
        >
          ${this._t("rest_delete_power_helper")}
        </button>`;
      case "rest_sync_failed":
        return html`<button class="primary" ?disabled=${this._busy} @click=${() => void this._retryRestSync()}>
          ${this._t("rest_retry")}
        </button>`;
      case "daily_in_sum":
        return html`<button class="primary" @click=${() => this._openEntitySettings(hint.stat)}>
          ${this._t("hint_open_helper")}
        </button>`;
      case "power_available": {
        const role = hintRole(hint);
        const target: PowerTarget =
          role === null ? { kind: "device", stat: hint.stat } : { kind: "source", stat: hint.stat, role: role as SourceRole };
        return html`<button class="primary" @click=${() => this._openPowerDialog(target, this._hintPreselect(hint))}>
          ${this._t(hint.kind === "electricity" ? "hint_set_power" : "hint_set_flow")}
        </button>`;
      }
      case "gross_off":
        // A wrong sign of a meter made of energy counters: its power can be set to none.
        // From power counts its gross power, and a meter below 0 is built wrong: no button.
        return signFixedByPower(hint)
          ? html`<button class="primary" @click=${() => this._openPowerDialog({ kind: "device", stat: hint.stat })}>
              ${this._t("power_sensor")}
            </button>`
          : nothing;
      case "gross_unknown": {
        const input = hint.data?.input;
        return typeof input === "string"
          ? html`<button class="primary" @click=${() => this._openMoreInfo(input)}>${this._t("hint_show_sensor")}</button>`
          : nothing;
      }
      case "solar_term_short":
      case "solar_term_high": {
        const power = this._hintPower(hint);
        return power !== null
          ? html`<button class="primary" @click=${() => this._openMoreInfo(power)}>${this._t("hint_show_sensor")}</button>`
          : nothing;
      }
      default:
        return nothing;
    }
  }

  /**
   * The sensor a power hint picks in the dialog. Grid and battery pick none: the
   * device's first power sensor is often "power consumed", which never goes
   * negative, so the admin chooses the sensor and its variant.
   */
  _hintPreselect(hint: Hint): string | undefined {
    const role = hintRole(hint);
    if (role !== null && POWER_CONFIG_ROLES.has(role)) {
      return undefined;
    }
    return typeof hint.data?.entity_id === "string" ? hint.data.entity_id : undefined;
  }

  /** The hints of a block (a source: of its role), each with its button and Dismiss. */
  private _renderHints(stat: string, role?: string): TemplateResult | typeof nothing {
    const hints = this._hintsFor(stat, role);
    if (!hints.length) {
      return nothing;
    }
    return html`<h3>${this._t("hints")}</h3>
      ${hints.map(
        (hint) => html`<div class="hint-line" data-code=${hint.code}>
          <p>
            <span class="hint-mark">i</span> ${this._hintText(hint)}
            ${this._hintReadme(hint)
              ? html`<a class="readme" href=${this._hintReadme(hint)!} target="_blank" rel="noreferrer"
                  >${this._t("hint_readme")}</a
                >`
              : nothing}
          </p>
          <div class="dialog-actions">
            ${this._hintAction(hint)}
            ${canDismiss(hint)
              ? html`<button
                  title=${this._t(isSafetyNet(hint) ? "hint_dismiss_event_title" : "hint_dismiss_title")}
                  @click=${() => void this._dismissHint(hint)}
                >
                  ${this._t("hint_dismiss")}
                </button>`
              : nothing}
          </div>
        </div>`,
      )}`;
  }

  /** The suggestion for a device, with Apply and Ignore. */
  private _renderSuggestion(stat: string, devices: Device[]): TemplateResult | typeof nothing {
    const suggestion = this._suggestionFor(stat);
    if (!suggestion) {
      return nothing;
    }
    return html`<div class="suggestion-line">
      <p>${icon("lightbulb")} ${this._t("suggestion_text", { parent: this._name(suggestion.parent, devices) })}</p>
      <div class="dialog-actions">
        <button class="primary" @click=${() => this._applySuggestion(suggestion)}>${this._t("suggestion_apply")}</button>
        <button @click=${() => void this._ignoreSuggestion(suggestion)}>${this._t("suggestion_ignore")}</button>
      </div>
    </div>`;
  }

  /** Home Assistant's messages for a block, as their own group. */
  private _renderHaIssues(stat: string): TemplateResult | typeof nothing {
    const issues = this._haIssuesFor(stat);
    return issues.length
      ? html`<h3>${this._t("ha_reports")}</h3>
          <ul class="issues ha-issues">
            ${issues.map((i) => html`<li class="warning">${haIssueText(this.hass, i, stat)}</li>`)}
          </ul>`
      : nothing;
  }

  _issueText(issue: Issue): string {
    // A device counted twice names the meter that holds it.
    if (issue.code === "counted_twice" && typeof issue.details.meter === "string") {
      return this._t("issue_counted_twice_in", { meter: this._name(issue.details.meter) });
    }
    const key = `issue_${issue.code}`;
    return hasKey(key)
      ? this._t(key, { unit: String(issue.details.unit ?? "") })
      : issue.code;
  }

  /** One line of a diff; water and gas devices are marked as such. */
  _diffText(entry: DiffEntry): string {
    const text = this._diffLine(entry);
    return entry.kind === "water"
      ? this._t("diff_water", { text })
      : entry.kind === "gas"
        ? this._t("diff_gas", { text })
        : text;
  }

  /** «Group “Kitchen” created (4 devices)» and the other group entries. */
  private _groupDiffLine(entry: DiffEntry): string {
    const name = entry.name ?? "";
    const devices = this._countText(entry.count ?? 0);
    switch (entry.type) {
      case "group_created":
        return this._t("diff_group_created", { name, devices });
      case "group_renamed":
        return this._t("diff_group_renamed", { from: entry.from ?? "", to: entry.to ?? "" });
      case "group_dissolved":
        return this._t("diff_group_dissolved", { name });
      default:
        return this._t("diff_group_changed", { name, devices });
    }
  }

  private _diffLine(entry: DiffEntry): string {
    if (entry.type.startsWith("group_")) {
      return this._groupDiffLine(entry);
    }
    const kind = entry.kind ?? "electricity";
    const devices = this.draftOf(kind);
    const prefs = this._snapshot?.prefs;
    const saved =
      (kind === "water"
        ? prefs?.device_consumption_water
        : kind === "gas"
          ? prefs?.device_consumption_gas
          : prefs?.device_consumption) ?? [];
    const name = this._name(entry.stat, entry.kind ? devices : undefined);
    const to = entry.to ? this._name(entry.to, devices) : "";
    switch (entry.type) {
      case "added":
        return entry.parent
          ? this._t("diff_added_under", { name, to: this._name(entry.parent, devices) })
          : this._t("diff_added", { name });
      case "removed":
        return this._t("diff_removed", { name: this._name(entry.stat, saved) });
      case "moved":
        return entry.to ? this._t("diff_moved", { name, to }) : this._t("diff_moved_top", { name });
      case "renamed": {
        // The draft already carries the new name, so name the device as saved.
        const before = entry.from || this._name(entry.stat, saved);
        return entry.to
          ? this._t("diff_renamed", { name: before, to: entry.to })
          : this._t("diff_renamed_reset", { name: before });
      }
      case "source_added":
      case "source_removed":
        return this._t(entry.type === "source_added" ? "diff_source_added" : "diff_source_removed", {
          name,
          role: this._roleLabel(entry.role),
        });
      case "source_rate":
        return this._t(
          entry.role === "water" || entry.role === "gas" ? "diff_source_rate_flow" : "diff_source_rate",
          { name, role: this._roleLabel(entry.role) },
        );
      default:
        // «Flow sensor of … changed» for water and gas.
        return this._t(kind === "electricity" ? "diff_rate" : "diff_rate_water", { name });
    }
  }

  _roleLabel(role: string | undefined): string {
    const key = `role_${role ?? ""}`;
    return hasKey(key) ? this._t(key) : (role ?? "");
  }

  /** A list of free sensors to pick from, for source dialogs. */
  private _sensorList(exclude: string[], pick: (stat: string) => void): TemplateResult {
    // Dialogs list all free sensors; the search box only filters its own column.
    const sensors = this._heldLast(this._freeCandidates("").filter((c) => !exclude.includes(c.stat)));
    if (sensors.length === 0) {
      return html`<p class="empty">${this._t("no_candidates")}</p>`;
    }
    return html`<ul class="targets">
      ${sensors.map((c) => {
        // A sensor a meter already holds stays selectable, last and named.
        const held = this._heldText(c);
        return html`<li>
          <button class="target" data-target=${c.stat} @click=${() => pick(c.stat)}>
            ${held
              ? html`<span class="candidate-text">
                  <span class="node-name">${c.name || c.stat}</span>
                  <span class="sub">${held}</span>
                </span>`
              : c.name || c.stat}
          </button>
        </li>`;
      })}
    </ul>`;
  }

  /** The list of changes, problems and what Home Assistant rejects. */
  private _renderCheck(result: ValidateResult): TemplateResult {
    const errors = result.issues.filter((i) => i.severity === "error" && !i.existing);
    const kept = result.issues.filter((i) => i.severity === "error" && i.existing);
    const warnings = result.issues.filter((i) => i.severity === "warning");
    const issueList = (issues: Issue[]) =>
      html`<ul class="issues">
        ${issues.map(
          (i) =>
            html`<li class=${i.severity}>
              ${this._name(i.stat)}: ${this._issueText(i)}
              <button class="link" @click=${() => this._showIssue(i)}>${this._t("show_block")}</button>
            </li>`,
        )}
      </ul>`;
    return html`<ul class="diff">
        ${result.diff.map((entry) => html`<li>${this._diffText(entry)}</li>`)}
      </ul>
      ${errors.length ? html`<p>${this._t("confirm_errors")}</p>${issueList(errors)}` : nothing}
      ${kept.length
        ? html`<p class="kept-note">
              ${icon("alert")} ${this._t(result.rejected ? "confirm_kept_rejected" : "confirm_kept")}
            </p>
            ${issueList(kept)}`
        : nothing}
      ${warnings.length ? html`<p>${this._t("confirm_warnings")}</p>${issueList(warnings)}` : nothing}
      ${result.rejected
        ? html`<p>${this._t("confirm_rejected")}</p>
            <p class="rejected">${result.rejected}</p>`
        : nothing}`;
  }

  /**
   * A text key with the tab's variant: `<key>_water`, `<key>_gas`, or `<key>`
   * for electricity; a gas tab without devices has its own free sensors hint.
   */
  private _tabKey(key: "free_sensors_hint" | "no_candidates"): StringKey {
    if (key === "free_sensors_hint" && !this._hasDevices()) {
      return "free_sensors_hint_gas_sources";
    }
    return this._tab === "electricity" ? key : `${key}_${this._tab}`;
  }

  /** The diagram's header: «Energy flow», «Water flow», «Gas flow» (gas without devices: «Gas meters»). */
  private _diagramTitle(): StringKey {
    if (this._tab === "electricity") {
      return "diagram";
    }
    return this._tab === "gas" && this._hasDevices() ? "diagram_gas_flow" : `diagram_${this._tab}`;
  }

  /** Close the dialog and show the block of a problem in its tab. */
  private _showIssue(issue: Issue): void {
    this._close();
    this.setTab(issue.kind ?? "electricity");
    this._reveal(issue.stat);
  }

  _summaryText(summary: Record<string, number>): string {
    return Object.entries(summary)
      .map(([type, count]) => {
        const key = `summary_${type}`;
        return hasKey(key) ? this._t(key, { count: String(count) }) : `${type}: ${count}`;
      })
      .join(", ");
  }

  private _renderDialog(): TemplateResult {
    return html`<dialog
      @close=${(event: Event) => {
        // The close event arrives later; a dialog opened meanwhile stays open.
        if (!(event.target as HTMLDialogElement).open) {
          this._dialog = null;
        }
      }}
      @cancel=${(event: Event) => {
        // A power dialog the setup opened goes back to the setup.
        if (this._dialog?.kind === "power" && this._dialog.back) {
          event.preventDefault();
          this._dialog = this._dialog.back;
          return;
        }
        this._dialog = null;
      }}
    >
      ${this._dialog ? this._renderDialogContent(this._dialog) : nothing}
      ${this._dialog && this._toast ? this._renderToast() : nothing}
    </dialog>`;
  }

  /** The button that closes a dialog without doing anything. */
  private _closeButton(label: "cancel" | "close" = "cancel", cls = ""): TemplateResult {
    return html`<button class=${cls || nothing} @click=${() => this._close()}>${this._t(label)}</button>`;
  }

  /** The name field of the rename and group dialogs, bound to `_renameValue`. */
  private _nameField(placeholder = ""): TemplateResult {
    return html`<label
      >${this._t("name_label")}
      <input
        type="text"
        .value=${this._renameValue}
        placeholder=${placeholder || nothing}
        @input=${(e: Event) => (this._renameValue = (e.target as HTMLInputElement).value)}
      />
    </label>`;
  }

  private _nameTakenWarning(name: string): TemplateResult {
    return html`<p class="warning">${this._t("error_group_name_taken", { stat: name })}</p>`;
  }

  private _close(): void {
    // A sum opened again checks its members again.
    this._resetSumCheck();
    this._dialog = null;
  }

  private _targetList(
    targets: (string | null)[],
    pick: (target: string | null) => void,
  ): TemplateResult {
    if (targets.length === 0) {
      return html`<p class="empty">${this._t("no_targets")}</p>`;
    }
    return html`<ul class="targets">
      ${targets.map(
        (target) => html`<li>
          <button class="target" data-target=${target ?? HOME} @click=${() => pick(target)}>
            ${target === null ? this._t("top_level") : this._name(target)}
          </button>
        </li>`,
      )}
    </ul>`;
  }

  /**
   * The sum meter dialog: name, the sensors in the sum (each with the reason
   * it cannot be summed, if so), adding and removing sensors, and Create.
   * A sum with a solar is never built: the dialog leads to the solar setup.
   * Every member is checked for periodic meters, which block the sum; a
   * disabled Create says why.
   */
  private _renderSum(dialog: SumDialog): TemplateResult {
    const sum = this._sumContext();
    const { fixed, all } = sumMembers(sum, dialog);
    const reasons = new Map(all.map((stat) => [stat, sumReason(sum, stat)]));
    const blocked = [...reasons.values()].some((reason) => reason !== null);
    const grossOk = dialog.grossOk ?? [];
    const saveFirst = sumSaveFirst(sum, all);
    const holders = sumHolders(sum, all, saveFirst);
    const solar = sumSolar(sum, all, grossOk);
    const mixed = !blocked && solar === null && sumStateClasses(sum, all).size > 1;
    const name = this._renameValue.trim();
    const { rates, missing, blockedBySource } = sumRates(sum, all);
    const replaceable = solar === null ? sumReplaceable(sum, all) : null;
    const check = this._sumCheck;
    const checked = solar === null;
    const checking = checked && all.some((stat) => !(stat in check.evidence) && !check.failed.includes(stat));
    const failed = checked && all.some((stat) => check.failed.includes(stat));
    const periodic = checked ? sumPeriodic(sum, check, all) : [];
    const unchecked = checked ? sumUnchecked(sum, check, all) : [];
    const kind = this._deviceKind();
    const flow = kind !== "electricity";
    const update = (added: string[], picking: boolean) => this._setSum({ ...dialog, added, picking });
    const options = dialog.picking ? sumOptions(sum, dialog) : [];
    // Every reason the dialog does not show elsewhere.
    const why = this._busy
      ? null
      : !name
        ? this._t("sum_need_name")
        : all.length === 0
          ? this._t("sum_need_member")
          : checking && !blocked && !mixed
            ? this._t("sum_checking")
            : null;
    const disabled =
      !name ||
      all.length === 0 ||
      blocked ||
      mixed ||
      solar !== null ||
      saveFirst.length > 0 ||
      checking ||
      periodic.length > 0 ||
      this._busy;
    return html`<h2>${this._t("sum_create")}</h2>
      <label
        >${this._t("name_label")}
        <input
          type="text"
          .value=${this._renameValue}
          @input=${(e: Event) => {
            this._renameValue = (e.target as HTMLInputElement).value;
            if (this._dialog?.kind === "sum" && !this._dialog.named) {
              this._dialog = { ...this._dialog, named: true };
            }
          }}
        />
      </label>
      ${this._entityNamed(name)
        ? html`<p class="hint warning sum-name-exists">${this._t("sum_name_exists", { name })}</p>`
        : nothing}
      <h3>${this._t("sum_members")}</h3>
      ${dialog.group !== null ? html`<p class="hint">${this._t("sum_fixed_hint")}</p>` : nothing}
      <ul class="sum-members">
        ${all.map((stat) => {
          const reason = reasons.get(stat) ?? null;
          const label = this._name(stat);
          return html`<li class="sum-member" data-stat=${stat}>
            <div class="candidate-text">
              <span class="node-name">${label}</span>
              ${reason ? html`<span class="sub warning">${reason}</span>` : nothing}
              ${unchecked.includes(stat)
                ? html`<span class="sub warning sum-member-unchecked">${this._t("sum_member_unchecked")}</span>`
                : nothing}
              ${holders.includes(stat)
                ? html`<label class="check sum-gross-ok">
                    <input
                      type="checkbox"
                      .checked=${grossOk.includes(stat)}
                      @change=${(e: Event) =>
                        this._setSum({
                          ...dialog,
                          grossOk: (e.target as HTMLInputElement).checked
                            ? [...grossOk, stat]
                            : grossOk.filter((s) => s !== stat),
                        })}
                    />
                    ${this._t("sum_gross_ok", { name: label })}
                  </label>`
                : nothing}
            </div>
            ${fixed.includes(stat)
              ? nothing
              : html`<button
                  class="icon remove"
                  aria-label=${this._t("sum_remove", { name: label })}
                  title=${this._t("sum_remove", { name: label })}
                  @click=${() => update(dialog.added.filter((s) => s !== stat), dialog.picking)}
                >
                  ✕
                </button>`}
          </li>`;
        })}
      </ul>
      ${blocked ? html`<p class="warning">${this._t("sum_blocked")}</p>` : nothing}
      ${saveFirst.length
        ? html`<p class="warning sum-solar-save-first">
            ${this._t("sum_solar_save_first", { names: saveFirst.map((stat) => this._name(stat)).join(", ") })}
          </p>`
        : nothing}
      ${solar !== null ? this._renderSumSolar(solar, fixed) : nothing}
      ${mixed ? this._renderSumMixed(all) : nothing}
      ${periodic.length
        ? html`<div class="warning sum-periodic">
            <p>${this._t("sum_periodic")}</p>
            <ul>
              ${periodic.map(
                ({ stat, evidence }) =>
                  html`<li>${this._t("sum_periodic_member", { name: this._name(stat), evidence })}</li>`,
              )}
            </ul>
            <p>${this._t("sum_periodic_way")}</p>
            ${this._tab === "electricity" && this._hasSolar() ? html`<p>${this._t("sum_periodic_solar")}</p>` : nothing}
          </div>`
        : nothing}
      ${failed
        ? html`<p class="hint warning sum-unchecked">${this._t("sum_check_unknown")}</p>
            <button
              class="sum-recheck"
              ?disabled=${this._busy}
              @click=${() => (this._sumCheck = { ...this._sumCheck, failed: [] })}
            >
              ${this._t("sum_check_retry")}
            </button>`
        : nothing}
      ${dialog.picking
        ? options.length
          ? html`<ul class="targets">
              ${options.map(
                (stat) => html`<li>
                  <button class="target" data-target=${stat} @click=${() => update([...dialog.added, stat], false)}>
                    ${this._name(stat)}
                  </button>
                </li>`,
              )}
            </ul>`
          : html`<p class="empty">${this._t("sum_no_sensors")}</p>`
        : html`<button class="sum-add" @click=${() => update(dialog.added, true)}>${this._t("sum_add")}</button>`}
      ${replaceable !== null
        ? html`<label class="check sum-replace">
              <input
                type="checkbox"
                .checked=${dialog.replace !== false}
                @change=${(e: Event) => this._setSum({ ...dialog, replace: (e.target as HTMLInputElement).checked })}
              />
              ${this._t("sum_replace", { name: this._name(replaceable) })}
            </label>
            <p class="hint">${this._t("sum_replace_reason")}</p>`
        : nothing}
      ${solar === null
        ? html`<p class="hint">
              ${replaceable !== null && dialog.replace !== false
                ? this._t("sum_text_replace", { helper: name, name: this._name(replaceable) })
                : this._t("sum_text", { helper: name })}
            </p>
            ${rates.length
              ? html`<p class="hint">
                  ${this._t(flow ? "sum_rate_hint_water" : "sum_rate_hint", { helper: this._sumRateName(name) })}
                </p>`
              : blockedBySource
                ? html`<p class="hint sum-rate-none">
                    ${this._t(
                      kind === "water"
                        ? "sum_rate_source_water"
                        : kind === "gas"
                          ? "sum_rate_source_gas"
                          : "sum_rate_source_sign",
                    )}
                  </p>`
                : missing.length
                  ? html`<p class="hint sum-rate-none">
                      ${this._t(flow ? "sum_rate_missing_water" : "sum_rate_missing", {
                        names: missing.map((stat) => this._name(stat)).join(", "),
                      })}
                    </p>`
                  : nothing}`
        : nothing}
      ${dialog.error ? html`<p class="warning sum-error">${dialog.error}</p>` : nothing}
      ${why ? html`<p class="hint sum-why">${why}</p>` : nothing}
      <div class="dialog-actions">
        ${this._closeButton()}
        <button class="primary" ?disabled=${disabled} @click=${() => this._createSum(dialog)}>
          ${this._busy ? this._t("creating") : this._t("sum_create_button")}
        </button>
      </div>`;
  }

  /**
   * The menu of a rest device: show its sensor, add power once the parent and
   * its other children all have a power sensor, remove it. It has no Move:
   * it moves with its parent.
   */
  private _renderRestActions(stat: string, devices: Device[]): TemplateResult {
    const name = this._name(stat, devices);
    const device = devices.find((d) => d.stat_consumption === stat);
    const power =
      device !== undefined &&
      !device.stat_rate &&
      restCheck(this._restPrefs(), restParent(device), [...this._rests()], (s) => this._info(s)).power !== null;
    return html`<h2>${name}</h2>
      <p class="hint">${this._restMarkText(stat, devices)}</p>
      <div class="dialog-actions column-actions">
        <button @click=${() => this._openMoreInfo(stat)}>${this._t("hint_show_sensor")}</button>
        ${power
          ? html`<button class="rest-add-power" ?disabled=${this._busy} @click=${() => this._addRestPower(stat)}>
              ${this._t("rest_add_power")}
            </button>`
          : nothing}
        <button
          class="danger"
          @click=${() => {
            this._close();
            if (this._selected === stat) {
              this._selected = null;
            }
            this._change({ type: "remove", stat, ...kindField("electricity") });
          }}
        >
          ${this._t("remove")}
        </button>
        ${this._closeButton()}
      </div>`;
  }

  /**
   * The rest dialog: name, what the device subtracts, whether it gets power,
   * and Create. The devices it subtracts are checked for daily resets (as the
   * members of a sum); a disabled Create says why.
   */
  private _renderRest(dialog: RestDialog): TemplateResult {
    const prefs = this._restPrefs();
    const rests = [...this._rests()];
    const info = (stat: string) => this._info(stat);
    const children = restChildren(prefs, dialog.parent, rests);
    const all = restInputStats(prefs, dialog.parent, rests);
    const check = this._sumCheck;
    const periodic = sumPeriodic(this._sumContext(), check, all);
    const daily = periodic.map(({ stat }) => stat);
    const reason = restBlocked(prefs, dialog.parent, rests, info, daily);
    const inputs = restCheck(prefs, dialog.parent, rests, info, daily);
    const checking = all.some((stat) => !(stat in check.evidence) && !check.failed.includes(stat));
    const failed = all.some((stat) => check.failed.includes(stat));
    // An unavailable child does not stop the create: it counts again once it is back.
    const missing = children.filter((stat) => {
      const state = this.hass?.states[stat]?.state;
      return state !== undefined && (state.trim() === "" || !Number.isFinite(Number(state)));
    });
    const name = this._renameValue.trim();
    const home = dialog.parent === HOME_ID;
    const parentName = this._restParentName(dialog.parent);
    const why = this._busy
      ? null
      : !name
        ? this._t("sum_need_name")
        : checking && reason === null
          ? this._t("sum_checking")
          : null;
    const disabled = !name || reason !== null || checking || this._busy;
    return html`<h2>${this._t("rest_title")}</h2>
      ${this._nameField()}
      ${children.length
        ? html`<p class="hint rest-text">
            ${this._t(home ? "rest_text_home" : "rest_text", {
              name,
              parent: parentName,
              children: children.map((stat) => this._name(stat)).join(", "),
            })}
          </p>`
        : nothing}
      ${reason === null
        ? html`<p class="hint rest-power">
              ${inputs.power !== null
                ? this._t("rest_power_yes", { helper: this._restPowerName(name) })
                : this._t(home ? "rest_power_no_home" : "rest_power_no", { parent: parentName })}
            </p>
            <p class="hint">${this._t("rest_follows")}</p>`
        : html`<div class="warning rest-reason">
            <p>${this._t(REST_REASON_KEYS[reason], { meters: this._meterNames(inputs.daily ?? []) })}</p>
            ${periodic.length
              ? html`<ul>
                  ${periodic.map(
                    ({ stat, evidence }) =>
                      html`<li>${this._t("sum_periodic_member", { name: this._name(stat), evidence })}</li>`,
                  )}
                </ul>`
              : nothing}
          </div>`}
      ${failed && reason === null
        ? html`<p class="hint warning rest-unchecked">${this._t("rest_check_unknown")}</p>`
        : nothing}
      ${missing.length && reason === null
        ? html`<p class="hint rest-missing">
            ${this._t("rest_missing_now", { names: missing.map((stat) => this._name(stat)).join(", ") })}
          </p>`
        : nothing}
      ${dialog.error ? html`<p class="warning rest-error">${dialog.error}</p>` : nothing}
      ${why ? html`<p class="hint rest-why">${why}</p>` : nothing}
      <div class="dialog-actions">
        ${this._closeButton()}
        <button class="primary" ?disabled=${disabled} @click=${() => this._createRest(dialog)}>
          ${this._busy ? this._t("creating") : this._t("sum_create_button")}
        </button>
      </div>`;
  }

  /**
   * Why a sum with a solar is not built, and the way on: which members are a
   * solar or part of one, which hold one (they can be marked as gross meters),
   * and a setup button for each device of the sum that is no solar holder;
   * with several, the gross meter stays a device of its own. A group's
   * devices (`fixed`) cannot be removed from its sum: the way on is to move
   * them out of the group first.
   */
  private _renderSumSolar(
    solar: NonNullable<ReturnType<typeof sumSolar>>,
    fixed: string[] = [],
  ): TemplateResult {
    const { solars, holders, devices } = solar;
    const names = (stats: string[]) => stats.map((stat) => this._name(stat)).join(", ");
    const inGroup = (stats: string[]) => stats.some((stat) => fixed.includes(stat));
    const group = inGroup(solars);
    return html`${solars.length
        ? html`<p class="warning sum-solar-is">${this._t("sum_solar_is", { names: names(solars) })}</p>`
        : nothing}
      <p class="warning sum-solar">${this._t("sum_solar_use_setup")}</p>
      ${holders.length
        ? html`<p class="hint sum-solar-holders">
            ${this._t(inGroup(holders) ? "sum_solar_holders_group" : "sum_solar_holders", { names: names(holders) })}
          </p>`
        : nothing}
      ${solars.length === 0
        ? nothing
        : devices.length === 0
          ? html`<p class="hint sum-solar-no-device">
              ${this._t(group ? "sum_solar_no_device_group" : "sum_solar_no_device")}
            </p>`
          : html`${devices.length > 1
                ? html`<p class="hint sum-solar-one-device">
                    ${this._t(group ? "sum_solar_one_device_group" : "sum_solar_one_device")}
                  </p>`
                : group
                  ? html`<p class="hint sum-solar-group-move">${this._t("sum_solar_group_move")}</p>`
                  : nothing}
              ${devices.map(
                (device) =>
                  html`<button class="sum-solar-setup" @click=${() => this._openSolarSetup(device, solar.solar)}>
                    ${this._t("sum_solar_open_setup", { name: this._name(device, this.draft) })}
                  </button>`,
              )}`}`;
  }

  /**
   * Why members with different state classes cannot be summed: each one's
   * class, and with a meter that counts total (a gross or net meter) what to
   * do instead.
   */
  private _renderSumMixed(all: string[]): TemplateResult {
    const classOf = (stat: string) => String(this.hass?.states[stat]?.attributes.state_class);
    const list = all.map((stat) => `${this._name(stat)}: ${classOf(stat)}`).join(", ");
    return html`<p class="warning sum-mixed">
        ${this._t("error_sum_state_classes_differ")} ${this._t("sum_state_class_list", { list })}
      </p>
      ${all.some((stat) => classOf(stat) === "total")
        ? html`<p class="hint sum-mixed-total">${this._t("sum_mixed_total")}</p>`
        : nothing}`;
  }

  /**
   * "Solar feeds in here…" in its own element; a new one for each opened
   * dialog, so a late answer for an earlier one cannot reach it.
   */
  private _renderSolar(dialog: SolarDialog): TemplateResult {
    const context: SolarSetupContext = {
      stat: dialog.stat,
      solar: dialog.solar ?? null,
      ...(dialog.resume ? { resume: dialog.resume } : {}),
      deviceName: this._name(dialog.stat, this.draft),
      solars: this._setupSolars(),
      busy: this._busy,
      name: (stat) => this._name(stat, this.draft),
      sensorName: (entityId) => this._sensorName(entityId),
      // The setup plans on the draft, so a device or solar only there works too.
      draft: () =>
        this._snapshot && this._changes.length ? { base_hash: this._snapshot.hash, changes: this._changes } : null,
      // A stale draft: load the settings again; the draft is kept for them.
      reload: () => this._load(),
      canPlace: (solar) => this._solarDrop(solar, dialog.stat) !== null,
      placeHere: dialog.place === true,
      innerPlace: (solar) => {
        const at = this._placed[solar];
        return at !== undefined && dialog.place !== true && devicesAbove(this.draft, at).includes(dialog.stat)
          ? this._name(at, this.draft)
          : null;
      },
    };
    return html`${keyed(
      dialog,
      html`<efm-solar-setup
        .hass=${this.hass}
        .localize=${this._localize}
        .context=${context}
        @close=${() => this._close()}
        @place=${(e: CustomEvent<{ stat: string; solar: string }>) => {
          this._close();
          void this._placeSolar(e.detail.solar, e.detail.stat);
        }}
        @created=${(e: CustomEvent<SolarCreatedDetail>) => void this._onSolarCreated(dialog, e.detail)}
        @failed=${(e: CustomEvent<{ error: unknown }>) => void this._onSolarFailed(e.detail.error)}
        @set-solar-power=${(e: CustomEvent<{ solar: string; state: SolarSetupState }>) =>
          this._powerFromSetup(dialog, { kind: "source", stat: e.detail.solar, role: "production" }, e.detail.state)}
        @set-circuit-power=${(e: CustomEvent<{ stat: string; state: SolarSetupState }>) =>
          this._powerFromSetup(dialog, { kind: "device", stat: e.detail.stat }, e.detail.state)}
        @open-settings=${(e: CustomEvent<{ entity_id: string; state: SolarSetupState }>) =>
          this._settingsFromSetup(dialog, e.detail.entity_id, e.detail.state)}
      ></efm-solar-setup>`,
    )}`;
  }

  /**
   * The power dialog of the solar's or the circuit's power, opened from the
   * setup; after OK the setup opens again with the user's choices and names.
   */
  private _powerFromSetup(dialog: SolarDialog, target: PowerTarget, state: SolarSetupState): void {
    this._openPowerDialog(target);
    if (this._dialog?.kind === "power") {
      this._dialog = { ...this._dialog, back: { ...dialog, resume: state } };
    }
  }

  /**
   * A sensor's settings, opened from the setup: Home Assistant's more-info
   * dialog replaces the setup, which is kept as the user left it. When that
   * dialog closes (`dialog-closed`), the setup opens again; if that event
   * does not come, the next *Solar feeds in here…* of the device resumes it.
   */
  private _settingsFromSetup(dialog: SolarDialog, entityId: string, state: SolarSetupState): void {
    this._openEntitySettings(entityId);
    this._setupResume = { ...dialog, resume: state };
  }

  /** Home Assistant closed a dialog: the more-info dialog the setup opened brings it back. */
  private _onHaDialogClosed = (e: Event): void => {
    const resume = this._setupResume;
    if (resume === null || (e as CustomEvent<{ dialog?: string }>).detail?.dialog !== "ha-more-info-dialog") {
      return;
    }
    this._setupResume = null;
    if (this._dialog === null) {
      this._dialog = resume;
    }
  };

  /**
   * The power (flow) sensor dialog: a picker with None; a grid or battery
   * first chooses the variant, and two sensors get a picker each (grid:
   * import and export, battery: discharge and charge). OK writes one change.
   */
  private _renderPower(dialog: PowerDialog): TemplateResult {
    const { target } = dialog;
    const role = target.kind === "source" ? target.role : null;
    const label = this._t(this._tab === "electricity" ? "power_sensor_label" : "flow_sensor_label");
    const withConfig = role !== null && POWER_CONFIG_ROLES.has(role);
    const battery = role === "discharge" || role === "charge";
    // From the current state: two pickers may change before the next render.
    const update = (patch: Partial<PowerDialog>) => {
      if (this._dialog?.kind === "power") {
        this._dialog = { ...this._dialog, ...patch };
      }
    };
    const change = this._powerChange(dialog);
    return html`<h2>${target.kind === "device" ? this._name(target.stat, this.draft) : this._roleLabel(role!)}</h2>
      ${target.kind === "source" ? html`<p>${this._name(target.stat)}</p>` : nothing}
      ${withConfig
        ? html`<div class="power-variants">
            ${POWER_VARIANTS.map(
              (variant) => html`<label class="check">
                <input
                  type="radio"
                  name="power-variant"
                  value=${variant}
                  .checked=${dialog.variant === variant}
                  @change=${() => update({ variant })}
                />
                ${this._t(POWER_VARIANT_KEYS[variant])}
              </label>
              <p class="hint power-variant-hint">${this._t(POWER_VARIANT_HINTS[battery ? "battery" : "grid"][variant])}</p>`,
            )}
          </div>`
        : nothing}
      ${withConfig && dialog.variant === "two"
        ? html`${this._renderPowerPicker(target.stat, dialog.first, this._roleLabel(battery ? "discharge" : "import"), (first) =>
            update({ first }),
          )}
          ${this._renderPowerPicker(target.stat, dialog.second, this._roleLabel(battery ? "charge" : "export"), (second) =>
            update({ second }),
          )}`
        : this._renderPowerPicker(target.stat, dialog.first, label, (first) => update({ first }))}
      <div class="dialog-actions">
        <button @click=${() => (dialog.back ? (this._dialog = dialog.back) : this._close())}>
          ${this._t("cancel")}
        </button>
        <button
          class="primary"
          ?disabled=${change === null}
          @click=${() => {
            this._close();
            if (change !== null && JSON.stringify(change) !== dialog.initial) {
              this._change(change);
            }
            // Opened from the setup: back to it, as the user left it.
            if (dialog.back) {
              this._dialog = dialog.back;
            }
          }}
        >
          ${this._t("ok")}
        </button>
      </div>`;
  }

  /** One sensor picker of the power dialog; the current sensor is offered even when HA does not list it. */
  private _renderPowerPicker(
    stat: string,
    value: string,
    label: string,
    pick: (entityId: string) => void,
  ): TemplateResult {
    const options = this._powerOptions(stat);
    if (value && !options.some((o) => o.entity_id === value)) {
      options.unshift({ entity_id: value, sameDevice: false });
    }
    return html`<label
      >${label}
      <select
        class="power-picker"
        data-value=${value}
        @change=${(e: Event) => pick((e.target as HTMLSelectElement).value)}
      >
        <option value="">${this._t("power_none")}</option>
        ${options.map(
          (o) => html`<option value=${o.entity_id} title=${o.entity_id}>
            ${this._sensorName(o.entity_id)}${o.sameDevice ? ` · ${this._t("power_same_device")}` : ""}
          </option>`,
        )}
      </select>
    </label>`;
  }

  private _renderDialogContent(dialog: Dialog): TemplateResult {
    const devices = this.draft;
    switch (dialog.kind) {
      case "actions": {
        if (this._isRest(dialog.stat)) {
          return this._renderRestActions(dialog.stat, devices);
        }
        const name = this._name(dialog.stat, devices);
        return html`<h2>${name}</h2>
          <div class="dialog-actions column-actions">
            <button @click=${() => (this._dialog = { kind: "move", stat: dialog.stat })}>
              ${this._t("move")}
            </button>
            <button
              @click=${() => {
                this._renameValue = devices.find((d) => d.stat_consumption === dialog.stat)?.name ?? "";
                this._dialog = { kind: "rename", stat: dialog.stat };
              }}
            >
              ${this._t("rename")}
            </button>
            <button @click=${() => this._openPowerDialog({ kind: "device", stat: dialog.stat })}>
              ${this._t(this._deviceKind() === "electricity" ? "power_sensor" : "flow_sensor")}
            </button>
            ${this._freeCandidates("").length
              ? html`<button @click=${() => (this._dialog = { kind: "replace", stat: dialog.stat })}>
                  ${this._t("replace_with")}
                </button>`
              : html`<button disabled title=${this._t("replace_none")}>${this._t("replace_with")}</button>
                  <p class="hint replace-none">${this._t("replace_none")}</p>`}
            <button @click=${() => this._openSum({ origin: dialog.stat })}>${this._t("sum_create")}</button>
            ${this._offersRest(dialog.stat) ? this._restEntry(dialog.stat, "rest_create") : nothing}
            ${this._offersSolarSetup(dialog.stat)
              ? html`<button @click=${() => this._openSolarSetup(dialog.stat)}>${this._t("solar_setup")}</button>`
              : nothing}
            ${this._canUseHomeMeter(dialog.stat)
              ? html`<button
                  @click=${() => {
                    this._close();
                    this._change({ type: "use_as_home_meter", stat: dialog.stat });
                  }}
                >
                  ${this._t("use_as_home_meter")}
                </button>`
              : nothing}
            <button
              class="danger"
              @click=${() => {
                this._close();
                if (this._selected === dialog.stat) {
                  this._selected = null;
                }
                this._change({ type: "remove", stat: dialog.stat, ...this._kind() });
              }}
            >
              ${this._t("remove")}
            </button>
            ${devices.some((d) => d.included_in_stat === dialog.stat)
              ? html`<p class="hint">${this._t("remove_hint")}</p>`
              : nothing}
            ${this._closeButton()}
          </div>`;
      }
      case "move": {
        const name = this._name(dialog.stat, devices);
        const targets: (string | null)[] = [
          ...(canMove(devices, dialog.stat, null) ? [null] : []),
          ...moveTargets(devices, dialog.stat).filter((target) => !this._isRest(target)),
        ];
        return html`<h2>${this._t("move_title", { name })}</h2>
          ${this._targetList(targets, (parent) => {
            this._close();
            this._change({ type: "move", stat: dialog.stat, parent, ...this._kind() });
          })}
          <div class="dialog-actions">
            ${this._closeButton()}
          </div>`;
      }
      case "add": {
        const candidate = this._candidates().find((c) => c.stat === dialog.stat);
        const name = candidate?.name || dialog.stat;
        const targets: (string | null)[] = [
          null,
          ...devices.map((d) => d.stat_consumption).filter((stat) => !this._isRest(stat)),
        ];
        return html`<h2>${this._t("add_title", { name })}</h2>
          ${candidate?.power
            ? html`<p class="hint">
                ${this._t(this._deviceKind() === "electricity" ? "with_power" : "with_flow", { entity: candidate.power })}
              </p>`
            : nothing}
          ${this._targetList(targets, (parent) => {
            this._close();
            this._addCandidate(dialog.stat, parent);
          })}
          <div class="dialog-actions">
            ${this._closeButton()}
          </div>`;
      }
      case "replace": {
        const name = this._name(dialog.stat, devices);
        // A sensor the replaced meter holds is the documented rebuild: no note, not last.
        const candidates = this._heldLast(this._freeCandidates(""), dialog.stat);
        return html`<h2>${this._t("replace_title", { name })}</h2>
          <p class="hint">${this._t("replace_hint")}</p>
          ${candidates.length === 0
            ? html`<p class="empty">${this._t(this._tabKey("no_candidates"))}</p>`
            : html`<ul class="targets">
                ${candidates.map(
                  (c) => html`<li>
                    <button
                      class="target"
                      data-target=${c.stat}
                      @click=${() => {
                        this._close();
                        this._replace(dialog.stat, c.stat, c.power);
                      }}
                    >
                      <span class="candidate-text">
                        <span class="node-name">${c.name || c.stat}</span>
                        <span class="sub"
                          >${[
                            this._heldText(c, dialog.stat),
                            c.area_name,
                            c.device_name,
                            c.power
                              ? this._t(this._deviceKind() === "electricity" ? "with_power" : "with_flow", {
                                  entity: c.power,
                                })
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ") || c.stat}</span
                        >
                      </span>
                    </button>
                  </li>`,
                )}
              </ul>`}
          <div class="dialog-actions">
            ${this._closeButton()}
          </div>`;
      }
      case "rename": {
        const name = this._name(dialog.stat, devices);
        return html`<h2>${this._t("rename_title", { name })}</h2>
          ${this._nameField(this._snapshot?.stats[dialog.stat]?.name ?? "")}
          <p class="hint">${this._t("name_hint")}</p>
          <div class="dialog-actions">
            ${this._closeButton()}
            <button
              class="primary"
              @click=${() => {
                this._close();
                this._change({
                  type: "rename",
                  stat: dialog.stat,
                  name: this._renameValue.trim() || null,
                  ...this._kind(),
                });
              }}
            >
              ${this._t("ok")}
            </button>
          </div>`;
      }
      case "confirm": {
        const result = dialog.result;
        if (result === null) {
          return html`<h2>${this._t("confirm_title")}</h2>
            <p>${this._t("checking")}</p>
            <div class="dialog-actions">
              ${this._closeButton("cancel", "cancel")}
            </div>`;
        }
        return html`<h2>${this._t("confirm_title")}</h2>
          ${this._renderRestAuto(dialog.auto)} ${this._renderCheck(result)}
          <div class="dialog-actions">
            ${this._closeButton()}
            <button
              class="primary"
              ?disabled=${!result.valid || this._busy}
              @click=${() => this._save(dialog.auto?.changes)}
            >
              ${this._busy ? this._t("saving") : this._t("save")}
            </button>
          </div>`;
      }
      case "backups":
        return html`<h2>${this._t("backups_title")}</h2>
          <p class="hint">${this._t("backups_hint")}</p>
          <div class="dialog-actions transfer-actions">
            <button @click=${() => this._export()}>${this._t("export_current")}</button>
            <button @click=${() => this._pickImportFile()}>${this._t("import_file")}</button>
          </div>
          ${dialog.entries.length === 0
            ? html`<p class="empty">${this._t("backups_empty")}</p>`
            : html`<ul class="backups">
                ${dialog.entries.map(
                  (backup) => html`<li>
                    <div class="candidate-text">
                      <span class="node-name">${formatDateTime(this.hass, backup.created)}</span>
                      <span class="sub"
                        >${this._summaryText(backup.summary)}${backup.user_name
                          ? ` · ${this._t("backup_by", { user: backup.user_name })}`
                          : ""}</span
                      >
                    </div>
                    <div class="backup-actions">
                      <button @click=${() => this._export(backup)}>${this._t("export")}</button>
                      <button
                        @click=${() => (this._dialog = { kind: "restore", backup, undo: false })}
                      >
                        ${this._t("restore")}
                      </button>
                    </div>
                  </li>`,
                )}
              </ul>`}
          <div class="dialog-actions">
            ${this._closeButton("close")}
          </div>`;
      case "restore": {
        const date = formatDateTime(this.hass, dialog.backup.created);
        return html`<h2>${this._t(dialog.undo ? "undo" : "restore")}</h2>
          <p>${this._t(dialog.undo ? "undo_confirm" : "restore_confirm", { date })}</p>
          ${this._changes.length ? html`<p class="warning">${this._t("draft_lost")}</p>` : nothing}
          <div class="dialog-actions">
            ${this._closeButton()}
            <button
              class="primary"
              ?disabled=${this._busy}
              @click=${() => this._restore(dialog.backup)}
            >
              ${this._t("restore")}
            </button>
          </div>`;
      }
      case "import": {
        const result = dialog.result;
        const title = html`<h2>${this._t("import_title", { file: dialog.file })}</h2>`;
        if (result === null) {
          return html`${title}
            <p>${this._t("checking")}</p>
            <div class="dialog-actions">
              ${this._closeButton("cancel", "cancel")}
            </div>`;
        }
        return html`${title}
          ${result.changed ? this._renderCheck(result) : html`<p>${this._t("import_unchanged")}</p>`}
          ${result.changed && this._changes.length ? html`<p class="warning">${this._t("draft_lost")}</p>` : nothing}
          <div class="dialog-actions">
            ${this._closeButton()}
            <button
              class="primary"
              ?disabled=${!result.valid || !result.changed || this._busy}
              @click=${() => this._import(dialog.document)}
            >
              ${this._t("import")}
            </button>
          </div>`;
      }
      case "source": {
        const assign = assignRole(dialog.role);
        const replaces = assign === "import" || assign === "export" || assign === "water" || assign === "gas";
        // Warn when removing this meter (in this role) removes a grid connection:
        // ask the same logic the save uses, so a home meter that is also the grid
        // import does not warn about the grid.
        const grids = (sources: Source[]) => sources.filter((s) => s.type === "grid").length;
        const lastMeter =
          !!dialog.stat &&
          grids(
            applySourceChanges(this.draftSources, [
              {
                type: "unassign_source",
                stat: dialog.stat,
                role: dialog.role as Extract<Change, { type: "unassign_source" }>["role"],
              },
            ]),
          ) < grids(this.draftSources);
        return html`<h2>${dialog.label}</h2>
          ${dialog.stat ? html`<p>${this._name(dialog.stat)}</p>` : nothing}
          ${dialog.stat && dialog.role === "production" ? this._renderSolarWhere(dialog.stat) : nothing}
          ${dialog.stat ? this._renderHaIssues(dialog.stat) : nothing}
          ${dialog.stat ? this._renderHints(dialog.stat, dialog.role) : nothing}
          ${dialog.stat && assign && lastMeter ? html`<p class="hint">${this._t("source_last_meter")}</p>` : nothing}
          ${isBatteryDirection(dialog.role) ? html`<p class="hint">${this._t("battery_direction_hint")}</p>` : nothing}
          <div class="dialog-actions column-actions">
            ${assign
              ? html`<button
                  @click=${() =>
                    (this._dialog = { kind: "assign", role: assign, replace: replaces ? dialog.stat : null })}
                >
                  ${this._t(dialog.stat && assign !== "production" && assign !== "battery" ? "source_replace" : "source_assign")}
                </button>`
              : nothing}
            ${dialog.stat && POWER_ROLES.has(dialog.role)
              ? html`<button
                  @click=${() =>
                    this._openPowerDialog({ kind: "source", stat: dialog.stat!, role: dialog.role as SourceRole })}
                >
                  ${this._t(dialog.role === "water" || dialog.role === "gas" ? "flow_sensor" : "power_sensor")}
                </button>`
              : nothing}
            ${dialog.stat && assign
              ? html`<button
                  class="danger"
                  @click=${() => {
                    this._close();
                    this._change({ type: "unassign_source", stat: dialog.stat!, role: dialog.role as Extract<Change, { type: "unassign_source" }>["role"] });
                  }}
                >
                  ${this._t("source_remove")}
                </button>`
              : nothing}
            <button
              @click=${() => {
                this._close();
                navigate("/config/energy");
              }}
            >
              ${this._t("open_energy_settings")}
            </button>
            ${this._closeButton()}
          </div>`;
      }
      case "assign":
        return html`<h2>${this._t("assign_title", { role: this._roleLabel(dialog.role) })}</h2>
          <p class="hint">
            ${this._t(
              dialog.role === "water" ? "assign_hint_water" : dialog.role === "gas" ? "assign_hint_gas" : "assign_hint",
            )}
          </p>
          ${dialog.role === "import" ? this._powerOnlyGridStats().map((stat) => this._renderHaIssues(stat)) : nothing}
          ${this._sensorList([], (stat) => this._assign(dialog.role, stat, dialog.replace ?? null))}
          <div class="dialog-actions">
            ${this._closeButton()}
          </div>`;
      case "battery":
        return html`<h2>${this._t("battery_title")}</h2>
          <p class="hint">${this._t("battery_hint", { name: this._name(dialog.discharge) })}</p>
          ${this._sensorList([dialog.discharge], (stat) => {
            this._close();
            this._change({
              type: "assign_source",
              role: "battery",
              stat: dialog.discharge,
              stat_to: stat,
            });
          })}
          <div class="dialog-actions">
            ${this._closeButton()}
          </div>`;
      case "integral": {
        const name = this._info(dialog.stat)?.name || dialog.stat;
        const kind = this._deviceKind();
        const title =
          kind === "water" ? "create_water_meter_title" : kind === "gas" ? "create_gas_meter_title" : "create_meter_title";
        const body =
          kind === "water" ? "create_water_meter_text" : kind === "gas" ? "create_gas_meter_text" : "create_meter_text";
        return html`<h2>${this._t(title, { name })}</h2>
          <p>
            ${this._t(body, {
              helper: this._meterName(dialog.stat),
            })}
          </p>
          <div class="dialog-actions">
            ${this._closeButton()}
            <button
              class="primary"
              ?disabled=${this._busy}
              @click=${() => this._createMeter(dialog.stat)}
            >
              ${this._busy ? this._t("creating") : this._t("create_meter")}
            </button>
          </div>`;
      }
      case "power":
        return this._renderPower(dialog);
      case "menu":
        return html`<div class="dialog-actions column-actions">
          <button ?disabled=${!this._snapshot} @click=${() => (this._dialog = { kind: "candidates" })}>
            ${this._t("free_sensors")}
          </button>
          <button ?disabled=${!this._snapshot} @click=${() => this._openBackups(true)}>
            ${icon("undo")} ${this._t("undo")}
          </button>
          <button ?disabled=${!this._snapshot} @click=${() => this._openBackups(false)}>
            ${icon("history")} ${this._t("backups")}
          </button>
          <button
            @click=${() => {
              this._close();
              this._reload();
            }}
          >
            ${icon("refresh")} ${this._t("reload")}
          </button>
          ${this._closeButton("close")}
        </div>`;
      case "candidates":
        return html`${this._renderCandidates()}
          <div class="dialog-actions">
            ${this._closeButton("close")}
          </div>`;
      case "export":
        return html`<h2>${this._t("export_title")}</h2>
          <label class="check">
            <input
              type="checkbox"
              .checked=${dialog.hideNames}
              @change=${(e: Event) =>
                (this._dialog = { kind: "export", hideNames: (e.target as HTMLInputElement).checked })}
            />
            ${this._t("export_hide_names")}
          </label>
          <p class="hint">${this._t("export_hide_hint")}</p>
          <div class="dialog-actions">
            ${this._closeButton()}
            <button class="primary" @click=${() => void this._saveImage(dialog.hideNames)}>
              ${this._t("export_save")}
            </button>
          </div>`;
      case "group": {
        const group = this._groups.find((g) => g.id === dialog.id);
        return html`${group
            ? html`<h2>${group.name}</h2>
                <p class="hint">${this._devicesText(group.id)}</p>`
            : nothing}
          <div class="dialog-actions column-actions">
            ${group
              ? html`<button
                    @click=${() => {
                      this._renameValue = group.name;
                      this._dialog = { kind: "group_rename", id: group.id };
                    }}
                  >
                    ${this._t("rename")}
                  </button>
                  <button
                    @click=${() => {
                      this._close();
                      this._change({ type: "dissolve_group", id: group.id, ...this._kind() });
                    }}
                  >
                    ${this._t("group_dissolve")}
                  </button>
                  <button @click=${() => this._openSum({ group: group.id })}>${this._t("sum_create")}</button>`
              : nothing}
            ${this._closeButton("close")}
          </div>`;
      }
      case "group_rename": {
        const group = this._groups.find((g) => g.id === dialog.id);
        const name = this._renameValue.trim();
        const taken =
          name !== "" && this._groups.some((g) => g.id !== dialog.id && g.parent === group?.parent && g.name === name);
        return html`<h2>${this._t("rename_title", { name: group?.name ?? "" })}</h2>
          ${this._nameField()}
          ${taken ? this._nameTakenWarning(name) : nothing}
          <div class="dialog-actions">
            ${this._closeButton()}
            <button
              class="primary"
              ?disabled=${!group || !name || taken || name === group.name}
              @click=${() => {
                this._close();
                this._change({ type: "rename_group", id: dialog.id, name, ...this._kind() });
              }}
            >
              ${this._t("ok")}
            </button>
          </div>`;
      }
      case "sum":
        return this._renderSum(dialog);
      case "untracked":
        return html`<h2>${this._t("rest_menu_title", { parent: this._restParentName(dialog.parent) })}</h2>
          ${dialog.parent === HOME_ID ? this._renderHints(HOME_ID) : nothing}
          <div class="dialog-actions column-actions">
            ${this._restEntry(dialog.parent, "rest_create_here")} ${this._closeButton()}
          </div>`;
      case "rest":
        return this._renderRest(dialog);
      case "solar":
        return this._renderSolar(dialog);
      case "solar_pick": {
        const targets = devices.filter((d) => this._solarDrop(dialog.solar, d.stat_consumption) !== null);
        return html`<h2>${this._t("solar_pick_title", { solar: this._solarName(dialog.solar) })}</h2>
          <p class="hint">
            ${targets.length
              ? this._t("solar_pick_hint")
              : this._t("solar_pick_none", { solar: this._solarName(dialog.solar) })}
          </p>
          <div class="dialog-actions column-actions">
            ${this._solarDrop(dialog.solar, SOLAR_AT_HOME) !== null
              ? html`<button
                  class="solar-choice"
                  @click=${() => {
                    this._close();
                    this._putSolar(dialog.solar, SOLAR_AT_HOME);
                  }}
                >
                  ${this._t("solar_place_home")}
                </button>`
              : nothing}
            ${targets.map(
              (d) => html`<button
                class="solar-choice"
                @click=${() => {
                  this._close();
                  this._putSolar(dialog.solar, d.stat_consumption);
                }}
              >
                ${this._name(d.stat_consumption, devices)}
              </button>`,
            )}
            ${this._closeButton("cancel", "cancel")}
          </div>`;
      }
      case "solar_place": {
        const solar = this._solarName(dialog.solar);
        const device = this._name(dialog.stat, devices);
        // A meter that counts the solar goes back to the real meter by replacing it.
        const counts = (this._snapshot?.solar_counted?.[dialog.stat] ?? []).includes(dialog.solar);
        return html`<h2>${solar}</h2>
          <p>${this._t("solar_place_text", { solar, device })}</p>
          <p class="hint">${this._t("solar_place_move")}</p>
          ${counts ? html`<p class="hint">${this._t("solar_place_replace_hint", { device })}</p>` : nothing}
          <div class="dialog-actions column-actions">
            <button @click=${() => (this._dialog = { kind: "solar_pick", solar: dialog.solar })}>
              ${this._t("solar_block_move")}
            </button>
            <button
              class="solar-unplace"
              @click=${() => {
                this._close();
                void this._placeSolar(dialog.solar, null);
              }}
            >
              ${this._t("solar_place_remove")}
            </button>
            ${counts
              ? html`<button @click=${() => (this._dialog = { kind: "replace", stat: dialog.stat })}>
                  ${this._t("replace_with")}
                </button>`
              : nothing}
            ${this._closeButton("cancel", "cancel")}
          </div>`;
      }
      case "group_name": {
        const name = this._renameValue.trim();
        const parent = this._selectionParent();
        const taken = name !== "" && this._groups.some((g) => g.parent === parent && g.name === name);
        return html`<h2>${this._t("group_name_title")}</h2>
          ${this._nameField()}
          ${taken ? this._nameTakenWarning(name) : nothing}
          <div class="dialog-actions">
            ${this._closeButton()}
            <button class="primary" ?disabled=${!name || taken} @click=${() => this._groupSelection(name)}>
              ${this._t("ok")}
            </button>
          </div>`;
      }
      case "discard":
        return html`<h2>${this._t("discard_title")}</h2>
          <p>${this._t("discard_confirm", { count: formatNumber(this.hass, this._changeCount()) })}</p>
          <div class="dialog-actions">
            ${this._closeButton("cancel", "cancel")}
            <button
              class="danger"
              @click=${() => {
                this._close();
                this._discard();
              }}
            >
              ${this._t("discard")}
            </button>
          </div>`;
      case "details":
        return html`${this._renderDetails()}
          <div class="dialog-actions">
            ${this._selected
              ? html`<button
                  @click=${() => (this._dialog = { kind: "actions", stat: this._selected! })}
                >
                  ${this._t("actions", { name: this._name(this._selected) })}
                </button>`
              : nothing}
            ${this._closeButton("close")}
          </div>`;
    }
  }

  static override styles = css`
    :host {
      display: flex;
      flex-direction: column;
      min-height: 100vh;
      background: var(--primary-background-color);
      color: var(--primary-text-color);
      font-family: var(--paper-font-body1_-_font-family, Roboto, sans-serif);
      box-sizing: border-box;
      container: panel / inline-size;
    }
    /* A phone: the panel is exactly as tall as the room between the system bars,
       so the diagram gets what header, tabs, search and footer leave, without
       scrolling the page. Home Assistant pads its custom-panel container by the
       safe-area insets (0 in a browser), so the panel leaves them out. */
    :host([narrow]) {
      height: calc(100vh - var(--safe-area-inset-top, 0px) - var(--safe-area-inset-bottom, 0px));
      height: calc(100dvh - var(--safe-area-inset-top, 0px) - var(--safe-area-inset-bottom, 0px));
      min-height: 0;
    }
    .header {
      display: flex;
      align-items: center;
      gap: 8px;
      height: var(--header-height, 56px);
      padding: 0 12px;
      background: var(--app-header-background-color, var(--primary-color));
      color: var(--app-header-text-color, var(--text-primary-color, #fff));
      position: sticky;
      top: 0;
      z-index: 2;
    }
    h1 {
      flex: 1;
      margin: 0 4px;
      font-size: 20px;
      font-weight: 400;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .header-actions {
      display: flex;
      gap: 4px;
      flex-wrap: wrap;
      justify-content: flex-end;
    }
    .header button {
      color: inherit;
      border-color: transparent;
      background: transparent;
    }
    button {
      font: inherit;
      color: var(--primary-color);
      background: transparent;
      border: 1px solid var(--divider-color);
      border-radius: 8px;
      padding: 6px 12px;
      cursor: pointer;
    }
    button:disabled {
      opacity: 0.5;
      cursor: default;
    }
    button.primary {
      background: var(--primary-color);
      border-color: var(--primary-color);
      color: var(--text-primary-color, #fff);
    }
    button.danger {
      color: var(--error-color);
    }
    button.icon {
      border: none;
      padding: 4px 8px;
      line-height: 1;
    }
    button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
    }
    .mdi {
      width: 20px;
      height: 20px;
      fill: currentColor;
      flex: none;
    }
    .home .mdi {
      color: var(--secondary-text-color);
    }
    button.link {
      border: none;
      padding: 0;
      text-decoration: underline;
    }
    .tabs {
      display: flex;
      gap: 4px;
      padding: 12px 16px 0;
    }
    .news {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 12px 16px 0;
      padding: 6px 4px 6px 12px;
      border-left: 3px solid var(--info-color, #039be5);
      border-radius: 4px;
      background: color-mix(in srgb, var(--info-color, #039be5) 10%, transparent);
      font-size: 14px;
    }
    .news span {
      flex: 1;
    }
    .news a {
      color: var(--primary-color);
      white-space: nowrap;
    }
    .tabs button {
      border: none;
      border-bottom: 2px solid transparent;
      border-radius: 0;
      color: var(--secondary-text-color);
      padding: 8px 12px;
    }
    .tabs button.active {
      color: var(--primary-color);
      border-bottom-color: var(--primary-color);
    }
    .content {
      flex: 1;
      display: grid;
      grid-template-columns: minmax(240px, 1fr) minmax(360px, 3fr) minmax(240px, 1fr);
      grid-template-areas: "free main details";
      gap: 16px;
      padding: 16px;
      align-items: start;
    }
    .content > .free {
      grid-area: free;
    }
    .content > .main {
      grid-area: main;
    }
    .content > .details {
      grid-area: details;
    }
    /* Not enough room for three columns: details go below the free sensors. */
    @container panel (max-width: 960px) {
      .content {
        grid-template-columns: minmax(220px, 1fr) minmax(0, 2.5fr);
        grid-template-areas:
          "free main"
          "details main";
      }
    }
    /* Folded free sensors: a slim strip; the diagram gets the room. */
    .content.free-collapsed {
      /* Details as wide as with the free sensors open (a fifth); the rest is the diagram's. */
      grid-template-columns: auto minmax(360px, 1fr) minmax(240px, 20%);
    }
    @container panel (max-width: 960px) {
      .content.free-collapsed {
        grid-template-columns: auto minmax(0, 1fr);
        grid-template-areas:
          "free main"
          "free details";
      }
    }
    .free-strip {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 10px 6px;
      border: 1px solid var(--divider-color);
      border-radius: var(--ha-card-border-radius, 12px);
      background: var(--card-background-color);
      color: var(--primary-text-color);
      cursor: pointer;
      font: inherit;
    }
    .free-strip .mdi {
      width: 20px;
      height: 20px;
    }
    .free-strip-label {
      writing-mode: vertical-rl;
      transform: rotate(180deg);
      font-weight: 500;
    }
    .free-strip-count {
      min-width: 20px;
      padding: 1px 6px;
      border-radius: 10px;
      background: var(--secondary-background-color);
      color: var(--secondary-text-color);
      font-size: 12px;
      text-align: center;
    }
    .card-header .fold {
      margin-left: auto;
    }
    .content.narrow {
      grid-template-columns: 1fr;
      grid-template-rows: minmax(0, 1fr);
      grid-template-areas: "main";
      align-items: stretch;
      min-height: 0;
      padding: 8px;
      gap: 8px;
    }
    .narrow .diagram-card {
      display: flex;
      flex-direction: column;
      min-height: 0;
      flex: 1 1 auto;
      padding-top: 8px;
    }
    /* The tab already names the diagram. */
    .narrow .diagram-card .card-header h2 {
      display: none;
    }
    /* The periods share one line, also with longer words (French). */
    .narrow .periods {
      margin-left: 0;
      flex: 1 1 100%;
    }
    .narrow .periods button {
      flex: 1 1 auto;
      padding: 4px 6px;
      font-size: 14px;
      white-space: nowrap;
    }
    :host([narrow]) .tabs {
      padding: 4px 8px 0;
    }
    .column {
      display: flex;
      flex-direction: column;
      gap: 16px;
      min-width: 0;
    }
    .card {
      background: var(--card-background-color, var(--ha-card-background));
      border-radius: var(--ha-card-border-radius, 12px);
      border: 1px solid var(--divider-color);
      padding: 12px 16px;
    }
    .card-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    h2 {
      margin: 0;
      font-size: 18px;
      font-weight: 500;
    }
    /* Long names without spaces (a statistic id) wrap instead of overflowing. */
    dialog h2,
    dialog p,
    dialog .node-name,
    .card-header h2,
    .targets button {
      overflow-wrap: anywhere;
      min-width: 0;
    }
    h3 {
      font-size: 15px;
      margin: 12px 0 4px;
    }
    .hint,
    .sub,
    .empty {
      color: var(--secondary-text-color);
      font-size: 13px;
    }
    .message {
      padding: 32px 16px;
      text-align: center;
    }
    .error,
    .issues .error {
      color: var(--error-color);
    }
    .warning,
    .issues .warning {
      color: var(--warning-color);
    }
    .source {
      display: flex;
      flex-direction: column;
      padding: 6px 10px;
      border-radius: 8px;
      background: var(--secondary-background-color);
    }
    .source-role {
      font-size: 12px;
      color: var(--secondary-text-color);
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .home,
    .node,
    .untracked {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 8px;
      border-radius: 8px;
      min-height: 32px;
    }
    .home {
      margin-top: 8px;
      font-weight: 500;
      border: 1px dashed transparent;
    }
    .node {
      cursor: grab;
    }
    .node:hover {
      background: var(--secondary-background-color);
    }
    .node.selected {
      background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.15);
    }
    .drop {
      outline: 2px dashed var(--primary-color);
      outline-offset: -2px;
    }
    .node.has-error .node-name {
      color: var(--error-color);
    }
    .untracked {
      color: var(--secondary-text-color);
      font-style: italic;
    }
    .toggle {
      width: 24px;
      flex: none;
      text-align: center;
    }
    .node-name {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .node-power {
      color: var(--secondary-text-color);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      font-size: 12px;
      font-weight: 700;
      background: var(--warning-color);
      color: #fff;
    }
    .has-error .badge {
      background: var(--error-color);
    }
    /* A hint only explains: an outline «i», unlike the filled «!» of checks and warnings. */
    .hint-mark {
      display: inline-flex;
      flex: none;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      border: 1.5px solid var(--info-color, #039be5);
      color: var(--info-color, #039be5);
      background: transparent;
      font: italic 700 12px/1 Georgia, "Times New Roman", serif;
    }
    .hint-line p {
      margin: 8px 0 0;
    }
    .hint-line p .hint-mark {
      margin-right: 4px;
      vertical-align: -3px;
    }
    .hint-line a.readme {
      color: var(--primary-color);
      white-space: nowrap;
    }
    .children-solar {
      margin: 4px 0 0;
    }
    input[type="search"],
    input[type="text"],
    select.power-picker {
      width: 100%;
      box-sizing: border-box;
      margin: 8px 0;
      padding: 8px;
      border-radius: 8px;
      border: 1px solid var(--divider-color);
      background: var(--primary-background-color);
      color: var(--primary-text-color);
      font: inherit;
    }
    .candidates li,
    .backups li,
    .sum-members li {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 0;
      border-bottom: 1px solid var(--divider-color);
    }
    .backup-actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 4px;
    }
    /* Two long buttons: they wrap on phones instead of overflowing. */
    .transfer-actions {
      flex-wrap: wrap;
    }
    .candidate {
      cursor: grab;
    }
    /* Free sensors a meter already counts, folded below the others. */
    .contained {
      margin-top: 12px;
    }
    .contained summary {
      cursor: pointer;
      font-weight: 500;
    }
    .contained-count {
      color: var(--secondary-text-color);
      font-weight: normal;
    }
    .candidate-text {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-width: 0;
    }
    /* Names wrap in narrow columns; the line below them is cut. */
    .candidate-text .node-name {
      white-space: normal;
      overflow-wrap: anywhere;
    }
    .candidate-text .sub {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    dl {
      display: grid;
      /* Long labels wrap instead of squeezing the values to one letter. */
      grid-template-columns: fit-content(45%) minmax(0, 1fr);
      gap: 4px 12px;
      margin: 12px 0 0;
      font-size: 14px;
    }
    dt {
      color: var(--secondary-text-color);
    }
    dd {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .diagram-card {
      padding-bottom: 0;
      overflow: hidden;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .diagram-card .card-header {
      flex-wrap: wrap;
    }
    .periods,
    .orientation {
      display: flex;
    }
    .periods {
      margin-left: auto;
    }
    .orientation {
      margin-right: 4px;
    }
    .periods button,
    .orientation button {
      border-radius: 0;
      margin-left: -1px;
      padding: 4px 10px;
      color: var(--primary-text-color);
    }
    .periods button:first-child,
    .orientation button:first-child {
      border-radius: 8px 0 0 8px;
    }
    .periods button:last-child,
    .orientation button:last-child {
      border-radius: 0 8px 8px 0;
    }
    /* Top right, above the menu button: the name never runs under it. */
    .block .type-mark {
      position: absolute;
      top: 4px;
      right: 8px;
      line-height: 0;
      color: var(--secondary-text-color);
    }
    .block .type-icon {
      width: 14px;
      height: 14px;
    }
    .block .suggestion {
      position: absolute;
      top: 4px;
      right: 36px;
      color: var(--warning-color, #ffa600);
    }
    .block .suggestion .mdi,
    .suggestion-line .mdi,
    .apply-all .mdi {
      width: 16px;
      height: 16px;
      vertical-align: -3px;
      fill: currentColor;
    }
    .block.suggested {
      border-style: dashed;
    }
    label.check {
      display: flex;
      gap: 8px;
      align-items: center;
      margin: 8px 0;
    }
    .power-variant-hint {
      margin: 0 0 8px 24px;
    }
    fieldset.solar-methods,
    fieldset.solar-sources {
      border: none;
      margin: 0;
      padding: 0;
      min-width: 0;
    }
    fieldset.solar-methods > legend,
    fieldset.solar-sources > legend {
      font-weight: 500;
      font-size: 1.17em;
      margin: 16px 0 8px;
      padding: 0;
    }
    .solar-method,
    .solar-input {
      margin: 0 0 8px;
    }
    .solar-method label.check {
      margin-bottom: 0;
    }
    .solar-method .hint,
    .solar-input .hint {
      margin: 0 0 0 24px;
    }
    .solar-method.not-offered {
      opacity: 0.7;
    }
    .solar-method.unverified .solar-method-status {
      color: var(--warning-color, #ffa600);
    }
    .solar-suggested {
      font-size: 0.85em;
      padding: 0 6px;
      border-radius: 8px;
      background: var(--primary-color);
      color: var(--text-primary-color, #fff);
    }
    .solar-input-head {
      display: flex;
      gap: 12px;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
    }
    .solar-input .hint.solar-evidence {
      margin-left: 0;
    }
    .solar-sparkline {
      color: var(--primary-color);
      flex: none;
    }
    .solar-sparkline .drop {
      fill: var(--error-color, #db4437);
    }
    .solar-picker {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin: 8px 0;
    }
    /*
     * A sensor without a name (disabled, so without a state) shows its entity
     * ID, which has no spaces: it wraps, so the setup never scrolls sideways
     * on a phone.
     */
    .solar-input-name,
    .solar-helpers label,
    .solar-picker,
    .solar-why {
      overflow-wrap: anywhere;
      min-width: 0;
    }
    .solar-picker select,
    .solar-helpers input {
      max-width: 100%;
      min-width: 0;
      box-sizing: border-box;
    }
    .solar-live,
    .solar-above-live {
      font-weight: 500;
    }
    .solar-above-row {
      margin: 0 0 12px;
      padding: 8px 12px;
      border: 1px solid var(--divider-color, #ddd);
      border-radius: 8px;
    }
    .solar-above-row label.check,
    .solar-above-row p {
      margin: 0 0 4px;
    }
    .solar-above-row label.check {
      font-weight: 500;
    }
    .solar-above-why.unclear {
      color: var(--warning-color, #ffa600);
    }
    .solar-above-check summary {
      cursor: pointer;
      font-weight: 500;
    }
    .solar-above-check li {
      margin-bottom: 4px;
    }
    .solar-why {
      margin-right: auto;
      align-self: center;
    }
    .periods button.active,
    .coverage-toggle.active,
    .types-toggle.active,
    .orientation button.active {
      background: var(--primary-color);
      border-color: var(--primary-color);
      color: var(--text-primary-color, #fff);
    }
    .hint .loading {
      font-style: italic;
    }
    .toolbar button.icon {
      font-size: 18px;
      min-width: 32px;
      border: 1px solid var(--divider-color);
    }
    .viewport {
      /* Contrast colours, derived from the theme so light and dark both work. */
      --block-bg: var(--card-background-color, var(--primary-background-color));
      --block-border: color-mix(in srgb, var(--primary-text-color) 35%, transparent);
      --canvas-bg: color-mix(in srgb, var(--primary-text-color) 4%, var(--primary-background-color));
      --group-color: var(--accent-color, #ff9800);
      position: relative;
      overflow: hidden;
      /* Window height minus header, tabs, card header, hint and search. */
      height: calc(100vh - 365px);
      min-height: 360px;
      margin: 8px -16px 0;
      border-top: 1px solid var(--divider-color);
      touch-action: none;
      cursor: grab;
      background-color: var(--canvas-bg);
      background-image: radial-gradient(
        color-mix(in srgb, var(--primary-text-color) 18%, transparent) 1px,
        transparent 1px
      );
      background-size: 20px 20px;
    }
    /* A phone: the diagram takes the height left over (see :host([narrow])). */
    .narrow .viewport {
      flex: 1 1 0;
      height: auto;
      min-height: 200px;
    }
    .canvas {
      position: absolute;
      left: 0;
      top: 0;
      transform-origin: 0 0;
    }
    .edges {
      position: absolute;
      left: 0;
      top: 0;
      overflow: visible;
      pointer-events: none;
    }
    .block {
      position: absolute;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 6px 4px 6px 12px;
      border-radius: 10px;
      border: 1px solid var(--block-border);
      background: var(--block-bg);
      color: var(--primary-text-color);
      font-size: 14px;
      text-align: left;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
    }
    .block-text {
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-self: stretch;
      flex: 1;
      min-width: 0;
      gap: 2px;
    }
    .block .node-name {
      flex: none;
      white-space: normal;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      line-height: 1.25;
      font-size: 14px;
      font-weight: 500;
    }
    .block .sub {
      font-size: 13px;
      color: var(--secondary-text-color);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .block.device {
      cursor: grab;
      border-left: 5px solid var(--primary-color);
      background: color-mix(in srgb, var(--primary-color) 10%, var(--block-bg));
    }
    .block.device.selected {
      border-color: var(--primary-color);
      background: color-mix(in srgb, var(--primary-color) 25%, var(--block-bg));
    }
    .block.home {
      border: 2px solid var(--primary-text-color);
      font-size: 15px;
    }
    .block.home .mdi {
      color: var(--primary-text-color);
    }
    .block.source {
      border: 1px solid var(--source-color);
      border-left: 5px solid var(--source-color);
      background: color-mix(in srgb, var(--source-color) 14%, var(--block-bg));
      padding-right: 10px;
      cursor: pointer;
      font: inherit;
      font-size: 14px;
      justify-content: flex-start;
    }
    .block.placeholder {
      border: 2px dashed var(--source-color);
      background: color-mix(in srgb, var(--source-color) 8%, transparent);
      box-shadow: none;
    }
    .block.placeholder .node-name {
      color: var(--source-color);
    }
    /* A placed solar below its device: the source's colour, dragged to move it. */
    .block.solar {
      cursor: grab;
      border: 1px solid var(--source-color);
      border-left: 5px solid var(--source-color);
      background: color-mix(in srgb, var(--source-color) 14%, var(--block-bg));
    }
    .block.solar .mdi,
    .solar-block .mdi,
    .free-strip-solar .mdi {
      color: var(--energy-solar-color, #ff9800);
    }
    .solar-block {
      display: flex;
      align-items: center;
      gap: 8px;
      border-left: 4px solid var(--energy-solar-color, #ff9800);
    }
    /* The text takes the line; the button goes below it in a narrow column. */
    .solar-block {
      flex-wrap: wrap;
    }
    .solar-block .candidate-text {
      flex: 1 1 10em;
    }
    .solar-block .solar-pick {
      margin-left: auto;
      flex: none;
    }
    .solar-howto {
      margin: 8px 0;
    }
    .solar-where {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .solar-where .mdi {
      color: var(--energy-solar-color, #ff9800);
    }
    .solar-howto summary {
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .solar-howto .mdi {
      color: var(--energy-solar-color, #ff9800);
    }
    .block.untracked {
      border: 2px dashed var(--block-border);
      background: transparent;
      box-shadow: none;
    }
    .block.untracked .node-name {
      font-style: italic;
      font-weight: 400;
      color: var(--secondary-text-color);
    }
    /* The untracked block and Home open the menu that makes a rest device. */
    .block.has-menu {
      cursor: pointer;
    }
    .block.untracked.has-menu:hover {
      border-color: var(--primary-color);
    }
    .block.has-menu:focus-visible {
      outline: 2px solid var(--primary-color);
      outline-offset: 2px;
    }
    /* A rest device is not dragged: it moves with its parent. */
    .block.device.rest {
      cursor: pointer;
    }
    .block .rest-mark {
      color: var(--primary-color);
    }
    .block .toggle {
      width: auto;
      padding: 2px 4px;
      color: var(--primary-text-color);
    }
    .dragging .block.device:not(.can-drop):not(.dragged),
    .dragging .block.group:not(.can-drop):not(.dragged),
    .dragging .block.home:not(.can-drop) {
      opacity: 0.45;
    }
    /* Groups: dashed in the group colour; a frame around an expanded one. */
    .block.group {
      cursor: grab;
      border: 2px dashed var(--group-color);
      background: color-mix(in srgb, var(--group-color) 10%, var(--block-bg));
    }
    .block.group.header {
      box-shadow: none;
    }
    .frame {
      position: absolute;
      box-sizing: border-box;
      border: 2px dashed var(--group-color);
      border-radius: 14px;
      background: color-mix(in srgb, var(--group-color) 5%, transparent);
    }
    .frame.can-drop {
      border-color: var(--primary-color);
    }
    .frame.drop {
      border-style: solid;
      border-color: var(--primary-color);
      background: color-mix(in srgb, var(--primary-color) 12%, transparent);
    }
    .block.multi {
      outline: 3px solid var(--group-color);
      outline-offset: 3px;
    }
    .select-mode.active {
      background: var(--primary-color);
      border-color: var(--primary-color);
      color: var(--text-primary-color, #fff);
    }
    .block.can-drop {
      outline: 2px dashed var(--primary-color);
      outline-offset: 3px;
    }
    .block.drop {
      outline: 3px solid var(--primary-color);
      outline-offset: 3px;
      background: color-mix(in srgb, var(--primary-color) 35%, var(--block-bg));
    }
    .block.dragged {
      opacity: 0.35;
      border-style: dashed;
    }
    .block.has-error {
      border-color: var(--error-color);
    }
    .block.dim {
      opacity: 0.35;
    }
    .block.match {
      outline: 2px solid var(--primary-color);
      outline-offset: 3px;
    }
    .block.match.current {
      outline-width: 4px;
    }
    .find {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 8px;
    }
    .find input {
      flex: 0 1 260px;
      min-width: 0;
    }
    .narrow .find input {
      flex: 1 1 auto;
      margin: 0;
    }
    .find .tools-toggle.active,
    .find .help-toggle.active {
      background: var(--primary-color);
      border-color: var(--primary-color);
      color: var(--text-primary-color, #fff);
    }
    .find .help-toggle {
      border: 1px solid var(--divider-color);
      min-width: 32px;
      align-self: stretch;
    }
    .find .tools-toggle {
      white-space: nowrap;
      align-self: stretch;
    }
    .find-count {
      color: var(--secondary-text-color);
      font-size: 13px;
    }
    /* Sticks to the bottom of the panel, next to (not under) the sidebar. */
    .footer {
      position: sticky;
      bottom: 0;
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
      padding: 12px 16px;
      /* In the companion app the page runs under the phone's navigation bar; Home
         Assistant sets this inset to its height there and to 0 in a browser. */
      padding-bottom: calc(12px + var(--safe-area-inset-bottom, 0px));
      background: var(--card-background-color, var(--primary-background-color));
      border-top: 1px solid var(--divider-color);
      z-index: 2;
    }
    .footer {
      flex-wrap: wrap;
    }
    .footer .count,
    .footer .selection {
      flex: 1;
    }
    /* The count stays on screen: on a phone the buttons wrap below it. */
    .footer .selection {
      display: flex;
      flex: 1 1 auto;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    /* Why Group is disabled, visible without hovering (touch). */
    .footer .group-hint {
      flex-basis: 100%;
      color: var(--secondary-text-color);
      font-size: 13px;
    }
    /* A phone: compact, so the draft bar usually fits on one line. The panel
       already ends above the navigation bar (see :host([narrow])). */
    :host([narrow]) .footer {
      gap: 6px;
      padding: 8px;
    }
    :host([narrow]) .footer button {
      padding: 6px 10px;
    }
    :host([narrow]) .footer .count {
      font-size: 14px;
    }
    /* On a phone «Undo change» is its icon (the label stays for screen readers). */
    :host([narrow]) .undo-change .label {
      display: none;
    }
    .footer .blocked {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      color: var(--error-color);
    }
    .kept-note {
      display: flex;
      align-items: flex-start;
      gap: 6px;
      color: var(--secondary-text-color);
    }
    .kept-note .mdi {
      flex: none;
      width: 18px;
      height: 18px;
      color: var(--warning-color, #ffa600);
    }
    ul.issues button.link {
      margin-left: 4px;
    }
    dialog label {
      display: block;
      margin-top: 12px;
    }
    .rejected {
      color: var(--error-color);
      overflow-wrap: anywhere;
    }
    dialog {
      box-sizing: border-box;
      border: none;
      border-radius: 16px;
      padding: 20px;
      width: min(480px, calc(100vw - 32px));
      max-height: calc(100vh - 64px);
      background: var(--card-background-color, var(--primary-background-color));
      color: var(--primary-text-color);
    }
    dialog::backdrop {
      background: rgba(0, 0, 0, 0.4);
    }
    dialog .card {
      border: none;
      padding: 0;
    }
    .dialog-actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 16px;
    }
    .column-actions {
      flex-direction: column;
      align-items: stretch;
    }
    .sum-add {
      margin-top: 8px;
    }
    /* The reason a sensor cannot be summed may be long: it wraps. */
    .sum-member .candidate-text .sub {
      white-space: normal;
    }
    .targets {
      max-height: 50vh;
      overflow: auto;
      margin-top: 12px;
    }
    .targets button {
      width: 100%;
      text-align: left;
      margin-bottom: 4px;
      color: var(--primary-text-color);
    }
    .diff li,
    .issues li {
      padding: 2px 0;
    }
    .diff {
      margin: 12px 0;
      padding-left: 18px;
      list-style: disc;
    }
    /* Only a message: taps go through to the buttons below it. */
    .toast {
      position: fixed;
      left: 50%;
      bottom: calc(16px + var(--safe-area-inset-bottom, 0px));
      transform: translateX(-50%);
      box-sizing: border-box;
      width: max-content;
      max-width: calc(100vw - 32px);
      padding: 10px 16px;
      border-radius: 8px;
      background: var(--primary-text-color);
      color: var(--primary-background-color);
      z-index: 3;
      pointer-events: none;
    }
    /* Above the footer, whose measured height includes the navigation bar. */
    .toast.over-footer {
      bottom: calc(var(--efm-footer-height, 0px) + 12px);
    }
    /* On a phone the footer ends above the navigation bar, which the toast,
       fixed to the screen, has to add. */
    :host([narrow]) .toast.over-footer {
      bottom: calc(var(--efm-footer-height, 0px) + var(--safe-area-inset-bottom, 0px) + 12px);
    }
  `;
}

if (!customElements.get(PANEL_TAG)) {
  customElements.define(PANEL_TAG, EnergyFlowMapperPanel);
}

declare global {
  interface HTMLElementTagNameMap {
    [PANEL_TAG]: EnergyFlowMapperPanel;
  }
}
