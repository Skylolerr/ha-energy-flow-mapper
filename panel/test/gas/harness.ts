// Helpers for the gas tests (from the bug test of 0.12.0); a copy of panel.test.ts helpers.
import { afterEach, beforeEach, vi } from "vitest";

import { EnergyFlowMapperPanel, PANEL_TAG } from "../../src/energy-flow-mapper-panel";
import type {

  Change,
  HassEntity,
  HomeAssistant,
  Snapshot,
  StatInfo,

} from "../../src/types";


export function info(stat: string, name: string | null, extra: Partial<StatInfo> = {}): StatInfo {
  return {
    stat,
    entity_id: stat,
    name,
    unit: "kWh",
    device_class: "energy",
    device_id: null,
    device_name: null,
    area_id: null,
    area_name: null,
    floor_id: null,
    floor_name: null,
    ...extra,
  };
}

export function snapshot(): Snapshot {
  return {
    prefs: {
      energy_sources: [
        { type: "grid", stat_energy_from: "sensor.import", stat_energy_to: "sensor.export" },
      ],
      device_consumption: [
        { stat_consumption: "sensor.server", stat_rate: "sensor.server_power" },
        {
          stat_consumption: "sensor.sonos",
          stat_rate: "sensor.sonos_power",
          included_in_stat: "sensor.server",
        },
        { stat_consumption: "sensor.tv", name: "TV" },
      ],
      device_consumption_water: [],
    },
    hash: "hash-1",
    stats: {
      "sensor.server": info("sensor.server", "Server & co", { area_name: "Office" }),
      "sensor.sonos": info("sensor.sonos", "Sonos amp"),
      "sensor.tv": info("sensor.tv", "TV backlight"),
      "sensor.import": info("sensor.import", "Grid import"),
      "sensor.export": info("sensor.export", "Grid export"),
    },
    candidates: [
      {
        ...info("sensor.printer", "3D printer", { area_name: "Office", device_name: "Plug" }),
        power: "sensor.printer_power",
      },
      { ...info("sensor.attic", "Attic"), power: null },
      { ...info("portal:import", "Portal import", { entity_id: null }), power: null, external: true },
    ],
    water_candidates: [
      {
        ...info("sensor.tap", "Garden tap", { unit: "L", device_class: "water" }),
        power: "sensor.tap_flow",
      },
    ],
    power_candidates: [info("sensor.ups_power", "UPS power", { unit: "W", device_class: "power" })],
    issues: [],
  };
}

export function entity(entity_id: string, state: string, unit = "W"): HassEntity {
  return { entity_id, state, attributes: { unit_of_measurement: unit } };
}

export interface Mock {
  hass: HomeAssistant;
  calls: { type: string; [key: string]: unknown }[];
  responses: Record<string, unknown>;
}

export function mockHass(language = "en"): Mock {
  const mock: Mock = {
    calls: [],
    responses: {
      "energy_flow_mapper/get": snapshot(),
      // One diff entry per change is close enough for the panel.
      "energy_flow_mapper/validate": (msg: { changes: Change[] }) => ({
        valid: true,
        issues: [],
        diff: msg.changes.map((c) => ({ type: "moved", stat: (c as { stat?: string }).stat ?? "" })),
      }),
      "energy_flow_mapper/save": { hash: "hash-2", backup_id: "b2" },
      "energy_flow_mapper/backups": { backups: [] },
      "energy_flow_mapper/restore": { hash: "hash-3", backup_id: "b3" },
      // Every member checked, none periodic.
      "energy_flow_mapper/daily_check": (msg: { stats: string[] }) => ({
        unknown: false,
        evidence: Object.fromEntries(
          msg.stats.map((stat) => [
            stat,
            { periodic: false, certain: false, reason: null, drops: [], went_negative: false, series: [] },
          ]),
        ),
      }),
    },
    hass: undefined as unknown as HomeAssistant,
  };
  mock.hass = {
    locale: { language },
    states: {
      "sensor.server_power": entity("sensor.server_power", "50"),
      "sensor.sonos_power": entity("sensor.sonos_power", "10"),
    },
    callWS: vi.fn(async (msg: { type: string }) => {
      mock.calls.push(msg);
      const entry = mock.responses[msg.type];
      const response = typeof entry === "function" ? entry(msg) : entry;
      if (response instanceof Error || (response as { translation_key?: string })?.translation_key) {
        throw response;
      }
      return response instanceof Promise ? response : structuredClone(response);
    }) as unknown as HomeAssistant["callWS"],
  };
  return mock;
}

