// Bug hunt 0.12.0: the dashboard card with kind gas and battery directions.
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { CARD_EDITOR_TAG, CARD_TAG, CARD_VIEW_TAG, cardConfig, type CardConfig } from "../../src/card-config";
import { setViewLoader } from "../../src/card-loader";
import type { CardData, EnergyFlowMapperCardEditor, EnergyFlowMapperCardView } from "../../src/card";
import type { HomeAssistant } from "../../src/types";

interface Mock {
  hass: HomeAssistant;
  calls: Record<string, unknown>[];
}

function mockHass(answer: (msg: Record<string, unknown>) => unknown): Mock {
  const mock: Mock = { calls: [], hass: undefined as unknown as HomeAssistant };
  mock.hass = {
    locale: { language: "en" },
    states: {},
    callWS: vi.fn(async (msg: Record<string, unknown>) => {
      mock.calls.push(msg);
      const result = answer(msg);
      if ((result as { translation_key?: string })?.translation_key) {
        throw result;
      }
      return structuredClone(result);
    }) as unknown as HomeAssistant["callWS"],
  };
  return mock;
}

async function settle(el: HTMLElement & { updateComplete?: Promise<unknown> }): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await el.updateComplete;
  }
}

async function view(config: Partial<CardConfig>, mock: Mock): Promise<EnergyFlowMapperCardView> {
  const el = document.createElement(CARD_VIEW_TAG) as EnergyFlowMapperCardView;
  el.config = cardConfig({ type: `custom:${CARD_TAG}`, ...config });
  el.hass = mock.hass;
  document.body.append(el);
  await settle(el);
  return el;
}

function state(entity_id: string, value: string, unit: string) {
  return { entity_id, state: value, attributes: { unit_of_measurement: unit } };
}

const GAS: CardData = {
  kind: "gas",
  devices: [
    { stat: "sensor.boiler", name: "Boiler", parent: null, stat_rate: "sensor.boiler_flow", area: null },
    { stat: "sensor.stove", name: "Stove", parent: "sensor.boiler", stat_rate: null, area: null },
  ],
  // The backend sends each meter's unit: an external statistic has no state.
  sources: [{ type: "gas", role: "gas", stat: "octopus:gas_kwh", name: "Gas (supplier)", unit: "kWh" }],
  water_unit: "L",
  gas_unit: "m³",
};

