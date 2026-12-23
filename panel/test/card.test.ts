import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { CARD_EDITOR_TAG, CARD_TAG, CARD_VIEW_TAG, cardConfig, type CardConfig } from "../src/card-config";
import {
  DESCRIPTIONS,
  defineCard,
  description,
  EnergyFlowMapperCard,
  LOAD_ERRORS,
  setViewLoader,
} from "../src/card-loader";
import {
  CARD_REFRESH_MS,
  type CardData,
  type EnergyFlowMapperCardEditor,
  type EnergyFlowMapperCardView,
} from "../src/card";
import { LANGUAGES } from "../src/localize";
import type { HomeAssistant } from "../src/types";

function data(extra: Partial<CardData> = {}): CardData {
  return {
    kind: "electricity",
    devices: [
      { stat: "sensor.server", name: "Server & co", parent: null, stat_rate: "sensor.server_power", area: "Office" },
      { stat: "sensor.nas", name: "NAS", parent: "sensor.server", stat_rate: "sensor.nas_power", area: "Office" },
      { stat: "portal:tv", name: "TV", parent: null, stat_rate: null, area: null },
    ],
    sources: [{ type: "grid", role: "import", stat: "sensor.import", name: "Grid import" }],
    water_unit: "L",
    ...extra,
  };
}

const GROUPS = [{ id: "g1", name: "Racks", parent: "sensor.server", group: null, members: ["sensor.nas"] }];

interface Mock {
  hass: HomeAssistant;
  calls: Record<string, unknown>[];
  answer: (msg: Record<string, unknown>) => unknown;
}

function mockHass(answer: Mock["answer"] = (msg) => (msg.period ? data(periodValues()) : data())): Mock {
  const mock: Mock = { calls: [], answer, hass: undefined as unknown as HomeAssistant };
  mock.hass = {
    locale: { language: "en" },
    states: {
      "sensor.server_power": { entity_id: "sensor.server_power", state: "50", attributes: { unit_of_measurement: "W" } },
      "sensor.nas_power": { entity_id: "sensor.nas_power", state: "10", attributes: { unit_of_measurement: "W" } },
    },
    callWS: vi.fn(async (msg: Record<string, unknown>) => {
      mock.calls.push(msg);
      const result = mock.answer(msg);
      if (result instanceof Error || (result as { translation_key?: string })?.translation_key) {
        throw result;
      }
      return result instanceof Promise ? result : structuredClone(result);
    }) as unknown as HomeAssistant["callWS"],
  };
  return mock;
}

function periodValues(): Partial<CardData> {
  return {
    energy: { "sensor.server": 12.5, "sensor.nas": 14, "portal:tv": 0.42 },
    issues: [{ code: "children_exceed_parent", severity: "warning", stat: "sensor.server", details: {}, kind: "electricity" }],
  };
}

async function settle(el: HTMLElement & { updateComplete?: Promise<unknown> }): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await el.updateComplete;
  }
}

async function view(config: Partial<CardConfig>, mock = mockHass()): Promise<EnergyFlowMapperCardView> {
  const el = document.createElement(CARD_VIEW_TAG) as EnergyFlowMapperCardView;
  el.config = cardConfig({ type: `custom:${CARD_TAG}`, ...config });
  el.hass = mock.hass;
  document.body.append(el);
  await settle(el);
  return el;
}

function text(el: HTMLElement): string {
  return el.shadowRoot!.textContent!.replace(/\s+/g, " ");
}

function block(el: HTMLElement, stat: string): HTMLElement | null {
  return el.shadowRoot!.querySelector<HTMLElement>(`.block.device[data-stat="${stat}"]`);
}

