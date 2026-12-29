// Types of the Home Assistant frontend (minimal subset) and of the
// energy_flow_mapper WebSocket API.

export interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown> & {
    friendly_name?: string;
    unit_of_measurement?: string;
  };
}

/** An entry of Home Assistant's entity registry, as the frontend has it (minimal subset). */
export interface EntityRegistryDisplayEntry {
  entity_id: string;
  device_id?: string | null;
}

export interface DeviceRegistryDisplayEntry {
  name?: string | null;
  name_by_user?: string | null;
  model?: string | null;
}

export interface HomeAssistant {
  states: Record<string, HassEntity>;
  /** The entity registry; missing in old frontends and in tests. */
  entities?: Record<string, EntityRegistryDisplayEntry>;
  /** The device registry; missing in old frontends and in tests. */
  devices?: Record<string, DeviceRegistryDisplayEntry>;
  locale: {
    language: string;
    /** Number format of the user profile, e.g. "language" or "quote_decimal". */
    number_format?: string;
  };
  /** Unit system of the instance; `volume` is "L" or "gal". */
  config?: { unit_system?: { volume?: string }; time_zone?: string };
  callWS<T>(msg: { type: string; [key: string]: unknown }): Promise<T>;
  /** Home Assistant's own translations (for its energy check messages). */
  localize?(key: string, values?: Record<string, unknown>): string;
  loadBackendTranslation?(category: string, integration?: string): Promise<unknown>;
}

/**
 * The device lists of the energy dashboard, one tab each. Gas devices exist
 * from Home Assistant 2026.12 on (`Snapshot.gas_devices_supported`).
 */
export type DeviceKind = "electricity" | "water" | "gas";

/** The tabs: one per device list; before HA 2026.12 the gas tab has only sources. */
export type Tab = DeviceKind;

/** An entry of `device_consumption(_water, _gas)`; unknown fields are kept as they are. */
export interface Device {
  stat_consumption: string;
  stat_rate?: string;
  name?: string;
  included_in_stat?: string;
  [key: string]: unknown;
}

/** An entry of `energy_sources` (only the fields the panel shows). */
export interface Source {
  type: "grid" | "solar" | "battery" | "gas" | "water" | string;
  stat_energy_from?: string | null;
  stat_energy_to?: string | null;
  name?: string;
  [key: string]: unknown;
}

/** A purely visual group of devices below one real parent (mirrors groups.py). */
export interface Group {
  /** uuid4 hex, made by the panel. */
  id: string;
  name: string;
  /** Real parent statistic; null = Home. */
  parent: string | null;
  /** Enclosing group id; null = top level of its parent. */
  group: string | null;
  /** Device statistics directly in this group. */
  members: string[];
}

/** The groups of each device list. */
export type Groups = Partial<Record<DeviceKind, Group[]>>;

export interface Prefs {
  energy_sources: Source[];
  device_consumption: Device[];
  device_consumption_water: Device[];
  /** Gas devices (Home Assistant 2026.12 and newer; missing before). */
  device_consumption_gas?: Device[];
}

/** Metadata of a statistic, from `energy_flow_mapper/get`. */
export interface StatInfo {
  stat: string;
  entity_id: string | null;
  name: string | null;
  /** Name of an individual device as Home Assistant's energy dashboard shows it. */
  energy_name?: string | null;
  /** The name with the entity part, for devices that share a name (HA 2026.11.2+). */
  energy_entity_name?: string | null;
  unit: string | null;
  device_class: string | null;
  device_id: string | null;
  device_name: string | null;
  area_id: string | null;
  area_name: string | null;
  floor_id: string | null;
  floor_name: string | null;
  /** The entity belongs to a helper created by Energy Flow Mapper. */
  created_helper?: boolean;
  /** The meter falls back to 0 every day (hourly statistics or a daily utility meter). */
  daily_reset?: boolean;
  /** What the statistic comes from: a kind of helper, an external statistic, or a device's sensor (null). */
  stat_type?: StatType | null;
}

/** The kinds of helpers the panel marks, and external statistics. */
export type StatType = "integral" | "group" | "template" | "utility_meter" | "helper" | "external";