export async function settle(el: EnergyFlowMapperPanel): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await el.updateComplete;
  }
}

export async function mount(mock: Mock, narrow = false): Promise<EnergyFlowMapperPanel> {
  const el = document.createElement(PANEL_TAG);
  el.narrow = narrow;
  el.hass = mock.hass;
  document.body.append(el);
  await settle(el);
  return el;
}

export function root(el: EnergyFlowMapperPanel): ShadowRoot {
  return el.shadowRoot!;
}

export function text(el: EnergyFlowMapperPanel): string {
  return root(el).textContent!.replace(/\s+/g, " ");
}

export function node(el: EnergyFlowMapperPanel, stat: string): HTMLElement {
  return root(el).querySelector<HTMLElement>(`.node[data-stat="${stat}"]`)!;
}

export function buttonWith(el: EnergyFlowMapperPanel, label: string): HTMLButtonElement {
  const button = [...root(el).querySelectorAll("button")].find((b) =>
    b.textContent!.includes(label),
  );
  if (!button) {
    throw new Error(`No button "${label}"`);
  }
  return button;
}

export function lastCall(mock: Mock, type: string) {
  return [...mock.calls].reverse().find((call) => call.type === type);
}

export function drag(source: HTMLElement, target: HTMLElement): void {
  const dataTransfer = { setData: vi.fn(), effectAllowed: "" };
  source.dispatchEvent(Object.assign(new Event("dragstart", { bubbles: true }), { dataTransfer }));
  target.dispatchEvent(Object.assign(new Event("dragover", { bubbles: true, cancelable: true }), { dataTransfer }));
  target.dispatchEvent(Object.assign(new Event("drop", { bubbles: true, cancelable: true }), { dataTransfer }));
}

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  // A kept draft of one test must not reach the next.
  localStorage.clear();
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.useRealTimers();
});

export const GAS = { unit: "m³", device_class: "gas" };

/** The gas mock of panel.test.ts "gas devices (Home Assistant 2026.12)". */
export function gasMock(): Mock {
  const mock = mockHass();
  const snap = snapshot();
  snap.gas_devices_supported = true;
  snap.prefs.energy_sources.push({
    type: "gas",
    stat_energy_from: "sensor.gas_main",
    stat_rate: "sensor.main_gas_flow",
    number_energy_price: 1.2,
  });
  snap.prefs.device_consumption_gas = [
    { stat_consumption: "sensor.boiler", stat_rate: "sensor.boiler_flow" },
    { stat_consumption: "sensor.stove", stat_rate: "sensor.stove_flow", included_in_stat: "sensor.boiler" },
  ];
  snap.stats["sensor.gas_main"] = info("sensor.gas_main", "Gas main", GAS);
  snap.stats["sensor.boiler"] = info("sensor.boiler", "Boiler", GAS);
  snap.stats["sensor.stove"] = info("sensor.stove", "Stove", GAS);
  snap.gas_candidates = [{ ...info("sensor.dryer_gas", "Dryer gas", GAS), power: "sensor.dryer_flow" }];
  snap.gas_flow_candidates = [
    info("sensor.heater_flow", "Heater flow", { unit: "m³/h", device_class: "volume_flow_rate" }),
  ];
  mock.responses["energy_flow_mapper/get"] = snap;
  mock.hass.states["sensor.boiler_flow"] = entity("sensor.boiler_flow", "0.42", "m³/h");
  mock.hass.states["sensor.stove_flow"] = entity("sensor.stove_flow", "2", "L/min");
  mock.hass.states["sensor.main_gas_flow"] = entity("sensor.main_gas_flow", "0.5", "m³/h");
  return mock;
}

export async function gasTab(mock: Mock, narrow = false): Promise<EnergyFlowMapperPanel> {
  const el = await mount(mock, narrow);
  root(el).querySelector<HTMLButtonElement>('.tabs button[data-tab="gas"]')!.click();
  await settle(el);
  return el;
}

export function snap(mock: Mock): Snapshot {
  return mock.responses["energy_flow_mapper/get"] as Snapshot;
}