beforeAll(async () => {
  setViewLoader(() => import("../src/card"));
  await import("../src/card");
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("card configuration", () => {
  it("fills in defaults and refuses wrong values", () => {
    expect(cardConfig({ type: "custom:x" })).toEqual({
      type: "custom:x",
      kind: "electricity",
      period: "today",
      orientation: "horizontal",
      show_sources: true,
      show_untracked: true,
      show_coverage: false,
      show_types: false,
    });
    expect(cardConfig({ show_coverage: true }).show_coverage).toBe(true);
    expect(cardConfig({ show_types: true }).show_types).toBe(true);
    expect(cardConfig({ orientation: "vertical" }).orientation).toBe("vertical");
    expect(() => cardConfig({ orientation: "diagonal" })).toThrow("orientation must be one of");
    expect(cardConfig({ kind: "water", period: "now", show_sources: false, root: "sensor.a" })).toMatchObject({
      type: `custom:${CARD_TAG}`,
      kind: "water",
      period: "now",
      show_sources: false,
      root: "sensor.a",
    });
    expect(() => cardConfig(null)).toThrow("Invalid configuration");
    expect(() => cardConfig({ kind: "oil" })).toThrow("kind must be one of");
    // Gas devices (Home Assistant 2026.12 and newer) have a card too.
    expect(cardConfig({ kind: "gas" }).kind).toBe("gas");
    expect(() => cardConfig({ period: "year" })).toThrow("period must be one of");
    expect(() => cardConfig({ title: { text: "x" } })).toThrow("title must be text");
    expect(() => cardConfig({ root: true })).toThrow("root must be text");
    // YAML gives an empty value as null and a year as a number: an empty title
    // hides the header (as in the editor), an empty root shows everything.
    expect(cardConfig({ title: null }).title).toBe("");
    expect(cardConfig({ root: null }).root).toBeUndefined();
    expect(cardConfig({ title: 2026 }).title).toBe("2026");
    // Colors never break a card: a wrong shape or value is dropped.
    expect(cardConfig({ colors: "red" }).colors).toBeUndefined();
    expect(cardConfig({ colors: ["red"] }).colors).toBeUndefined();
    expect(cardConfig({ colors: { devices: "teal", groups: 3 } }).colors).toEqual({ devices: "teal" });
    expect(cardConfig({ source_colors: { solar: "amber", oil: "red" } }).source_colors).toEqual({ solar: "amber" });
    expect(cardConfig({ source_colors: null }).source_colors).toBeUndefined();
    // The RGB list other cards use becomes an own color; a wrong list is dropped.
    expect(cardConfig({ colors: { devices: [255, 0, 0], groups: [12.4, 0, 300], text: [1, 2] } }).colors).toEqual({
      devices: "rgb(255, 0, 0)",
    });
    expect(cardConfig({ source_colors: { solar: [245, 166, 35] } }).source_colors).toEqual({ solar: "rgb(245, 166, 35)" });
  });
});

describe("card loader", () => {
  it("registers the card for the picker in every language", () => {
    const cards = (window as Window & { customCards?: { type: string; name: string }[] }).customCards!;
    expect(cards.find((c) => c.type === CARD_TAG)?.name).toBe("Energy Flow Mapper");
    expect(Object.keys(DESCRIPTIONS).sort()).toEqual(Object.keys(LANGUAGES).sort());
    expect(description("de-CH")).toBe(DESCRIPTIONS.de);
    expect(description("xx")).toBe(DESCRIPTIONS.en);
  });

  it("defines the card again on a registry Home Assistant puts in place later", () => {
    const native = window.customElements;
    const defined = new Map<string, CustomElementConstructor>();
    const scoped = {
      get: (tag: string) => defined.get(tag),
      define: (tag: string, cls: CustomElementConstructor) => void defined.set(tag, cls),
    } as unknown as CustomElementRegistry;
    Object.defineProperty(window, "customElements", { value: scoped, configurable: true });
    try {
      defineCard();
      defineCard();
      expect(defined.get(CARD_TAG)).toBe(EnergyFlowMapperCard);
      expect(defined.size).toBe(1);
    } finally {
      Object.defineProperty(window, "customElements", { value: native, configurable: true });
    }
    const cards = (window as Window & { customCards?: { type: string }[] }).customCards!;
    expect(cards.filter((c) => c.type === CARD_TAG).length).toBe(1);
  });

  it("says so when the card cannot be loaded, and does not try again", async () => {
    const load = vi.fn(() => Promise.reject(new Error("offline")));
    setViewLoader(load);
    try {
      const card = document.createElement(CARD_TAG) as EnergyFlowMapperCard;
      card.setConfig({ type: `custom:${CARD_TAG}` });
      card.hass = { locale: { language: "de" } };
      document.body.append(card);
      await settle(card);
      card.hass = { locale: { language: "de" } };
      await settle(card);
      expect(card.textContent).toBe(LOAD_ERRORS.de);
      expect(card.querySelectorAll("ha-card").length).toBe(1);
      expect(load).toHaveBeenCalledTimes(1);
      expect(Object.keys(LOAD_ERRORS).sort()).toEqual(Object.keys(LANGUAGES).sort());
    } finally {
      setViewLoader(() => import("../src/card"));
    }
  });

  it("checks the configuration at once and passes it to the card", async () => {
    const card = document.createElement(CARD_TAG) as EnergyFlowMapperCard;
    expect(() => card.setConfig({ kind: "oil" })).toThrow();
    const mock = mockHass();
    card.setConfig({ type: `custom:${CARD_TAG}`, period: "now" });
    card.hass = mock.hass;
    document.body.append(card);
    await settle(card);
    await settle(card);
    const inner = card.querySelector(CARD_VIEW_TAG) as EnergyFlowMapperCardView;
    expect(card.querySelectorAll(CARD_VIEW_TAG).length).toBe(1);
    expect(inner.config?.period).toBe("now");
    expect(inner.hass).toBe(mock.hass);
    expect(card.getCardSize()).toBe(6);
    expect(card.getGridOptions()).toEqual({ columns: 12, min_columns: 6 });
    expect(EnergyFlowMapperCard.getStubConfig()).toEqual({ kind: "electricity", period: "today" });
    expect((await EnergyFlowMapperCard.getConfigElement()).tagName.toLowerCase()).toBe(CARD_EDITOR_TAG);
  });
});

describe("card", () => {
  it("names a source of a role it has no text for by that role, not by a key", async () => {
    const mock = mockHass(() =>
      data({ sources: [{ type: "heat", role: "heat" as never, stat: "sensor.heat", name: "Heat" }] }),
    );
    const el = await view({ period: "now" }, mock);
    const label = el.shadowRoot!.querySelector('.block.source[data-role="heat"] .node-name')!.textContent;
    expect(label).toBe("heat");
  });

  it("shows a placed solar below its device, also without the sources row", async () => {
    const mock = mockHass(() =>
      data({
        sources: [{ type: "solar", role: "production", stat: "sensor.roof", name: "Roof", stat_rate: "sensor.roof_power" }],
        solar_places: { "sensor.roof": "sensor.server", "sensor.gone": "sensor.server" },
      }),
    );
    mock.hass.states["sensor.roof_power"] = { entity_id: "sensor.roof_power", state: "800", attributes: { unit_of_measurement: "W" } };
    const el = await view({ period: "now", show_sources: false }, mock);
    const solars = el.shadowRoot!.querySelectorAll<HTMLElement>(".block.solar");
    expect([...solars].map((b) => [b.dataset.solar, b.dataset.at])).toEqual([["sensor.roof", "sensor.server"]]);
    expect(solars[0].textContent).toContain("Solar production");
    expect(solars[0].querySelector(".value")?.textContent).toBe("800 W");
    expect(el.shadowRoot!.querySelector('.edge-solar[data-to="sensor.server"]')).not.toBeNull();
  });

  it("shows the power now on its sources", async () => {
    const mock = mockHass(() =>
      data({
        sources: [
          { type: "grid", role: "import", stat: "sensor.import", name: "Grid", stat_rate: "sensor.grid_power" },
          { type: "grid", role: "export", stat: "sensor.export", name: "Grid", stat_rate: "sensor.grid_power" },
          { type: "solar", role: "production", stat: "sensor.roof", name: "Roof", stat_rate: "sensor.roof_power" },
          { type: "solar", role: "production", stat: "sensor.shed", name: "Shed" },
        ],
      }),
    );
    // Home Assistant's sign: negative is going to the grid.
    mock.hass.states["sensor.grid_power"] = { entity_id: "sensor.grid_power", state: "-1.2", attributes: { unit_of_measurement: "kW" } };
    mock.hass.states["sensor.roof_power"] = { entity_id: "sensor.roof_power", state: "800", attributes: { unit_of_measurement: "W" } };
    const el = await view({ period: "now" }, mock);
    const value = (role: string, nth = 0) =>
      el.shadowRoot!.querySelectorAll(`.block.source[data-role="${role}"]`)[nth].querySelector(".value")?.textContent ?? null;
    expect(value("import")).toBe("0 W");
    expect(value("export")).toBe("1.2 kW");
    expect(value("production")).toBe("800 W");
    expect(value("production", 1)).toBeNull();
  });

  it("shows no value for an unavailable power sensor or a source of an unknown type", async () => {
    const mock = mockHass(() =>
      data({
        sources: [
          { type: "solar", role: "production", stat: "sensor.roof", name: "Roof", stat_rate: "sensor.roof_power" },
          { type: "heat", role: "consumption" as never, stat: "sensor.heat", name: "Heat", stat_rate: "sensor.roof_power" },
        ],
      }),
    );
    mock.hass.states["sensor.roof_power"] = { entity_id: "sensor.roof_power", state: "unavailable", attributes: { unit_of_measurement: "W" } };
    const el = await view({ period: "now" }, mock);
    expect(el.shadowRoot!.querySelector(".block.source .value")).toBeNull();
  });

  it("puts a source's value in front of its name, and hides a late home meter's part value", async () => {
    const mock = mockHass(() =>
      data({
        ...periodValues(),
        sources: [
          { type: "grid", role: "import", stat: "sensor.import", name: "Grid" },
          { type: "home", role: "home", stat: "sensor.main", name: "Main" },
        ],
        energy: { "sensor.import": 3, "sensor.main": 2.1 },
        home: { value: null, basis: null, stale: "sensor.main", untracked: null },
      }),
    );
    const el = await view({ period: "today" }, mock);
    const sub = (role: string) =>
      el.shadowRoot!.querySelector(`.block.source[data-role="${role}"] .sub`)!.textContent!.replace(/\s+/g, " ").trim();
    expect(sub("import")).toBe("3 kWh · Grid");
    expect(sub("home")).toBe("Main");
    // The role is no longer forced onto one line.
    const css = (customElements.get(CARD_VIEW_TAG) as unknown as { styles: { cssText: string } }).styles.cssText.replace(/\s+/g, " ");
    expect(css).not.toMatch(/\.block\.source \.node-name \{/);
  });

  it("shows the energy of the period on its sources", async () => {
    const mock = mockHass(() => data({ ...periodValues(), energy: { "sensor.import": 3 } }));
    const el = await view({ period: "week" }, mock);
    expect(el.shadowRoot!.querySelector('.block.source[data-role="import"] .value')!.textContent).toBe("3 kWh");
  });

  it("shows sources, Home, devices with energy and untracked, and the warning", async () => {
    const mock = mockHass();
    const el = await view({ period: "week" }, mock);
    expect(mock.calls).toEqual([{ type: "energy_flow_mapper/card", kind: "electricity", period: "week" }]);
    expect(text(el)).toContain("Energy flow");
    expect(text(el)).toContain("7 days");
    expect(el.shadowRoot!.querySelector('.block.source[data-role="import"]')!.textContent).toContain("Grid import");
    expect(el.shadowRoot!.querySelector(".block.home")!.textContent).toContain("12.9 kWh measured");
    expect(block(el, "sensor.server")!.textContent).toContain("12.5 kWh · Office");
    expect(block(el, "sensor.server")!.querySelector(".badge")).not.toBeNull();
    expect(el.shadowRoot!.querySelector(".block.untracked")!.textContent).toContain("-1.5 kWh");
    const edges = [...el.shadowRoot!.querySelectorAll<SVGGElement>(".edge")].map((e) => `${e.dataset.from}>${e.dataset.to}`);
    expect(edges).toEqual(expect.arrayContaining(["source:0>home", "home>sensor.server", "sensor.server>sensor.nas"]));
    // The diagram is scaled to the card, but not below 50 %: then it scrolls.
    el._width = 300;
    await settle(el);
    const canvas = el.shadowRoot!.querySelector<HTMLElement>(".canvas")!;
    expect(canvas.style.transform).toMatch(/^scale\(0\.5\)/);
    const sizer = el.shadowRoot!.querySelector<HTMLElement>(".sizer")!;
    expect(Number.parseFloat(sizer.style.width)).toBeGreaterThan(268);
    // It starts scrolled to the middle, once.
    const diagram = el.shadowRoot!.querySelector<HTMLElement>(".diagram")!;
    Object.defineProperty(diagram, "scrollWidth", { value: 900, configurable: true });
    Object.defineProperty(diagram, "clientWidth", { value: 300, configurable: true });
    (el as unknown as { _centred: boolean })._centred = false;
    el.requestUpdate();
    await settle(el);
    expect(diagram.scrollLeft).toBe(300);
    diagram.scrollLeft = 10;
    el.requestUpdate();
    await settle(el);
    expect(diagram.scrollLeft).toBe(10);
    // With enough room it keeps its size and is centred.
    el._width = 2000;
    await settle(el);
    expect(canvas.style.transform).toMatch(/^scale\(1\)/);
    expect(sizer.style.width).toBe("100%");
    expect(Number.parseFloat(canvas.style.left)).toBeGreaterThan(0);
  });

  it("marks helpers and external statistics only when asked", async () => {
    const mock = mockHass();
    const typed = data();
    typed.devices[0].stat_type = "integral";
    typed.devices[2].stat_type = "external";
    mock.answer = () => typed;
    const plain = await view({ period: "now" }, mock);
    expect(plain.shadowRoot!.querySelector(".type-mark")).toBeNull();
    const el = await view({ period: "now", show_types: true }, mock);
    expect(block(el, "sensor.server")!.querySelector(".type-mark")!.getAttribute("title")).toBe("Helper: integral");
    expect(block(el, "portal:tv")!.querySelector(".type-mark")!.getAttribute("title")).toBe("External statistic");
    expect(block(el, "sensor.nas")!.querySelector(".type-mark")).toBeNull();
  });

  it("shows power now from the states, without asking for a period", async () => {
    const mock = mockHass();
    const el = await view({ period: "now" }, mock);
    expect(mock.calls[0]).toEqual({ type: "energy_flow_mapper/card", kind: "electricity" });
    expect(block(el, "sensor.server")!.textContent).toContain("50 W");
    expect(el.shadowRoot!.querySelector(".block.untracked")!.textContent).toContain("40 W");
    expect(text(el)).toContain("Now");
  });

  it("starts at a device, without sources and Home", async () => {
    const el = await view({ root: "sensor.server", period: "now" });
    expect(el.shadowRoot!.querySelector(".block.home")).toBeNull();
    expect(el.shadowRoot!.querySelector(".block.source")).toBeNull();
    expect(block(el, "sensor.nas")).not.toBeNull();
    expect(block(el, "portal:tv")).toBeNull();
    const missing = await view({ root: "sensor.gone" });
    expect(text(missing)).toContain("This device is no longer in the energy dashboard.");
  });

  it("shows a device root itself when a Home-level group holds it", async () => {
    const home = [{ id: "g9", name: "Office", parent: null, group: null, members: ["sensor.server"] }];
    const el = await view(
      { root: "sensor.server", period: "week" },
      mockHass((msg) => (msg.period ? data({ ...periodValues(), groups: home }) : data({ groups: home }))),
    );
    expect(block(el, "sensor.server")).not.toBeNull();
    expect(el.shadowRoot!.querySelector(".block.group")).toBeNull();
  });

  it("shows groups collapsed and toggles them", async () => {
    const el = await view({ period: "week" }, mockHass((msg) => (msg.period ? data({ ...periodValues(), groups: GROUPS }) : data({ groups: GROUPS }))));
    const group = el.shadowRoot!.querySelector<HTMLElement>('.block.group[data-group="g1"]')!;
    expect(group.classList.contains("collapsed")).toBe(true);
    expect(group.textContent).toContain("Racks");
    expect(group.textContent).toContain("1 device · 14 kWh");
    expect(block(el, "sensor.nas")).toBeNull();
    expect(el.shadowRoot!.querySelector(".frame")).toBeNull();
    group.click();
    await settle(el);
    const open = el.shadowRoot!.querySelector<HTMLElement>('.block.group[data-group="g1"]')!;
    expect(open.classList.contains("header")).toBe(true);
    expect(open.textContent).toContain("Racks · 14 kWh");
    expect(block(el, "sensor.nas")).not.toBeNull();
    expect(el.shadowRoot!.querySelector('.frame[data-group="g1"]')).not.toBeNull();
    // A reload (every minute) keeps what was opened.
    await el._load();
    await settle(el);
    expect(block(el, "sensor.nas")).not.toBeNull();
    open.click();
    await settle(el);
    expect(block(el, "sensor.nas")).toBeNull();
  });

  it("starts at a group", async () => {
    const el = await view(
      { root: "group:g1", period: "week" },
      mockHass((msg) => (msg.period ? data({ ...periodValues(), groups: GROUPS }) : data({ groups: GROUPS }))),
    );
    expect(el.shadowRoot!.querySelector(".block.home")).toBeNull();
    expect(el.shadowRoot!.querySelector(".block.source")).toBeNull();
    expect(block(el, "sensor.nas")).not.toBeNull();
    expect(block(el, "portal:tv")).toBeNull();
    expect(el.shadowRoot!.querySelector('.block.group[data-group="g1"]')!.textContent).toContain("Racks");
  });

  it("opens the start group when the root changes on a live card", async () => {
    const el = await view({ period: "week" }, mockHass((msg) => (msg.period ? data({ ...periodValues(), groups: GROUPS }) : data({ groups: GROUPS }))));
    expect(block(el, "sensor.nas")).toBeNull();
    el.config = cardConfig({ type: `custom:${CARD_TAG}`, period: "week", root: "group:g1" });
    await settle(el);
    expect(el.shadowRoot!.querySelector('.frame[data-group="g1"]')).not.toBeNull();
    expect(block(el, "sensor.nas")).not.toBeNull();
  });

  it("shows a message when the root group is gone", async () => {
    const el = await view({ root: "group:gone" }, mockHass(() => data({ groups: GROUPS })));
    expect(text(el)).toContain("This group no longer exists. Pick another start in the card settings.");
    expect(text(el)).not.toContain("device");
    const none = await view({ root: "group:g1" });
    expect(text(none)).toContain("This group no longer exists.");
  });

  it("shows a clearly visible arrow on a group", async () => {
    const el = await view({}, mockHass(() => data({ groups: GROUPS })));
    const toggle = el.shadowRoot!.querySelector<HTMLElement>('.block.group[data-group="g1"] .toggle')!;
    expect(toggle.textContent).toBe("▸");
    // The card scales the diagram down, so the arrow is larger than the text and
    // in the main text colour (or the card's own text colour), like the panel's.
    const styles = String((el.constructor as unknown as { styles: { cssText: string } }).styles.cssText);
    const rule = /\.toggle\s*\{([^}]*)\}/.exec(styles)![1];
    expect(rule).toMatch(/font-size:\s*20px/);
    expect(rule).toMatch(/color:\s*var\(--efm-text-color, var\(--primary-text-color\)\)/);
  });

  it("hides sources, untracked blocks and the title on request", async () => {
    const el = await view({ show_sources: false, show_untracked: false, title: "", period: "now" });
    expect(el.shadowRoot!.querySelector(".block.source")).toBeNull();
    expect(el.shadowRoot!.querySelector(".block.untracked")).toBeNull();
    // An empty title hides the whole header, the period included.
    expect(el.shadowRoot!.querySelector(".header")).toBeNull();
    const titled = await view({ title: "Basement" });
    expect(titled.shadowRoot!.querySelector(".title")!.textContent).toBe("Basement");
  });

  it("shows the tree from left to right when vertical, starting at the left", async () => {
    const position = (el: HTMLElement, selector: string) => {
      const style = el.shadowRoot!.querySelector<HTMLElement>(selector)!.style;
      return { x: Number.parseFloat(style.left), y: Number.parseFloat(style.top) };
    };
    const el = await view({ period: "now", orientation: "vertical" });
    const home = position(el, ".block.home");
    const server = position(el, '.block.device[data-stat="sensor.server"]');
    const nas = position(el, '.block.device[data-stat="sensor.nas"]');
    const tv = position(el, '.block.device[data-stat="portal:tv"]');
    expect(position(el, ".block.source").x).toBeLessThan(home.x);
    expect(server.x).toBeGreaterThan(home.x);
    expect(nas.x).toBeGreaterThan(server.x);
    expect(tv.x).toBe(server.x);
    expect(tv.y).toBeGreaterThan(server.y);
    // The arrow leaves Home on its right side and points right.
    const edge = el.shadowRoot!.querySelector<SVGGElement>('.edge[data-from="home"][data-to="sensor.server"]')!;
    const start = edge.querySelector("path")!.getAttribute("d")!.split(" ");
    expect(Number(start[1])).toBe(home.x + 220);
    // Home is at the left now, so a scrolling diagram stays there.
    const diagram = el.shadowRoot!.querySelector<HTMLElement>(".diagram")!;
    Object.defineProperty(diagram, "scrollWidth", { value: 900, configurable: true });
    Object.defineProperty(diagram, "clientWidth", { value: 300, configurable: true });
    el.config = cardConfig({ type: "x", period: "now" });
    await settle(el);
    expect(diagram.scrollLeft).toBe(300);
    expect(position(el, ".block.home").y).toBeGreaterThan(position(el, ".block.source").y);
    el.config = cardConfig({ type: "x", period: "now", orientation: "vertical" });
    await settle(el);
    expect(diagram.scrollLeft).toBe(0);
  });

  it("shows the home meter, the home consumption, what no device covers and the warning", async () => {
    const home = { type: "home", role: "home" as const, stat: "sensor.main", name: "Main meter" };
    const withHome = (period: Partial<CardData>) => ({
      ...data({ sources: [...data().sources, home], home_supported: true }),
      ...period,
    });
    const mock = mockHass((msg) =>
      msg.period
        ? withHome({
            ...periodValues(),
            home: { value: 12, basis: "measured", stale: null, untracked: -0.92 },
            issues: [{ code: "devices_exceed_home", severity: "warning", stat: "home", details: {}, kind: "electricity" }],
          })
        : withHome({}),
    );
    const el = await view({ period: "week" }, mock);
    expect(el.shadowRoot!.querySelector('.block.source[data-role="home"]')!.textContent).toContain("Main meter");
    expect(el.shadowRoot!.querySelector(".block.home")!.textContent).toContain("12 kWh measured");
    expect(el.shadowRoot!.querySelector('.block.untracked[data-parent="home"]')!.textContent).toContain("-920 Wh");
    expect(el.shadowRoot!.querySelector(".block.home .badge")).not.toBeNull();
    const edge = el.shadowRoot!.querySelector('.edge[data-to="home"] path[stroke-dasharray]:not([stroke-dasharray="none"])');
    expect(edge).not.toBeNull();
    const hidden = await view({ period: "week", show_untracked: false }, mock);
    expect(hidden.shadowRoot!.querySelector('.block.untracked[data-parent="home"]')).toBeNull();
    const late = await view(
      { period: "week" },
      mockHass(() => withHome({ ...periodValues(), home: { value: null, basis: null, stale: "sensor.main", untracked: null } })),
    );
    expect(late.shadowRoot!.querySelector(".block.home")!.textContent).toContain("Main meter: data not recent enough");
    expect(late.shadowRoot!.querySelector('.block.untracked[data-parent="home"]')).toBeNull();
  });

  it("measures Home now with the home meter's power sensor", async () => {
    const mock = mockHass(() => ({
      ...data({
        sources: [...data().sources, { type: "home", role: "home", stat: "sensor.main", name: "Main meter" }],
      }),
    }));
    mock.hass.states["sensor.main_power"] = {
      entity_id: "sensor.main_power",
      state: "80",
      attributes: { unit_of_measurement: "W" },
    };
    const sources = (await mock.hass.callWS<CardData>({ type: "x" })).sources;
    expect(sources.at(-1)!.role).toBe("home");
    // The card gets the power sensor of the home meter with the source.
    mock.answer = () =>
      data({
        sources: [
          ...data().sources,
          { type: "home", role: "home", stat: "sensor.main", name: "Main meter", stat_rate: "sensor.main_power" },
        ],
      });
    const el = await view({ period: "now" }, mock);
    expect(el.shadowRoot!.querySelector(".block.home")!.textContent).toContain("80 W measured");
    // Server 50 W and TV without power: the TV's share is untracked.
    expect(el.shadowRoot!.querySelector('.block.untracked[data-parent="home"]')!.textContent).toContain("30 W · without TV");
  });

  it("card hides the untracked block of a parent with a rest device", async () => {
    const rest = {
      stat: "sensor.server_untracked",
      name: "Server untracked",
      parent: "sensor.server",
      stat_rate: null,
      area: null,
      stat_type: "template" as const,
    };
    const homeRest = { ...rest, stat: "sensor.home_untracked", name: "Home untracked", parent: null };
    const meter = { type: "home", role: "home" as const, stat: "sensor.main", name: "Main", stat_rate: "sensor.main_power" };
    const withRests = (restOf?: Record<string, string>) =>
      data({
        devices: [...data().devices, rest, homeRest],
        sources: [...data().sources, meter],
        ...(restOf ? { rest_of: restOf } : {}),
      });
    const mock = mockHass(() => withRests());
    mock.hass.states["sensor.main_power"] = { entity_id: "sensor.main_power", state: "80", attributes: { unit_of_measurement: "W" } };
    const untracked = (el: HTMLElement, parent: string) =>
      el.shadowRoot!.querySelector(`.block.untracked[data-parent="${parent}"]`);
    // Without a counting rest device the untracked blocks stay.
    const plain = await view({ period: "now" }, mock);
    expect(untracked(plain, "sensor.server")).not.toBeNull();
    expect(untracked(plain, "home")).not.toBeNull();
    // A rest device that counts takes its parent's place: the block would show about 0.
    mock.answer = () => withRests({ "sensor.server_untracked": "sensor.server", "sensor.home_untracked": "home" });
    const el = await view({ period: "now" }, mock);
    expect(untracked(el, "sensor.server")).toBeNull();
    expect(untracked(el, "home")).toBeNull();
    expect(block(el, "sensor.server_untracked")).not.toBeNull();
    // Without the helper marks there is no mark; with them the rest mark, not the template mark.
    expect(block(el, "sensor.server_untracked")!.querySelector(".type-mark")).toBeNull();
    const marked = await view({ period: "now", show_types: true }, mock);
    const mark = block(marked, "sensor.server_untracked")!.querySelector(".type-mark.rest-mark")!;
    expect(mark.getAttribute("title")).toBe("Untracked consumption of Server & co, kept up to date by Energy Flow Mapper");
    expect(block(marked, "sensor.home_untracked")!.querySelector(".rest-mark")!.getAttribute("title")).toContain(
      "Untracked consumption of Home",
    );
    expect(block(marked, "sensor.server_untracked")!.querySelectorAll(".type-mark")).toHaveLength(1);
  });

  it("a rest device names the devices without a value beside it", async () => {
    const homeRest = {
      stat: "sensor.home_untracked",
      name: "Home untracked",
      parent: null,
      stat_rate: "sensor.home_untracked_power",
      area: null,
      stat_type: "template" as const,
    };
    const meter = { type: "home", role: "home" as const, stat: "sensor.main", name: "Main", stat_rate: "sensor.main_power" };
    const mock = mockHass(() =>
      data({
        devices: [...data().devices, homeRest],
        sources: [...data().sources, meter],
        rest_of: { "sensor.home_untracked": "home" },
      }),
    );
    const watts = (id: string, state: string) => {
      mock.hass.states[id] = { entity_id: id, state, attributes: { unit_of_measurement: "W" } };
    };
    watts("sensor.main_power", "80");
    watts("sensor.home_untracked_power", "30");
    // Server 50 W and TV without power, as for the untracked block.
    const sub = block(await view({ period: "now" }, mock), "sensor.home_untracked")!.querySelector(".sub")!;
    expect(sub.textContent).toBe("30 W · without TV");
    expect(sub.getAttribute("title")).toBe("No value: TV");
  });

  it("loads again when it comes back, and stops watching its size when it leaves", async () => {
    const disconnect = vi.fn();
    const original = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      observe(): void {}
      disconnect = disconnect;
    } as unknown as typeof ResizeObserver;
    try {
      const mock = mockHass();
      const el = await view({ period: "week" }, mock);
      expect(mock.calls.length).toBe(1);
      el.remove();
      expect(disconnect).toHaveBeenCalled();
      document.body.append(el);
      await settle(el);
      expect(mock.calls.length).toBe(2);
    } finally {
      globalThis.ResizeObserver = original;
    }
  });

  it("keeps the last diagram when a refresh fails, with a hint", async () => {
    let fail = false;
    const mock = mockHass((msg) => (fail ? { translation_key: "not_loaded" } : msg.period ? data(periodValues()) : data()));
    const el = await view({ period: "week" }, mock);
    expect(block(el, "sensor.server")).not.toBeNull();
    fail = true;
    await el._load();
    await settle(el);
    expect(block(el, "sensor.server")!.textContent).toContain("12.5 kWh");
    const hint = el.shadowRoot!.querySelector<HTMLElement>(".message.stale")!;
    expect(hint.textContent).toContain("Could not refresh");
    expect(hint.title).toBe("Energy Flow Mapper is not loaded.");
    expect(el.shadowRoot!.querySelector(".message.error")).toBeNull();
    // The next good answer removes the hint.
    fail = false;
    await el._load();
    await settle(el);
    expect(el.shadowRoot!.querySelector(".message.stale")).toBeNull();
  });

  it("does not load twice when it is laid out without a width at first", async () => {
    let watch: (entries: { contentRect: { width: number } }[]) => void = () => undefined;
    const original = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      constructor(callback: typeof watch) {
        watch = callback;
      }
      observe(): void {}
      disconnect(): void {}
    } as unknown as typeof ResizeObserver;
    try {
      const mock = mockHass();
      const el = await view({ period: "week" }, mock);
      // A preview or a container laid out late reports 0 first, then its width.
      watch([{ contentRect: { width: 0 } }]);
      watch([{ contentRect: { width: 400 } }]);
      await settle(el);
      expect(mock.calls.length).toBe(1);
    } finally {
      globalThis.ResizeObserver = original;
    }
  });

  it("centres and loads again when a hidden card is shown", async () => {
    let watch: (entries: { contentRect: { width: number } }[]) => void = () => undefined;
    const original = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      constructor(callback: typeof watch) {
        watch = callback;
      }
      observe(): void {}
      disconnect(): void {}
    } as unknown as typeof ResizeObserver;
    try {
      const mock = mockHass();
      const el = await view({ period: "week" }, mock);
      // The first size report of a visible card loads nothing again.
      watch([{ contentRect: { width: 400 } }]);
      await settle(el);
      expect(mock.calls.length).toBe(1);
      // Hidden by a visibility condition: it stays connected with no width,
      // here for a minute.
      const now = Date.now();
      vi.spyOn(Date, "now").mockReturnValue(now);
      watch([{ contentRect: { width: 0 } }]);
      const diagram = el.shadowRoot!.querySelector<HTMLElement>(".diagram")!;
      Object.defineProperty(diagram, "scrollWidth", { value: 900, configurable: true });
      Object.defineProperty(diagram, "clientWidth", { value: 0, configurable: true });
      el.requestUpdate();
      await settle(el);
      // Shown again: wide, so it starts at Home in the middle, with fresh values.
      vi.spyOn(Date, "now").mockReturnValue(now + 60_000);
      Object.defineProperty(diagram, "clientWidth", { value: 300, configurable: true });
      watch([{ contentRect: { width: 400 } }]);
      await settle(el);
      expect(mock.calls.length).toBe(2);
      expect(diagram.scrollLeft).toBe(300);
    } finally {
      globalThis.ResizeObserver = original;
    }
  });

  it("shows water in litres and m³, and flow now", async () => {
    const water: CardData = {
      kind: "water",
      devices: [
        { stat: "sensor.house", name: "House", parent: null, stat_rate: "sensor.house_flow", area: null },
        { stat: "sensor.shower", name: "Shower", parent: "sensor.house", stat_rate: null, area: null },
      ],
      sources: [{ type: "water", role: "water", stat: "sensor.main", name: "Water main" }],
      water_unit: "L",
    };
    const mock = mockHass((msg) =>
      msg.period ? { ...water, energy: { "sensor.house": 1500, "sensor.shower": 400 }, issues: [] } : water,
    );
    mock.hass.states["sensor.house_flow"] = {
      entity_id: "sensor.house_flow",
      state: "0.5",
      attributes: { unit_of_measurement: "m³/h" },
    };
    const month = await view({ kind: "water", period: "month" }, mock);
    expect(mock.calls[0]).toMatchObject({ kind: "water", period: "month" });
    expect(text(month)).toContain("Water flow");
    expect(block(month, "sensor.house")!.textContent).toContain("1.5 m³");
    expect(block(month, "sensor.shower")!.textContent).toContain("400 L");
    expect(month.shadowRoot!.querySelector('.block.source[data-role="water"]')!.textContent).toContain("Water main");
    const now = await view({ kind: "water", period: "now" }, mock);
    expect(block(now, "sensor.house")!.textContent).toContain("8.33 L/min");
  });

  it("shows gas by volume or by energy, and its flow per hour", async () => {
    const gas: CardData = {
      kind: "gas",
      devices: [
        { stat: "sensor.boiler", name: "Boiler", parent: null, stat_rate: "sensor.boiler_flow", area: null },
        { stat: "sensor.stove", name: "Stove", parent: "sensor.boiler", stat_rate: null, area: null },
        { stat: "sensor.dryer", name: "Dryer", parent: null, stat_rate: null, area: null },
      ],
      sources: [{ type: "gas", role: "gas", stat: "sensor.gas_main", name: "Gas main", stat_rate: "sensor.main_flow" }],
      water_unit: "L",
      gas_unit: "m³",
    };
    const mock = mockHass((msg) =>
      msg.period
        ? { ...gas, energy: { "sensor.boiler": 3.5, "sensor.stove": 1.25, "sensor.dryer": 41 }, issues: [] }
        : gas,
    );
    const state = (entity_id: string, value: string, unit: string) => ({
      entity_id,
      state: value,
      attributes: { unit_of_measurement: unit },
    });
    mock.hass.states["sensor.boiler_flow"] = state("sensor.boiler_flow", "0.42", "m³/h");
    mock.hass.states["sensor.main_flow"] = state("sensor.main_flow", "10", "L/min");
    mock.hass.states["sensor.boiler"] = state("sensor.boiler", "1200", "m³");
    // A gas meter measured by energy comes in kWh.
    mock.hass.states["sensor.dryer"] = state("sensor.dryer", "900", "kWh");
    const month = await view({ kind: "gas", period: "month" }, mock);
    expect(mock.calls[0]).toMatchObject({ kind: "gas", period: "month" });
    expect(text(month)).toContain("Gas flow");
    expect(block(month, "sensor.boiler")!.textContent).toContain("3.5 m³");
    expect(block(month, "sensor.stove")!.textContent).toContain("1.25 m³");
    expect(block(month, "sensor.dryer")!.textContent).toContain("41 kWh");
    expect(month.shadowRoot!.querySelector('.block.source[data-role="gas"]')!.textContent).toContain("Gas main");
    const now = await view({ kind: "gas", period: "now" }, mock);
    // 0.42 m³/h, never in gallons; the gas meter's flow too (10 L/min are 0.6 m³/h).
    expect(block(now, "sensor.boiler")!.textContent).toContain("0.42 m³/h");
    expect(now.shadowRoot!.querySelector('.block.source[data-role="gas"]')!.textContent).toContain("0.6 m³/h");
  });

  it("says so when Home Assistant has no gas devices", async () => {
    const el = await view({ kind: "gas" }, mockHass(() => ({ translation_key: "gas_devices_not_supported" })));
    expect(text(el)).toContain("This Home Assistant release has no gas devices; they need 2026.12 or newer.");
  });

  it("opens the history of entities, not of external statistics", async () => {
    const el = await view({ period: "now" });
    const events: string[] = [];
    el.addEventListener("hass-more-info", (e) => events.push((e as CustomEvent).detail.entityId));
    block(el, "sensor.server")!.click();
    block(el, "sensor.nas")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    block(el, "sensor.nas")!.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
    block(el, "portal:tv")!.click();
    expect(events).toEqual(["sensor.server", "sensor.nas"]);
    expect(block(el, "portal:tv")!.getAttribute("role")).toBeNull();
  });

  it("reports errors, loading and an empty tree", async () => {
    const failing = await view({}, mockHass(() => ({ translation_key: "not_loaded" })));
    expect(text(failing)).toContain("Energy Flow Mapper is not loaded.");
    const empty = await view({}, mockHass(() => ({ ...data(), devices: [] })));
    expect(text(empty)).toContain("No devices in the energy dashboard yet.");
    const pending = await view({}, mockHass(() => new Promise(() => undefined)));
    expect(text(pending)).toContain("Loading");
    const bare = document.createElement(CARD_VIEW_TAG) as EnergyFlowMapperCardView;
    document.body.append(bare);
    await settle(bare);
    await bare._load();
    expect(text(bare)).toContain("Loading");
  });

  it("loads again on a new period and every minute, ignoring outdated answers", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const mock = mockHass();
    const el = await view({ period: "now" }, mock);
    expect(mock.calls.length).toBe(1);
    vi.advanceTimersByTime(CARD_REFRESH_MS);
    await settle(el);
    expect(mock.calls.length).toBe(2);
    el.config = cardConfig({ type: "x", period: "today" });
    await settle(el);
    expect(mock.calls.at(-1)).toMatchObject({ period: "today" });
    // A slow answer for an older request does not win.
    let release: (value: unknown) => void = () => undefined;
    mock.answer = () => new Promise((resolve) => (release = resolve));
    const slow = el._load();
    mock.answer = () => data({ devices: [] });
    await el._load();
    release(data());
    await slow;
    await settle(el);
    expect(text(el)).toContain("No devices in the energy dashboard yet.");
    el.remove();
    vi.advanceTimersByTime(CARD_REFRESH_MS);
    expect(mock.calls.length).toBe(5);
  });
});