/** A meter that is not used yet; `power` is a suggested stat_rate (power or flow). */
export interface Candidate extends StatInfo {
  power: string | null;
  /** An external statistic (no entity), e.g. from an energy supplier portal. */
  external?: boolean;
  /** The meter of the settings that holds this one as an input (innermost), if any. */
  contained_in?: string | null;
}

export type IssueCode =
  | "cycle"
  | "self_parent"
  | "duplicate"
  | "missing_parent"
  | "source_and_device"
  | "duplicate_source"
  | "statistic_missing"
  | "not_energy_unit"
  | "not_water_unit"
  | "not_gas_unit"
  | "children_exceed_parent"
  | "devices_exceed_home"
  | "counted_twice";

export interface Issue {
  code: IssueCode;
  severity: "error" | "warning";
  stat: string;
  details: Record<string, unknown>;
  /** The tab the issue belongs to. */
  kind?: Tab;
  /** In a check: the settings had this issue before the draft (it does not block saving). */
  existing?: boolean;
}

/** A message of Home Assistant's own energy check, attached to a block. */
export interface HaIssue {
  stat: string;
  kind: Tab;
  type: string;
  placeholders: Record<string, string> | null;
  /** Affected entities with HA's detail (state, unit, ...). */
  entities: [string, unknown][];
}

/** "`stat` is included in `parent`", from Home Assistant's child devices. */
export interface ChildPair {
  kind: DeviceKind;
  stat: string;
  parent: string;
}

/** The hints the panel shows at the blocks (computed in the backend's `hints.py`). */
export type HintCode =
  | "returned_energy"
  | "daily_in_sum"
  | "power_available"
  | "gross_off"
  | "gross_unknown"
  | "solar_term_short"
  | "solar_term_high"
  | "solar_above"
  // The panel's own hints of rest devices.
  | "rest_problem"
  | "rest_power_lost"
  | "rest_removed_outside"
  | "rest_power_unused"
  | "rest_sync_failed";

/**
 * A hint at a block. `data` by code: `returned_energy` {entity_id, disabled};
 * `daily_in_sum` {entry_id, members, daily}; `power_available` {entity_id}
 * and, for a source, `role` (a grid and the home meter may share a statistic).
 * The safety net of the gross meters of the solar setup: `gross_off`
 * {direction, hour, method, change_kwh, power_kwh?, input?, cause?};
 * `gross_unknown` {hour, minutes, input?}; at the solar source,
 * `solar_term_short` / `solar_term_high` {role, entity_id, day, term_kwh,
 * source_kwh}. The panel's own: `rest_problem` {problem, parent} and
 * `rest_power_lost` {parent} and `rest_power_unused` {power} at a rest device; `rest_removed_outside` {rest} at Home;
 * `rest_sync_failed` {rest} at
 * the rest device, or at Home when it is not in the draft.
 */
export interface Hint {
  code: HintCode | string;
  stat: string;
  kind: Tab;
  data: Record<string, unknown>;
}

/**
 * A dismissed hint; `role` only for a hint whose `data` names one. A
 * safety-net hint is dismissed for its event only: `hour` (`gross_off`,
 * `gross_unknown`) or `day` (`solar_term_short` / `_high`).
 */
export interface DismissedHint {
  code: string;
  kind: Tab;
  stat: string;
  role?: string;
  hour?: string;
  day?: string;
}

/** The ways "Solar feeds in here" builds a gross meter. */
export type SolarMethod = "em" | "plug" | "net" | "power";

/** The helpers the setup creates; they are named per role. */
export type SolarRole = "solar_power" | "solar_energy" | "power" | "energy";

/** Whether a method is offered and verified, and why (a reason key). */
export interface SolarMethodStatus {
  method: SolarMethod;
  offered: boolean;
  verified: boolean;
  reason: string | null;
}

/** A sensor to pick; a disabled one is shown, never enabled by the setup. */
export interface SolarCandidate {
  entity: string;
  disabled: boolean;
}

/** Where a power sensor of the setup comes from. */
export type SolarPowerFrom = "draft" | "saved" | "paired";