beforeAll(async () => {
  setViewLoader(() => import("../../src/card"));
  await import("../../src/card");
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("card gas", () => {
  it("an external gas statistic in kWh (no entity state)", async () => {
    const mock = mockHass((msg) =>
      msg.period ? { ...GAS, energy: { "sensor.boiler": 3, "sensor.stove": 1, "octopus:gas_kwh": 42 }, issues: [] } : GAS,
    );
    mock.hass.states["sensor.boiler"] = state("sensor.boiler", "100", "m³");
    mock.hass.states["sensor.stove"] = state("sensor.stove", "100", "m³");
    const el = await view({ kind: "gas", period: "month" }, mock);
    const source = el.shadowRoot!.querySelector('.block.source[data-role="gas"]')!.textContent!.replace(/\s+/g, " ");
    // The panel reads the statistic's unit (kWh); the card has only hass.states.
    expect(source).toContain("42 kWh");
  });

  it("an external gas device statistic in kWh", async () => {
    const data: CardData = {
      ...GAS,
      devices: [{ stat: "portal:boiler_kwh", name: "Boiler", parent: null, stat_rate: null, area: null, unit: "kWh" }],
      sources: [],
    };
    const mock = mockHass((msg) => (msg.period ? { ...data, energy: { "portal:boiler_kwh": 30 }, issues: [] } : data));
    const el = await view({ kind: "gas", period: "month" }, mock);
    const block = el.shadowRoot!.querySelector('.block.device[data-stat="portal:boiler_kwh"]')!.textContent!.replace(/\s+/g, " ");
    expect(block).toContain("30 kWh");
  });

  it("an external kWh child below an m³ device gives an untracked value of m³ minus kWh", async () => {
    const data: CardData = {
      ...GAS,
      devices: [
        { stat: "sensor.boiler", name: "Boiler", parent: null, stat_rate: null, area: null },
        { stat: "portal:hob_kwh", name: "Hob", parent: "sensor.boiler", stat_rate: null, area: null, unit: "kWh" },
      ],
      sources: [],
    };
    const mock = mockHass((msg) => (msg.period ? { ...data, energy: { "sensor.boiler": 5, "portal:hob_kwh": 45 }, issues: [] } : data));
    mock.hass.states["sensor.boiler"] = state("sensor.boiler", "100", "m³");
    const el = await view({ kind: "gas", period: "month" }, mock);
    const t = el.shadowRoot!.textContent!.replace(/\s+/g, " ");
    expect(t).not.toContain("-40");
    expect(t).not.toContain("−40");
  });

  it("a gas device whose entity has no state (unavailable, no unit attribute)", async () => {
    const data: CardData = {
      ...GAS,
      devices: [
        { stat: "sensor.boiler", name: "Boiler", parent: null, stat_rate: null, area: null },
        { stat: "sensor.stove", name: "Stove", parent: "sensor.boiler", stat_rate: null, area: null },
      ],
      sources: [],
    };
    const mock = mockHass((msg) => (msg.period ? { ...data, energy: { "sensor.boiler": 30, "sensor.stove": 2 }, issues: [] } : data));
    mock.hass.states["sensor.boiler"] = state("sensor.boiler", "unavailable", "kWh");
    mock.hass.states["sensor.stove"] = { entity_id: "sensor.stove", state: "unavailable", attributes: {} } as never;
    const el = await view({ kind: "gas", period: "month" }, mock);
    const t = el.shadowRoot!.textContent!.replace(/\s+/g, " ");
    // The boiler's state still has kWh; the stove has no unit: by volume.
    expect(t).toContain("30 kWh");
    expect(t).toContain("2 m³");
  });

  it("battery per direction on an electricity card, now and in a period", async () => {
    const data: CardData = {
      kind: "electricity",
      devices: [{ stat: "sensor.tv", name: "TV", parent: null, stat_rate: null, area: null }],
      sources: [
        { type: "battery", role: "from_grid", stat: "sensor.bat_from_grid", name: "Battery", stat_rate: "sensor.p_from_grid" },
        { type: "battery", role: "to_home", stat: "sensor.bat_to_home", name: "Battery", stat_rate: "sensor.p_to_home" },
      ],
      water_unit: "L",
    };
    const mock = mockHass((msg) =>
      msg.period ? { ...data, energy: { "sensor.bat_from_grid": 2, "sensor.bat_to_home": 3 }, issues: [] } : data,
    );
    mock.hass.states["sensor.p_from_grid"] = state("sensor.p_from_grid", "300", "W");
    mock.hass.states["sensor.p_to_home"] = state("sensor.p_to_home", "-20", "W");
    const now = await view({ kind: "electricity", period: "now" }, mock);
    const t = now.shadowRoot!.textContent!.replace(/\s+/g, " ");
    expect(t).toContain("Battery charge from grid");
    expect(t).toContain("300 W");
    const month = await view({ kind: "electricity", period: "month" }, mock);
    expect(month.shadowRoot!.textContent).toContain("3 kWh");
  });

  it("the editor's start picker lists the gas devices", async () => {
    const mock = mockHass(() => GAS);
    const el = document.createElement(CARD_EDITOR_TAG) as EnergyFlowMapperCardEditor;
    el.setConfig({ type: `custom:${CARD_TAG}`, kind: "gas" });
    el.hass = mock.hass;
    document.body.append(el);
    await settle(el);
    const root = (el.schema()[3] as { selector: unknown }).selector as { select: { options: { value: string }[] } };
    expect(root.select.options.map((o) => o.value)).toEqual(["", "sensor.boiler", "sensor.stove"]);
    // Switching to gas from electricity drops the root and keeps the default title.
    const events: unknown[] = [];
    el.addEventListener("config-changed", (e) => events.push((e as CustomEvent).detail.config));
    el._valueChanged({ kind: "electricity", title: "Gas flow" });
    expect(events[0]).not.toHaveProperty("title");
  });

  it("a gas card with root on a device and show_coverage left on from electricity", async () => {
    const mock = mockHass((msg) =>
      msg.period ? { ...GAS, energy: { "sensor.boiler": 3, "sensor.stove": 1, "octopus:gas_kwh": 42 }, issues: [] } : GAS,
    );
    mock.hass.states["sensor.boiler"] = state("sensor.boiler", "100", "m³");
    const el = await view({ kind: "gas", period: "month", root: "sensor.boiler", show_coverage: true }, mock);
    const t = el.shadowRoot!.textContent!.replace(/\s+/g, " ");
    expect(t).not.toMatch(/cover/i);
  });
});