describe("card editor", () => {
  async function editor(config: Partial<CardConfig>, mock = mockHass()): Promise<EnergyFlowMapperCardEditor> {
    const el = document.createElement(CARD_EDITOR_TAG) as EnergyFlowMapperCardEditor;
    el.setConfig({ type: `custom:${CARD_TAG}`, ...config });
    el.hass = mock.hass;
    document.body.append(el);
    await settle(el);
    return el;
  }

  it("offers the fields with the devices of the list", async () => {
    const mock = mockHass();
    const el = await editor({ kind: "electricity" }, mock);
    expect(mock.calls).toEqual([{ type: "energy_flow_mapper/card", kind: "electricity" }]);
    const schema = el.schema();
    expect(schema.map((f) => f.name)).toEqual([
      "title",
      "kind",
      "period",
      "root",
      "orientation",
      "show_sources",
      "show_untracked",
      "show_coverage",
      "show_types",
      "colors",
      "source_colors",
    ]);
    const root = (schema[3] as { selector: unknown }).selector as { select: { options: { value: string; label: string }[] } };
    expect(root.select.options).toEqual([
      { value: "", label: "Whole home" },
      { value: "sensor.server", label: "Server & co" },
      { value: "sensor.nas", label: "NAS" },
      { value: "portal:tv", label: "TV" },
    ]);
    const kind = (schema[1] as { selector: unknown }).selector as { select: { options: { label: string }[] } };
    expect(kind.select.options.map((o) => o.label)).toEqual(["Electricity", "Water", "Gas"]);
    const orientation = (schema[4] as { selector: unknown }).selector as { select: { options: { value: string; label: string }[] } };
    expect(orientation.select.options).toEqual([
      { value: "horizontal", label: "Horizontal" },
      { value: "vertical", label: "Vertical" },
    ]);
    expect(schema.map((f) => el.computeLabel(f))).toEqual([
      "Title (empty: no title)",
      "Show",
      "Period",
      "Start at",
      "Orientation",
      "Show sources",
      "Show untracked consumption",
      "Show how much the devices cover",
      "Mark helpers and external statistics",
      "Colors",
      "Source colors",
    ]);
    const form = el.shadowRoot!.querySelector("ha-form") as HTMLElement & { data: Record<string, unknown> };
    expect(form.data.root).toBe("");
  });

  it("lists groups in the editor's start picker", async () => {
    const el = await editor({ kind: "electricity" }, mockHass(() => data({ groups: GROUPS })));
    const root = (el.schema()[3] as { selector: unknown }).selector as { select: { options: { value: string; label: string }[] } };
    expect(root.select.options.slice(-2)).toEqual([
      { value: "portal:tv", label: "TV" },
      { value: "group:g1", label: "Group: Racks" },
    ]);
  });

  it("names the parent of groups with the same name", async () => {
    const groups = [
      ...GROUPS,
      { id: "k1", name: "Kitchen", parent: "sensor.server", group: null, members: [] },
      { id: "k2", name: "Kitchen", parent: null, group: null, members: [] },
      { id: "k3", name: "Kitchen", parent: "sensor.server", group: "g1", members: [] },
    ];
    const el = await editor({ kind: "electricity" }, mockHass(() => data({ groups })));
    const root = (el.schema()[3] as { selector: unknown }).selector as { select: { options: { value: string; label: string }[] } };
    expect(root.select.options.slice(-4)).toEqual([
      { value: "group:g1", label: "Group: Racks" },
      { value: "group:k1", label: "Group: Kitchen (in Server & co)" },
      { value: "group:k2", label: "Group: Kitchen (in Home)" },
      { value: "group:k3", label: "Group: Kitchen (in Racks)" },
    ]);
  });

  it("offers the coverage only for electricity", async () => {
    const el = await editor({ kind: "water" });
    expect(el.schema().map((f) => f.name)).not.toContain("show_coverage");
    const gas = await editor({ kind: "gas" });
    expect(gas.schema().map((f) => f.name)).not.toContain("show_coverage");
  });

  it("offers colors and the source colors of the card's kind", async () => {
    type Section = { type?: string; name: string; title?: string; schema?: { name: string; selector: object }[] };
    const section = (el: EnergyFlowMapperCardEditor, name: string) =>
      (el.schema() as Section[]).find((f) => f.name === name)!;
    const el = await editor({ kind: "electricity" });
    const colors = section(el, "colors");
    expect(colors.type).toBe("expandable");
    expect(colors.title).toBe("Colors");
    expect(colors.schema!.map((f) => f.name)).toEqual(["devices", "groups", "background", "border", "text"]);
    expect(colors.schema![0].selector).toEqual({ ui_color: {} });
    const sources = section(el, "source_colors");
    expect(sources.type).toBe("expandable");
    expect(sources.title).toBe("Source colors");
    expect(sources.schema!.map((f) => f.name)).toEqual([
      "grid_import",
      "grid_export",
      "solar",
      "battery_charge",
      "battery_discharge",
    ]);
    const labels = [...colors.schema!, ...sources.schema!].map((f) => el.computeLabel(f as never));
    expect(labels).toEqual([
      "Devices",
      "Groups",
      "Block background",
      "Block border",
      "Text",
      "Grid import",
      "Grid export",
      "Solar production",
      "Battery charge",
      "Battery discharge",
    ]);
    const water = await editor({ kind: "water" });
    expect(section(water, "source_colors").schema!.map((f) => f.name)).toEqual(["water"]);
    const gas = await editor({ kind: "gas" });
    expect(section(gas, "source_colors").schema!.map((f) => f.name)).toEqual(["gas"]);
  });

  it("keeps only set colors and drops an emptied section", async () => {
    const el = await editor({});
    const changes: Record<string, unknown>[] = [];
    el.addEventListener("config-changed", (e) => changes.push((e as CustomEvent).detail.config));
    el._valueChanged({ colors: { devices: "teal", groups: undefined, text: "" } });
    expect(changes.at(-1)).toEqual({ type: `custom:${CARD_TAG}`, colors: { devices: "teal" } });
    el._valueChanged({ colors: { devices: "" } });
    expect(changes.at(-1)).toEqual({ type: `custom:${CARD_TAG}` });
    el._valueChanged({ source_colors: {} });
    expect(changes.at(-1)).not.toHaveProperty("source_colors");
  });

  it("handles colors as Home Assistant's form sends them: the whole data with a changed section", async () => {
    const el = await editor({ kind: "electricity", source_colors: { gas: "red" } });
    const changes: Record<string, unknown>[] = [];
    el.addEventListener("config-changed", (e) => changes.push((e as CustomEvent).detail.config));
    const form = el.shadowRoot!.querySelector("ha-form") as HTMLElement & { data: Record<string, unknown> };
    const send = (change: Record<string, unknown>) =>
      form.dispatchEvent(new CustomEvent("value-changed", { detail: { value: { ...form.data, ...change } } }));
    // The form shows empty sections and the default title; none of it reaches the YAML.
    expect(form.data.colors).toEqual({});
    send({ colors: { ...(form.data.colors as object), devices: "teal" } });
    expect(changes.at(-1)).toEqual({
      type: `custom:${CARD_TAG}`,
      colors: { devices: "teal" },
      source_colors: { gas: "red" },
    });
    await settle(el);
    send({ colors: { ...(form.data.colors as object), devices: undefined } });
    expect(changes.at(-1)).toEqual({ type: `custom:${CARD_TAG}`, source_colors: { gas: "red" } });
  });

  it("keeps the source colors of another kind", async () => {
    const el = await editor({ kind: "electricity", source_colors: { gas: "red" } });
    const changes: Record<string, unknown>[] = [];
    el.addEventListener("config-changed", (e) => changes.push((e as CustomEvent).detail.config));
    // The form holds only the keys it shows; the gas color stays in the YAML.
    el._valueChanged({ source_colors: { solar: "amber" } });
    expect(changes.at(-1)).toMatchObject({ source_colors: { gas: "red", solar: "amber" } });
    el._valueChanged({ kind: "gas" });
    expect(changes.at(-1)).toMatchObject({ kind: "gas", source_colors: { gas: "red", solar: "amber" } });
  });

  it("reports changes; another list drops the device", async () => {
    const el = await editor({ kind: "electricity", root: "sensor.server", title: "Home" });
    const changes: Record<string, unknown>[] = [];
    el.addEventListener("config-changed", (e) => changes.push((e as CustomEvent).detail.config));
    const form = el.shadowRoot!.querySelector("ha-form")!;
    // Home Assistant's text field reports an emptied field as undefined.
    form.dispatchEvent(new CustomEvent("value-changed", { detail: { value: { period: "week", title: undefined } } }));
    // An empty title is kept (it hides the header); defaults stay out.
    expect(changes.at(-1)).toEqual({ type: `custom:${CARD_TAG}`, period: "week", root: "sensor.server", title: "" });
    // The default title, as the field shows it, stays out of the YAML.
    el._valueChanged({ period: "today", root: "", title: "Energy flow" });
    expect(changes.at(-1)).toEqual({ type: `custom:${CARD_TAG}` });
    el._valueChanged({ show_untracked: false });
    expect(changes.at(-1)).toMatchObject({ show_untracked: false });
    el._valueChanged({ orientation: "vertical" });
    expect(changes.at(-1)).toMatchObject({ orientation: "vertical" });
    el._valueChanged({ orientation: "horizontal" });
    expect(changes.at(-1)).not.toHaveProperty("orientation");
    el._valueChanged({ kind: "water" });
    expect(changes.at(-1)).toMatchObject({ kind: "water" });
    expect(changes.at(-1)).not.toHaveProperty("root");
    await settle(el);
    expect(el._config?.kind).toBe("water");
  });

  it("shows the header's title in the field; emptying it hides the header", async () => {
    const el = await editor({ kind: "electricity" });
    const changes: Record<string, unknown>[] = [];
    el.addEventListener("config-changed", (e) => changes.push((e as CustomEvent).detail.config));
    const form = () => el.shadowRoot!.querySelector("ha-form") as HTMLElement & { data: Record<string, unknown> };
    // A new card shows the default header, so the field shows it too.
    expect(form().data.title).toBe("Energy flow");
    // Another field changes: the form sends the shown default back; it stays out.
    form().dispatchEvent(new CustomEvent("value-changed", { detail: { value: { ...form().data, period: "week" } } }));
    expect(changes.at(-1)).toEqual({ type: `custom:${CARD_TAG}`, period: "week" });
    await settle(el);
    // Another list: the default follows it.
    form().dispatchEvent(new CustomEvent("value-changed", { detail: { value: { ...form().data, kind: "water" } } }));
    expect(changes.at(-1)).toEqual({ type: `custom:${CARD_TAG}`, period: "week", kind: "water" });
    await settle(el);
    expect(form().data.title).toBe("Water flow");
    // Emptied, the field stays empty and the card has no header.
    form().dispatchEvent(new CustomEvent("value-changed", { detail: { value: { ...form().data, title: undefined } } }));
    expect(changes.at(-1)).toEqual({ type: `custom:${CARD_TAG}`, period: "week", kind: "water", title: "" });
    await settle(el);
    expect(form().data.title).toBe("");
    const card = await view(changes.at(-1) as Partial<CardConfig>);
    expect(card.shadowRoot!.querySelector(".header")).toBeNull();
  });

  it("keeps working without devices or configuration", async () => {
    const failing = await editor({}, mockHass(() => ({ translation_key: "not_loaded" })));
    expect(failing._devices).toEqual([]);
    // A late failure for the old list does not empty the list of the new one.
    let fail: (reason: unknown) => void = () => undefined;
    const mock = mockHass((msg) => (msg.kind === "water" ? data({ kind: "water" }) : new Promise((_, reject) => (fail = reject))));
    const switching = await editor({ kind: "electricity" }, mock);
    switching._valueChanged({ kind: "water" });
    await settle(switching);
    expect(switching._devices.length).toBe(3);
    fail({ translation_key: "not_loaded" });
    await settle(switching);
    expect(switching._devices.length).toBe(3);
    const bare = document.createElement(CARD_EDITOR_TAG) as EnergyFlowMapperCardEditor;
    document.body.append(bare);
    await settle(bare);
    bare._valueChanged({ period: "now" });
    expect(bare.shadowRoot!.querySelector("ha-form")).toBeNull();
  });
});