/** What "Solar feeds in here" would create (`solar_setup_preview`). */
export interface SolarPreview {
  /** The chosen method (the suggested one unless asked for another), or none. */
  method: SolarMethod | null;
  suggested: SolarMethod | null;
  /** The device rule behind the suggestion (`rule_*`), or null. */
  rule: string | null;
  methods: SolarMethodStatus[];
  drawn: string;
  returned: string | null;
  invert: boolean;
  drawn_candidates: SolarCandidate[];
  returned_candidates: SolarCandidate[];
  power: {
    circuit: string | null;
    solar: string | null;
    signed: boolean;
    circuit_from: SolarPowerFrom | null;
    solar_from: SolarPowerFrom | null;
  };
  /** The powers now, as the templates read them (circuit already turned around). */
  live: { circuit_w: number | null; solar_w: number | null; gross_w: number | null };
  /** What the statistics show, per input. */
  evidence: Record<string, StatsEvidence>;
  /** Where the solar energy of EM, Plug and Net comes from. */
  solar_term: { kind: "integral" | "counter" | null; reuse: string | null };
  /** The helpers create makes, in order. */
  helpers: { role: SolarRole; name_default: string }[];
  /** kWh added to the gross energy so it starts above 0 (0: none). */
  offset: number;
  /** Why EM, Plug or Net create no gross power although both powers exist (a reason key). */
  power_reason?: string | null;
  /** Why the setup cannot be done (an error key), or null. */
  blocked: string | null;
  blocked_entity: string | null;
  /** The meters above the circuit that miss this solar too, the nearest first. */
  above?: SolarAbove[];
}

/**
 * A meter above the circuit that does not surely count the solar
 * (`solar_above.Row`), with the plan to replace it by a gross meter.
 */
export interface SolarAbove {
  stat: string;
  /** Whether the solar must be added: it must, it seems not, or not known. */
  verdict: "needs" | "counts" | "unclear";
  /** What that rests on: `fed_in`, `children`, `device`, `gross`, `mismatch`, `dark` or `unknown`. */
  why: string;
  /** Other solars below it that it does not count either. */
  also: string[];
  /** Whether it is ticked from the start: sure, with a method that fits. */
  preselect: boolean;
  /** Whether its power is known to go below 0 when it feeds in. */
  signed?: boolean;
  /** Whether it is a gross meter this integration made for another solar. */
  gross?: boolean;
  /** What the devices below it use now (W), and whether every one has a value. */
  used_w: number | null;
  used_all: boolean;
  /** Its own plan, or null when it cannot be planned (`blocked`). */
  plan: SolarPreview | null;
  blocked: string | null;
  blocked_entity: string | null;
}

/** What a recorded rest device is doing (`untracked_meter.rest_status`). */
export interface RestEntry {
  /** The parent's statistic, or "home". */
  parent: string;
  /** The entity of its power helper, if it has one. */
  power: string | null;
  /** A saved power helper that is no longer the device's power sensor (changed outside; switched off). */
  power_unused?: boolean;
  /**
   * `not_counting`, `pending`, `id_taken` (made again, but another entity has its entity ID) or why the
   * energy cannot be counted; null = all fine.
   */
  problem: string | null;
}

/**
 * The recorded rest devices by statistic: those in the settings, and under
 * `removed_outside` the statistics of those that are not; `unsaved` names
 * those of them no saved setting has held yet (a draft's: no hint).
 */
export interface RestStatus {
  removed_outside: string[];
  unsaved?: string[];
  [stat: string]: RestEntry | string[] | undefined;
}