describe("card home meter without a value", () => {
  it("does not show the sum of the devices as measured", async () => {
    const meter = { type: "home", role: "home" as const, stat: "sensor.main", name: "Main meter" };
    const mock = mockHass((msg) => ({
      ...data({ sources: [...data().sources, meter] }),
      ...(msg.period ? { ...periodValues(), issues: [], home: { value: null, basis: null, stale: null, untracked: null } } : {}),
    }));
    const now = await view({ period: "now" }, mock);
    expect(now.shadowRoot!.querySelector(".block.home")!.textContent).not.toContain("measured");
    const week = await view({ period: "week" }, mock);
    expect(week.shadowRoot!.querySelector(".block.home")!.textContent).not.toContain("measured");
  });
});

describe("Home Assistant's checks on the card", () => {
  it("marks the device with HA's text", async () => {
    const mock = mockHass(() =>
      data({
        ha_issues: [
          {
            stat: "sensor.nas",
            kind: "electricity",
            type: "entity_unavailable",
            placeholders: null,
            entities: [["sensor.nas", null]],
          },
        ],
      }),
    );
    mock.hass.localize = (key: string) =>
      key === "component.energy.issues.entity_unavailable.title" ? "Entity unavailable" : "";
    mock.hass.loadBackendTranslation = vi.fn(async () => undefined);
    const el = await view({}, mock);
    expect(block(el, "sensor.nas")!.querySelector(".badge")!.getAttribute("title")).toBe("Entity unavailable");
    expect(mock.hass.loadBackendTranslation).toHaveBeenCalledWith("issues", "energy");
  });
});