export interface Snapshot {
  prefs: Prefs;
  hash: string;
  stats: Record<string, StatInfo>;
  candidates: Candidate[];
  /** Water meters that are not used yet. */
  water_candidates: Candidate[];
  /** Gas meters that are not used yet. */
  gas_candidates?: Candidate[];
  /** Power sensors without an energy meter. */
  power_candidates: StatInfo[];
  /** Flow sensors without a water meter. */
  flow_candidates?: StatInfo[];
  /** Flow sensors without a gas meter (no gallons). */
  gas_flow_candidates?: StatInfo[];
  /** Whether Home Assistant has gas devices (2026.12 and newer). */
  gas_devices_supported?: boolean;
  /**
   * Whether Home Assistant adds the entity part to devices with the same name
   * only where it tells them apart (2026.12 and newer, `ambiguousDevices`).
   */
  entity_part_when_distinct?: boolean;
  issues: Issue[];
  /** The rest devices (untracked consumption as a device); electricity only. */
  rest?: RestStatus;
  /** Whether Home Assistant knows the home meter (2026.11 and newer). */
  home_supported?: boolean;
  /** Home Assistant's own check of the saved energy settings. */
  ha_issues?: HaIssue[];
  /** Child device suggestions and the ignored ones. */
  child_pairs?: ChildPair[];
  ignored_suggestions?: ChildPair[];
  /** The groups of devices (display only, not part of the energy settings). */
  groups?: Groups;
  /** Hints at blocks, and the ones an admin dismissed. */
  hints?: Hint[];
  dismissed_hints?: DismissedHint[];
  /** Per meter (devices, sources, free meters), what it counts with a plus sign. */
  inputs?: Record<string, string[]>;
  /**
   * The meters (as `inputs`) that are a solar or part of one ("solar"), or
   * hold one ("holder"), judged on the saved settings as `create_sum_meter` does.
   */
  solar_holds?: Record<string, "solar" | "holder">;
  /** Where the user placed each solar (solar statistic → meter), the solar block. */
  solar_places?: Record<string, string>;
  /** The solar sources each meter (as `inputs`) counts; only meters that count one. */
  solar_counted?: Record<string, string[]>;
  /** Energy Flow Mapper has written the settings before (it has backups): no fresh installation. */
  used?: boolean;
}

/** Device changes name their list; without `kind` they change electricity. */
export type Change =
  | {
      type: "add";
      stat: string;
      parent?: string | null;
      name?: string | null;
      stat_rate?: string | null;
      kind?: DeviceKind;
    }
  | { type: "move"; stat: string; parent: string | null; kind?: DeviceKind }
  | { type: "rename"; stat: string; name: string | null; kind?: DeviceKind }
  | { type: "set_rate"; stat: string; stat_rate: string | null; kind?: DeviceKind }
  | { type: "remove"; stat: string; kind?: DeviceKind }
  | {
      type: "assign_source";
      role: AssignRole;
      stat: string;
      stat_to?: string;
      /** Grid, water or gas meter to replace; without it, the first grid
       * connection is used, and a water or gas meter is added. */
      replace?: string | null;
    }
  /** Remove a statistic from the sources; with `role` only from a source of
   * that role (the home meter may share the grid import's statistic). */
  | { type: "unassign_source"; stat: string; role?: UnassignRole }
  /**
   * Set or clear the power sensor of a source (addressed like
   * `unassign_source`, `role` required). Grid and battery take `power_config`
   * (exactly one of the three shapes; HA derives `stat_rate`), the others a
   * plain `stat_rate`.
   */
  | {
      type: "set_source_rate";
      stat: string;
      role: UnassignRole;
      stat_rate?: string | null;
      power_config?: PowerConfig | null;
    }
  /** Turn an electricity device into the home meter (HA 2026.11 and newer). */
  | { type: "use_as_home_meter"; stat: string }
  | {
      type: "create_group";
      id: string;
      name: string;
      parent: string | null;
      /** Enclosing group; without it the group is at the top level of its parent. */
      group?: string | null;
      members: string[];
      /** Existing groups that move into the new one. */
      groups: string[];
      kind?: DeviceKind;
    }
  | { type: "rename_group"; id: string; name: string; kind?: DeviceKind }
  /** Put a device (`stat`) or a group (`group_id`) into a group, or out of it (null). */
  | { type: "set_group"; stat?: string; group_id?: string; group: string | null; kind?: DeviceKind }
  | { type: "dissolve_group"; id: string; kind?: DeviceKind }
  | { type: "move_group"; id: string; parent: string | null; group?: string | null; kind?: DeviceKind };

/** Source roles a free sensor can be assigned to. */
export type AssignRole = "import" | "export" | "production" | "battery" | "water" | "gas" | "home";

/** HA's `power_config` of a grid or battery: exactly one of these shapes. */
export type PowerConfig =
  | { stat_rate: string }
  | { stat_rate_inverted: string }
  | { stat_rate_from: string; stat_rate_to: string };