describe("coverage on the card", () => {
  const withHome = (msg: Record<string, unknown>) =>
    msg.period ? data({ ...periodValues(), home: { value: 20, basis: "measured", stale: null, untracked: 7.08 } }) : data();

  it("is off by default", async () => {
    const el = await view({ period: "week" }, mockHass(withHome));
    expect(text(el)).not.toContain("covered by devices");
  });

  it("shows the share when switched on", async () => {
    const el = await view({ period: "week", show_coverage: true }, mockHass(withHome));
    // Server 12.5 kWh and TV 0.42 kWh of 20 kWh.
    expect(text(el)).toContain("65% covered by devices");
  });
});

describe("Home on the card", () => {
  it("shows no value for a negative sum of the devices", async () => {
    const answer = (msg: Record<string, unknown>) =>
      msg.period ? data({ energy: { "sensor.server": -500, "sensor.nas": 1, "portal:tv": -3 } }) : data();
    const el = await view({ period: "week" }, mockHass(answer));
    expect(el.shadowRoot!.querySelector(".block.home")!.textContent).not.toContain("measured");
  });
});

describe("card colors", () => {
  function diagramStyle(el: HTMLElement): string {
    return el.shadowRoot!.querySelector(".diagram")!.getAttribute("style") ?? "";
  }

  function sourceColor(el: HTMLElement, role: string): string {
    const source = el.shadowRoot!.querySelector<HTMLElement>(`.block.source[data-role="${role}"]`)!;
    return source.getAttribute("style")!.split("--source-color:")[1];
  }

  /** A value with every `var(--efm-…, fallback)` replaced by its fallback: what a card without colors gets. */
  function withoutCardColors(value: string): string {
    const start = value.indexOf("var(--efm-");
    if (start < 0) {
      return value;
    }
    let depth = 0;
    for (let i = value.indexOf("(", start); i < value.length; i++) {
      depth += value[i] === "(" ? 1 : value[i] === ")" ? -1 : 0;
      if (depth === 0) {
        const fallback = value.slice(value.indexOf(",", start) + 1, i).trim();
        return withoutCardColors(value.slice(0, start) + fallback + value.slice(i + 1));
      }
    }
    return value;
  }

  it("keeps every color rule of a card without colors as it was", async () => {
    const el = await view({ period: "now" });
    const styles = String((el.constructor as unknown as { styles: { cssText: string } }).styles.cssText);
    const declaration = (selector: string, property: string): string => {
      const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const rule = new RegExp(`(?:^|\\}|\\*\\/)\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(styles);
      expect(rule, selector).not.toBeNull();
      const match = new RegExp(`(?:^|;|\\s)${property}:\\s*([^;]+);`).exec(rule![1]);
      expect(match, `${selector} ${property}`).not.toBeNull();
      return match![1].trim();
    };
    // The values before card colors existed (0.12.0).
    const before: [string, string, string][] = [
      [".sub", "color", "var(--secondary-text-color)"],
      [".diagram", "--group-color", "var(--accent-color, #ff9800)"],
      [".diagram", "--block-bg", "var(--card-background-color, var(--primary-background-color))"],
      [".diagram", "--block-border", "color-mix(in srgb, var(--primary-text-color) 35%, transparent)"],
      [".block", "color", "var(--primary-text-color)"],
      [".block.device", "border-left", "5px solid var(--primary-color)"],
      [".block.device", "background", "color-mix(in srgb, var(--primary-color) 10%, var(--block-bg))"],
      [".toggle", "color", "var(--primary-text-color)"],
      [".block.home", "border", "2px solid var(--primary-text-color)"],
      [".block.untracked .node-name", "color", "var(--secondary-text-color)"],
      [".block .type-mark", "color", "var(--secondary-text-color)"],
    ];
    for (const [selector, property, value] of before) {
      const now = declaration(selector, property);
      expect(now, `${selector} ${property}`).toContain("--efm-");
      expect(withoutCardColors(now), `${selector} ${property}`).toBe(value);
    }
  });

  it("sets no color variables on a card without colors", async () => {
    const el = await view({ period: "now" });
    expect(diagramStyle(el)).not.toContain("--efm-");
    expect(sourceColor(el, "import")).toBe("var(--efm-grid-import-color, var(--energy-grid-consumption-color, #488fc2))");
  });

  it("sets the chosen colors on the diagram", async () => {
    const el = await view({
      period: "now",
      colors: { devices: "teal", background: "#101010" },
      source_colors: { solar: "amber" },
    });
    const style = diagramStyle(el);
    expect(style).toContain("--efm-device-color:var(--teal-color)");
    expect(style).toContain("--efm-block-background:#101010");
    expect(style).toContain("--efm-solar-color:var(--amber-color)");
  });

  it("ignores a wrong color and still shows the tree", async () => {
    const el = await view({ period: "now", colors: { devices: "red; display:none" } });
    expect(diagramStyle(el)).not.toContain("--efm-device-color");
    expect(block(el, "sensor.server")).not.toBeNull();
  });

  it("reads the device color for device arrows", async () => {
    const el = await view({ period: "now" });
    const edge = el.shadowRoot!.querySelector('.edge-device[data-to="sensor.nas"] path')!;
    expect(edge.getAttribute("stroke")).toBe("var(--efm-device-color, var(--primary-color))");
  });

  it("colors a battery measured per direction only when a battery color is set", async () => {
    const mock = mockHass(() =>
      data({ sources: [{ type: "battery", role: "to_home" as never, stat: "sensor.to_home", name: "To home" }] }),
    );
    const el = await view({ period: "now" }, mock);
    expect(sourceColor(el, "to_home")).toBe("var(--efm-battery-discharge-color, var(--divider-color))");
  });
});