/** The role of one source statistic, as `SOURCE_ROLES` in hierarchy.py names it. */
export type UnassignRole = "import" | "export" | "production" | "discharge" | "charge" | "gas" | "water" | "home";

export interface DiffEntry {
  type:
    | "added"
    | "removed"
    | "moved"
    | "renamed"
    | "rate"
    | "source_added"
    | "source_removed"
    | "source_rate"
    | "group_created"
    | "group_renamed"
    | "group_dissolved"
    | "group_changed";
  stat: string;
  /** Group entries: the group id, its name and the number of devices in it. */
  id?: string;
  name?: string;
  count?: number;
  role?: string;
  parent?: string | null;
  from?: string | null;
  to?: string | null;
  /** The device list of a device entry. */
  kind?: DeviceKind;
}

export interface ValidateResult {
  valid: boolean;
  issues: Issue[];
  /** Home Assistant's own (English) message when its schemas reject the draft. */
  rejected?: string | null;
  diff: DiffEntry[];
}

export interface SaveResult {
  hash: string;
  backup_id: string | null;
  /**
   * After a real write: the rest devices whose helpers could not be brought in
   * line with the settings. Missing when nothing was written (read it as []).
   */
  rest_failed?: string[];
}

/** File written by `energy_flow_mapper/export`; only `data` is imported. */
export interface ExportDocument {
  format: string;
  version: number;
  exported: string;
  source: "current" | "backup";
  backup?: { id: string; created: string; user_name: string | null; summary: Record<string, number> };
  data: Record<string, unknown[]>;
}

/** Answer of `energy_flow_mapper/import_check`. */
export interface ImportCheckResult extends ValidateResult {
  /** False when the file holds the current settings already. */
  changed: boolean;
}

export interface BackupEntry {
  id: string;
  created: string;
  user_id: string | null;
  user_name: string | null;
  summary: Record<string, number>;
}

/** Error thrown by `callWS`, with the translation of the integration. */
export interface WSError {
  code?: string;
  message?: string;
  translation_key?: string;
  translation_placeholders?: Record<string, unknown> | null;
}

/** "now" shows live power; the others energy in a period. */
export type Period = "now" | "today" | "week" | "month";

/** How the diagram runs: top-down (horizontal) or left to right (vertical). */
export type Orientation = "horizontal" | "vertical";

/**
 * Result of `energy_flow_mapper/energy`; values in kWh, water in
 * `water_unit`, gas meters with a volume unit in `gas_unit`.
 */
export interface EnergyResult {
  period: Exclude<Period, "now">;
  start: string;
  end: string;
  energy: Record<string, number | null>;
  /** "L" or "gal". */
  water_unit: string;
  /** "m³" or "ft³": gas meters (sources and devices) with a volume unit; gas in an energy unit is in kWh. */
  gas_unit?: string;
  untracked: Record<string, number | null>;
  issues: Issue[];
  /** Home consumption of the electricity tree; missing for water. */
  home?: HomeResult;
}

/** What the whole home used in a period, and what no top-level device covers. */
export interface HomeResult {
  value: number | null;
  basis: "measured" | "calculated" | null;
  /** The meter whose data is not recent enough; then there is no value. */
  stale: string | null;
  untracked: number | null;
}

/** Why a statistic is (or is not known to be) periodic. */
export type EvidenceReason = "utility_meter" | "last_reset" | "drops" | "no_data";

/**
 * What the statistics of one sensor show (`daily_check`). `periodic` is null
 * when unknown; `certain` for a utility meter with a cycle or a changing
 * `last_reset`. `drops` are the resets found, with times in ISO form.
 */
export interface StatsEvidence {
  periodic: boolean | null;
  certain: boolean;
  reason: EvidenceReason | null;
  drops: { at: string; before: number; after: number }[];
  went_negative: boolean;
  /** Hourly points: the last state of each hour, or the mean power. */
  series: [string, number][];
}

/** Result of `energy_flow_mapper/daily_check`; `unknown` when the recorder failed. */
export interface DailyCheckResult {
  evidence: Record<string, StatsEvidence>;
  unknown: boolean;
}
