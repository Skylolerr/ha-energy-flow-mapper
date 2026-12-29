import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  EnergyFlowMapperPanel,
  errorText,
  fileStamp,
  MAX_ZOOM,
  MIN_ZOOM,
  PANEL_TAG,
  TOAST_MS,
  assignRole,
  TOUCH_DRAG_LIFT,
  TOUCH_DRAG_SCALE,
} from "../src/energy-flow-mapper-panel";
import { localize } from "../src/localize";
import { NEWS_KEY, NEWS_VERSION, showNews } from "../src/news";
import { README_ANCHORS } from "../src/hints";
import { type SumContext, sumRates } from "../src/sum";
import type {
  BackupEntry,
  Change,
  HassEntity,
  HomeAssistant,
  Snapshot,
  StatInfo,
  ValidateResult,
} from "../src/types";

function info(stat: string, name: string | null, extra: Partial<StatInfo> = {}): StatInfo {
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

function snapshot(): Snapshot {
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

function entity(entity_id: string, state: string, unit = "W"): HassEntity {
  return { entity_id, state, attributes: { unit_of_measurement: unit } };
}

interface Mock {
  hass: HomeAssistant;
  calls: { type: string; [key: string]: unknown }[];
  responses: Record<string, unknown>;
}

function mockHass(language = "en"): Mock {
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

async function settle(el: EnergyFlowMapperPanel): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await el.updateComplete;
  }
}

async function mount(mock: Mock, narrow = false): Promise<EnergyFlowMapperPanel> {
  const el = document.createElement(PANEL_TAG);
  el.narrow = narrow;
  el.hass = mock.hass;
  document.body.append(el);
  await settle(el);
  return el;
}

function root(el: EnergyFlowMapperPanel): ShadowRoot {
  return el.shadowRoot!;
}

function text(el: EnergyFlowMapperPanel): string {
  return root(el).textContent!.replace(/\s+/g, " ");
}

function node(el: EnergyFlowMapperPanel, stat: string): HTMLElement {
  return root(el).querySelector<HTMLElement>(`.node[data-stat="${stat}"]`)!;
}

function buttonWith(el: EnergyFlowMapperPanel, label: string): HTMLButtonElement {
  const button = [...root(el).querySelectorAll("button")].find((b) =>
    b.textContent!.includes(label),
  );
  if (!button) {
    throw new Error(`No button "${label}"`);
  }
  return button;
}

function lastCall(mock: Mock, type: string) {
  return [...mock.calls].reverse().find((call) => call.type === type);
}

function drag(source: HTMLElement, target: HTMLElement): void {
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

describe("loading", () => {
  it("shows sources, the tree with power and untracked, and free sensors", async () => {
    const mock = await mount(mockHass()).then((el) => ({ el }));
    const el = mock.el;
    expect(text(el)).toContain("Grid import");
    expect(text(el)).toContain("Grid export");
    const server = node(el, "sensor.server");
    expect(server.textContent).toContain("Server & co");
    expect(server.textContent).toContain("50 W");
    // The own name wins over the entity name.
    expect(node(el, "sensor.tv").textContent).toContain("TV");
    expect(node(el, "sensor.tv").textContent).not.toContain("backlight");
    // Arrows: Home to the top-level devices, the server to the Sonos amp.
    const edges = [...root(el).querySelectorAll<SVGGElement>(".edge")].map(
      (e) => `${e.dataset.from}>${e.dataset.to}`,
    );
    expect(edges).toEqual(
      expect.arrayContaining([
        "source:0>home",
        "home>source:1",
        "home>sensor.server",
        "sensor.server>sensor.sonos",
        "sensor.server>untracked:sensor.server",
        "home>sensor.tv",
      ]),
    );
    // 40 W of the server are not tracked individually.
    expect(root(el).querySelector(".untracked")!.textContent).toContain("40 W");
    // Missing sources are placeholders; Home sums the top-level devices.
    const placeholders = [...root(el).querySelectorAll(".placeholder")].map((b) =>
      b.textContent!.trim(),
    );
    expect(placeholders).toEqual(["+ Solar production", "+ Battery"]);
    expect(root(el).querySelector(".block.home")!.textContent).toContain("50 W measured");
    expect(text(el)).toContain("3D printer");
    expect(text(el)).toContain("Attic");
  });

  it("shows a translated error when loading fails", async () => {
    const mock = mockHass("de");
    mock.responses["energy_flow_mapper/get"] = { translation_key: "unsupported_energy_api" };
    const el = await mount(mock);
    expect(text(el)).toContain("konnten nicht geladen werden");
    expect(text(el)).toContain("ist der Editor deaktiviert");
  });

  it("filters free sensors by search", async () => {
    const el = await mount(mockHass());
    const input = root(el).querySelector<HTMLInputElement>('input[type="search"]')!;
    input.value = "office";
    input.dispatchEvent(new Event("input"));
    await settle(el);
    expect(text(el)).toContain("3D printer");
    expect(text(el)).not.toContain("Attic");
  });
});

describe("editing", () => {
  it("moves a device with the menu and validates the draft", async () => {
    const mock = mockHass();
    const el = await mount(mock);
    node(el, "sensor.tv").querySelector<HTMLButtonElement>('button[aria-label^="Actions"]')!.click();
    await settle(el);
    buttonWith(el, "Move to").click();
    await settle(el);
    const targets = [...root(el).querySelectorAll<HTMLButtonElement>("button.target")];
    // TV is at the top level already: only devices are offered.
    expect(targets.map((b) => b.dataset.target)).toEqual(["sensor.server", "sensor.sonos"]);
    targets[1].click();
    await settle(el);
    expect(el._changes).toEqual([{ type: "move", stat: "sensor.tv", parent: "sensor.sonos" }]);
    expect(lastCall(mock, "energy_flow_mapper/validate")).toMatchObject({
      base_hash: "hash-1",
      changes: el._changes,
    });
    expect(root(el).querySelector(".footer")!.textContent).toContain("1 change");
  });

  it("drags a device onto another one, but not into its own children", async () => {
    const el = await mount(mockHass());
    drag(node(el, "sensor.server"), node(el, "sensor.sonos"));
    expect(el._changes).toEqual([]);
    drag(node(el, "sensor.tv"), node(el, "sensor.server"));
    await settle(el);
    expect(el._changes).toEqual([{ type: "move", stat: "sensor.tv", parent: "sensor.server" }]);
    drag(node(el, "sensor.tv"), root(el).querySelector<HTMLElement>(".home")!);
    await settle(el);
    expect(el._changes.at(-1)).toEqual({ type: "move", stat: "sensor.tv", parent: null });
  });

  it("adds a free sensor by dragging, with its power sensor", async () => {
    const el = await mount(mockHass());
    const candidate = root(el).querySelector<HTMLElement>('.candidate[data-stat="sensor.printer"]')!;
    drag(candidate, node(el, "sensor.server"));
    await settle(el);
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.printer", parent: "sensor.server", stat_rate: "sensor.printer_power" },
    ]);
    expect(node(el, "sensor.printer")).not.toBeNull();
    // Added sensors are no longer free.
    expect(root(el).querySelector('.candidate[data-stat="sensor.printer"]')).toBeNull();
  });

  it("adds a free sensor with the add dialog", async () => {
    const el = await mount(mockHass());
    const candidate = root(el).querySelector<HTMLElement>('.candidate[data-stat="sensor.attic"]')!;
    candidate.querySelector("button")!.click();
    await settle(el);
    root(el).querySelector<HTMLButtonElement>('button.target[data-target="__home__"]')!.click();
    await settle(el);
    expect(el._changes).toEqual([{ type: "add", stat: "sensor.attic", parent: null, stat_rate: null }]);
  });

  it("renames and removes", async () => {
    const el = await mount(mockHass());
    node(el, "sensor.sonos").querySelector<HTMLButtonElement>('button[aria-label^="Actions"]')!.click();
    await settle(el);
    buttonWith(el, "Rename").click();
    await settle(el);
    const input = root(el).querySelector<HTMLInputElement>('dialog input[type="text"]')!;
    input.value = " Amp ";
    input.dispatchEvent(new Event("input"));
    buttonWith(el, "OK").click();
    await settle(el);
    node(el, "sensor.server").querySelector<HTMLButtonElement>('button[aria-label^="Actions"]')!.click();
    await settle(el);
    buttonWith(el, "Remove").click();
    await settle(el);
    expect(el._changes).toEqual([
      { type: "rename", stat: "sensor.sonos", name: "Amp" },
      { type: "remove", stat: "sensor.server" },
    ] satisfies Change[]);
    // Sonos moved up to the top level.
    expect(node(el, "sensor.sonos").textContent).toContain("Amp");
    expect(root(el).querySelector(".untracked")).toBeNull();
  });

  it("discards the draft", async () => {
    const el = await mount(mockHass());
    el._change({ type: "remove", stat: "sensor.tv" });
    await settle(el);
    buttonWith(el, "Discard").click();
    await settle(el);
    expect(el._changes).toEqual([]);
    expect(root(el).querySelector(".footer")).toBeNull();
  });

  it("shows details of the selected device", async () => {
    const el = await mount(mockHass());
    node(el, "sensor.server").click();
    await settle(el);
    const details = text(el);
    expect(details).toContain("sensor.server_power");
    expect(details).toContain("Office");
    expect(details).toContain("Untracked by its child devices 40 W");
  });

  it("names a child without a value wherever the untracked value shows", async () => {
    const mock = mockHass();
    delete mock.hass.states["sensor.sonos_power"];
    const el = await mount(mock);
    // The Sonos measures nothing now: all of the server's 50 W is untracked.
    expect(root(el).querySelector('.block.untracked[data-parent="sensor.server"]')!.textContent).toContain(
      "50 W · without Sonos",
    );
    node(el, "sensor.server").click();
    await settle(el);
    expect(text(el)).toContain("Untracked by its child devices 50 W · without Sonos");
  });
});

describe("saving", () => {
  it("confirms with the backend diff, saves and reloads", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const mock = mockHass();
    const validation: ValidateResult = {
      valid: true,
      issues: [{ code: "statistic_missing", severity: "warning", stat: "sensor.tv", details: {} }],
      diff: [{ type: "moved", stat: "sensor.tv", from: null, to: "sensor.server" }],
    };
    mock.responses["energy_flow_mapper/validate"] = validation;
    const el = await mount(mock);
    el._change({ type: "move", stat: "sensor.tv", parent: "sensor.server" });
    await settle(el);
    root(el).querySelector<HTMLButtonElement>(".footer button.primary")!.click();
    await settle(el);
    const dialog = root(el).querySelector("dialog")!;
    expect(dialog.textContent).toContain("TV moved under Server & co");
    expect(dialog.textContent).toContain("Statistic not found");
    dialog.querySelector<HTMLButtonElement>("button.primary")!.click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/save")).toMatchObject({
      base_hash: "hash-1",
      changes: [{ type: "move", stat: "sensor.tv", parent: "sensor.server" }],
    });
    expect(el._changes).toEqual([]);
    expect(text(el)).toContain("A backup of the previous settings was created");
    expect(mock.calls.filter((c) => c.type === "energy_flow_mapper/get")).toHaveLength(2);
    vi.advanceTimersByTime(TOAST_MS);
    await settle(el);
    expect(root(el).querySelector(".toast")).toBeNull();
  });

  it("does not save while errors exist", async () => {
    const mock = mockHass();
    mock.responses["energy_flow_mapper/validate"] = {
      valid: false,
      issues: [{ code: "cycle", severity: "error", stat: "sensor.tv", details: {} }],
      diff: [],
    };
    const el = await mount(mock);
    el._change({ type: "move", stat: "sensor.tv", parent: "sensor.server" });
    await settle(el);
    expect(node(el, "sensor.tv").classList.contains("has-error")).toBe(true);
    await el._openConfirm();
    await settle(el);
    const dialog = root(el).querySelector("dialog")!;
    expect(dialog.textContent).toContain("Fix these problems first");
    expect(dialog.querySelector<HTMLButtonElement>("button.primary")!.disabled).toBe(true);
  });

  it("shows what Home Assistant rejects", async () => {
    const mock = mockHass();
    mock.responses["energy_flow_mapper/validate"] = {
      valid: false,
      issues: [],
      rejected: "Entity or number price is not supported for external statistics",
      diff: [],
    };
    const el = await mount(mock);
    el._change({ type: "move", stat: "sensor.tv", parent: "sensor.server" });
    await el._openConfirm();
    await settle(el);
    const dialog = root(el).querySelector("dialog")!;
    expect(dialog.textContent).toContain("Home Assistant does not accept these settings");
    expect(dialog.querySelector(".rejected")!.textContent).toContain("external statistics");
    expect(dialog.querySelector<HTMLButtonElement>("button.primary")!.disabled).toBe(true);
  });

  it("reloads after a conflict and keeps the draft", async () => {
    const mock = mockHass();
    const el = await mount(mock);
    el._change({ type: "move", stat: "sensor.tv", parent: "sensor.server" });
    await settle(el);
    mock.responses["energy_flow_mapper/save"] = { translation_key: "conflict" };
    await el._save();
    await settle(el);
    expect(text(el)).toContain("changed elsewhere");
    expect(mock.calls.filter((c) => c.type === "energy_flow_mapper/get")).toHaveLength(2);
    expect(el._changes).toHaveLength(1);
  });

  it("reports a save without effect", async () => {
    const mock = mockHass();
    mock.responses["energy_flow_mapper/save"] = { hash: "hash-1", backup_id: null };
    const el = await mount(mock);
    el._change({ type: "rename", stat: "sensor.tv", name: "TV" });
    await el._save();
    await settle(el);
    expect(text(el)).toContain("Nothing changed");
  });
});

describe("kept draft", () => {
  const DRAFT_KEY = "energy_flow_mapper.draft";
  const move: Change = { type: "move", stat: "sensor.tv", parent: "sensor.server" };

  it("keeps unsaved changes when the panel is left and opened again", async () => {
    const first = await mount(mockHass());
    first._change(move);
    await settle(first);
    first.remove();
    const again = await mount(mockHass());
    expect(again._changes).toEqual([move]);
    expect(text(again)).toContain("Your unsaved changes were restored");
    expect(root(again).querySelector(".footer")).not.toBeNull();
  });

  it("forgets the draft after saving, discarding and undoing everything", async () => {
    const el = await mount(mockHass());
    el._change(move);
    await settle(el);
    expect(JSON.parse(localStorage.getItem(DRAFT_KEY)!)).toEqual({ hash: "hash-1", changes: [move], steps: [0] });
    el._undoChange();
    await settle(el);
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
    el._change(move);
    el._discard();
    await settle(el);
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
    el._change(move);
    await el._save();
    await settle(el);
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it("keeps the draft for the new settings after a conflict", async () => {
    const mock = mockHass();
    const el = await mount(mock);
    el._change(move);
    await settle(el);
    mock.responses["energy_flow_mapper/save"] = { translation_key: "conflict" };
    mock.responses["energy_flow_mapper/get"] = { ...snapshot(), hash: "hash-9" };
    await el._save();
    await settle(el);
    expect(el._changes).toEqual([move]);
    expect(JSON.parse(localStorage.getItem(DRAFT_KEY)!)).toMatchObject({ hash: "hash-9", changes: [move] });
    el.remove();
    const again = await mount(mock);
    expect(again._changes).toEqual([move]);
    expect(text(again)).toContain("Your unsaved changes were restored");
  });

  it("keeps the undo steps with the draft", async () => {
    const pair: Change[] = [
      { type: "move", stat: "sensor.tv", parent: "sensor.server" },
      { type: "rename", stat: "sensor.tv", name: "TV" },
    ];
    const single: Change = { type: "rename", stat: "sensor.server", name: "Server" };
    const first = await mount(mockHass());
    first._changeAll(pair);
    first._change(single);
    await settle(first);
    first.remove();
    const again = await mount(mockHass());
    expect(again._changes).toEqual([...pair, single]);
    again._undoChange();
    expect(again._changes).toEqual(pair);
    again._undoChange();
    expect(again._changes).toEqual([]);
  });

  it("restores an older draft without steps one change per step", async () => {
    localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({ hash: "hash-1", changes: [move, { type: "rename", stat: "sensor.tv", name: "TV" }] }),
    );
    const el = await mount(mockHass());
    expect(el._changes).toHaveLength(2);
    el._undoChange();
    expect(el._changes).toEqual([move]);
  });

  it("drops a draft for settings that changed meanwhile", async () => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ hash: "hash-0", changes: [move] }));
    const el = await mount(mockHass());
    expect(el._changes).toEqual([]);
    expect(text(el)).toContain("could not be restored");
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it("ignores a broken draft", async () => {
    localStorage.setItem(DRAFT_KEY, "{not json");
    const el = await mount(mockHass());
    expect(el._changes).toEqual([]);
    expect(root(el).querySelector(".toast")).toBeNull();
  });

  it("works when the browser cannot store it", async () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked, removeItem: blocked });
    try {
      const el = await mount(mockHass());
      el._change(move);
      await settle(el);
      expect(el._changes).toEqual([move]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("devices with several meters", () => {
  it("are named with the entity part where they share a name, per list", async () => {
    const mock = mockHass();
    const snap = snapshot();
    snap.stats["sensor.server"].energy_name = "Pro EM";
    snap.stats["sensor.server"].energy_entity_name = "Pro EM Channel 1";
    snap.stats["sensor.sonos"].energy_name = "Pro EM";
    snap.stats["sensor.sonos"].energy_entity_name = "Pro EM Channel 2";
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    expect(node(el, "sensor.server").textContent).toContain("Pro EM Channel 1");
    expect(node(el, "sensor.sonos").textContent).toContain("Pro EM Channel 2");
    // Once one of them is gone, the other is named after its device again.
    el._change({ type: "remove", stat: "sensor.sonos" });
    await settle(el);
    expect(node(el, "sensor.server").textContent).not.toContain("Channel 1");
    expect(node(el, "sensor.server").textContent).toContain("Pro EM");
  });
});

describe("collapsing the free sensors", () => {
  it("folds the column to a strip and remembers it", async () => {
    localStorage.clear();
    const el = await mount(mockHass());
    const free = () => root(el).querySelector(".column.free")!;
    expect(free().textContent).toContain("Free sensors");
    free().querySelector<HTMLButtonElement>('button[aria-label="Hide free sensors"]')!.click();
    await settle(el);
    expect(root(el).querySelector(".content")!.classList.contains("free-collapsed")).toBe(true);
    expect(free().querySelector("input[type=search]")).toBeNull();
    const strip = free().querySelector<HTMLButtonElement>("button.free-strip")!;
    expect(strip.getAttribute("aria-expanded")).toBe("false");
    expect(strip.textContent).toContain("Free sensors");
    expect(strip.textContent).toContain("3");
    // The choice is remembered.
    const again = await mount(mockHass());
    expect(root(again).querySelector("button.free-strip")).not.toBeNull();
    root(again).querySelector<HTMLButtonElement>("button.free-strip")!.click();
    await settle(again);
    expect(root(again).querySelector(".content")!.classList.contains("free-collapsed")).toBe(false);
    expect(root(again).querySelector(".column.free input[type=search]")).not.toBeNull();
    expect((await mount(mockHass())).shadowRoot!.querySelector("button.free-strip")).toBeNull();
  });

  it("leaves the phone layout alone", async () => {
    localStorage.clear();
    localStorage.setItem("energy_flow_mapper.free_collapsed", "on");
    const el = await mount(mockHass(), true);
    expect(root(el).querySelector(".column.free")).toBeNull();
    expect(root(el).querySelector(".content")!.classList.contains("free-collapsed")).toBe(false);
  });
});

describe("blocked saving", () => {
  function blocking(mock: Mock, valid = false): void {
    mock.responses["energy_flow_mapper/get"] = {
      ...snapshot(),
      issues: [{ code: "missing_parent", severity: "error", stat: "sensor.sonos", details: {} }],
    };
    mock.responses["energy_flow_mapper/validate"] = {
      valid,
      issues: [
        { code: "missing_parent", severity: "error", stat: "sensor.sonos", details: {}, existing: true },
        ...(valid
          ? []
          : [{ code: "cycle", severity: "error", stat: "sensor.tv", details: {}, kind: "electricity", existing: false }]),
      ],
      diff: [{ type: "moved", stat: "sensor.tv", from: null, to: "sensor.server" }],
    };
  }

  it("counts only the problems the draft adds in the footer", async () => {
    const mock = mockHass();
    blocking(mock);
    const el = await mount(mock);
    el._change({ type: "move", stat: "sensor.tv", parent: "sensor.server" });
    await settle(el);
    expect(root(el).querySelector(".footer .blocked")!.textContent).toContain("1 problem prevents saving");
  });

  it("lists problems that were already there apart, and shows the block of a problem", async () => {
    const mock = mockHass();
    blocking(mock);
    const el = await mount(mock);
    el.setTab("water");
    el._change({ type: "move", stat: "sensor.tv", parent: "sensor.server" });
    await el._openConfirm();
    await settle(el);
    const lists = [...root(el).querySelectorAll("dialog ul.issues")];
    expect(lists).toHaveLength(2);
    expect(lists[0].textContent).toContain("TV");
    expect(lists[0].textContent).not.toContain("Sonos");
    expect(lists[1].textContent).toContain("Sonos");
    expect(root(el).querySelector("dialog")!.textContent).toContain(
      "These problems were already in your energy settings. They stay as they are and don't prevent saving:",
    );
    lists[0].querySelector<HTMLButtonElement>("button")!.click();
    await settle(el);
    expect(el._dialog).toBeNull();
    expect(el._tab).toBe("electricity");
    expect(el._selected).toBe("sensor.tv");
  });

  it("saves with problems that were already there, after naming them", async () => {
    const mock = mockHass();
    blocking(mock, true);
    const el = await mount(mock);
    el._change({ type: "move", stat: "sensor.tv", parent: "sensor.server" });
    await settle(el);
    expect(root(el).querySelector(".footer .blocked")).toBeNull();
    await el._openConfirm();
    await settle(el);
    expect(root(el).querySelector("dialog")!.textContent).toContain("already in your energy settings");
    const save = root(el).querySelector<HTMLButtonElement>("dialog button.primary")!;
    expect(save.disabled).toBe(false);
  });
});

describe("backups", () => {
  const backup: BackupEntry = {
    id: "b1",
    created: "2026-10-23T10:00:00+00:00",
    user_id: "u",
    user_name: "Admin",
    summary: { moved: 2, restored: 1, other: 3 },
  };

  it("lists backups and restores one", async () => {
    const mock = mockHass();
    mock.responses["energy_flow_mapper/backups"] = { backups: [backup] };
    const el = await mount(mock);
    buttonWith(el, "Backups").click();
    await settle(el);
    const dialog = root(el).querySelector("dialog")!;
    expect(dialog.textContent).toContain("2 moved, Restored a backup, other: 3");
    expect(dialog.textContent).toContain("by Admin");
    buttonWith(el, "Restore").click();
    await settle(el);
    el._change({ type: "remove", stat: "sensor.tv" });
    await settle(el);
    expect(root(el).querySelector("dialog")!.textContent).toContain("unsaved changes will be discarded");
    root(el).querySelector<HTMLButtonElement>("dialog button.primary")!.click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/restore")).toMatchObject({
      backup_id: "b1",
      base_hash: "hash-1",
    });
    expect(el._changes).toEqual([]);
    expect(text(el)).toContain("Backup restored");
  });

  it("undo restores the newest backup", async () => {
    const mock = mockHass();
    mock.responses["energy_flow_mapper/backups"] = { backups: [backup] };
    const el = await mount(mock);
    buttonWith(el, "Undo").click();
    await settle(el);
    expect(root(el).querySelector("dialog")!.textContent).toContain("before the last save");
  });

  it("shows an empty list", async () => {
    const el = await mount(mockHass());
    await el._openBackups(true);
    await settle(el);
    expect(root(el).querySelector("dialog")!.textContent).toContain("No backups yet");
  });

  it("reports a failed restore", async () => {
    const mock = mockHass();
    mock.responses["energy_flow_mapper/restore"] = { translation_key: "backup_not_found" };
    const el = await mount(mock);
    await el._restore(backup);
    await settle(el);
    expect(text(el)).toContain("This backup no longer exists.");
  });
});

describe("export and import", () => {
  const backup: BackupEntry = {
    id: "b1",
    created: "2026-10-23T10:00:00+00:00",
    user_id: "u",
    user_name: "Admin",
    summary: { moved: 2 },
  };
  const exportDocument = {
    format: "energy_flow_mapper",
    version: 1,
    exported: "2026-10-24T08:30:00+00:00",
    source: "current",
    data: { device_consumption: [] },
  };

  function captureDownloads() {
    const downloads: { name: string; href: string }[] = [];
    const created = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:export");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      downloads.push({ name: this.download, href: this.href });
    });
    return { downloads, created };
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exports the current settings and a backup as files", async () => {
    const mock = mockHass();
    mock.responses["energy_flow_mapper/backups"] = { backups: [backup] };
    mock.responses["energy_flow_mapper/export"] = exportDocument;
    const { downloads, created } = captureDownloads();
    const el = await mount(mock);
    await el._openBackups(false);
    await settle(el);
    expect(root(el).querySelector("dialog")!.textContent).toContain("every Home Assistant backup includes them");

    buttonWith(el, "Export current settings").click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/export")).toEqual({ type: "energy_flow_mapper/export" });
    expect(downloads).toEqual([
      { name: `energy-flow-mapper-settings-${fileStamp(exportDocument.exported)}.json`, href: "blob:export" },
    ]);
    const blob = created.mock.calls[0][0] as Blob;
    expect(JSON.parse(await blob.text())).toEqual(exportDocument);

    root(el).querySelector<HTMLButtonElement>(".backup-actions button")!.click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/export")).toMatchObject({ backup_id: "b1" });
    expect(downloads[1].name).toBe(`energy-flow-mapper-backup-${fileStamp(backup.created)}.json`);
  });

  it("names files with the local date and time", () => {
    const iso = "2026-10-24T08:30:05+00:00";
    const date = new Date(iso);
    expect(fileStamp(iso)).toBe(
      `2026-10-${String(date.getDate()).padStart(2, "0")}-${String(date.getHours()).padStart(2, "0")}-30-05`,
    );
  });

  it("keeps a dialog that was opened before the close event of the last one arrived", async () => {
    const el = await mount(mockHass());
    el._dialog = { kind: "menu" };
    await settle(el);
    const dialog = root(el).querySelector("dialog")!;
    expect(dialog.open).toBe(true);
    // A late close event while the new dialog is open changes nothing.
    dialog.dispatchEvent(new Event("close"));
    await settle(el);
    expect(el._dialog).toEqual({ kind: "menu" });
    // Closed for real (Escape, form method=dialog): the dialog state goes too.
    dialog.open = false;
    dialog.dispatchEvent(new Event("close"));
    await settle(el);
    expect(el._dialog).toBeNull();
  });

  it("reports a failed export", async () => {
    const mock = mockHass();
    mock.responses["energy_flow_mapper/export"] = { translation_key: "backup_not_found" };
    const el = await mount(mock);
    await el._export(backup);
    await settle(el);
    expect(text(el)).toContain("This backup no longer exists.");
  });

  it("checks an imported file, shows the changes and imports it", async () => {
    const mock = mockHass();
    mock.responses["energy_flow_mapper/import_check"] = {
      valid: true,
      changed: true,
      issues: [{ code: "statistic_missing", severity: "warning", stat: "sensor.tv", details: {} }],
      rejected: null,
      diff: [{ type: "moved", stat: "sensor.tv", from: null, to: "sensor.server" }],
    };
    mock.responses["energy_flow_mapper/import"] = { hash: "hash-4", backup_id: "b4" };
    const el = await mount(mock);
    el._change({ type: "rename", stat: "sensor.sonos", name: "Amp" });
    await el._readImport(new File([JSON.stringify(exportDocument)], "settings.json"));
    await settle(el);
    const dialog = root(el).querySelector("dialog")!;
    expect(dialog.textContent).toContain("Import settings.json");
    expect(dialog.textContent).toContain("TV moved under Server & co");
    expect(dialog.textContent).toContain("Statistic not found");
    expect(dialog.textContent).toContain("unsaved changes will be discarded");
    expect(lastCall(mock, "energy_flow_mapper/import_check")).toMatchObject({
      base_hash: "hash-1",
      document: exportDocument,
    });

    dialog.querySelector<HTMLButtonElement>("button.primary")!.click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/import")).toMatchObject({
      base_hash: "hash-1",
      document: exportDocument,
    });
    expect(el._changes).toEqual([]);
    expect(text(el)).toContain("Imported. The previous settings were backed up.");
    expect(mock.calls.filter((c) => c.type === "energy_flow_mapper/get")).toHaveLength(2);
  });

  it("imports a file with a problem that was already there, after naming it", async () => {
    const mock = mockHass();
    mock.responses["energy_flow_mapper/import_check"] = {
      valid: true,
      changed: true,
      issues: [{ code: "missing_parent", severity: "error", stat: "sensor.sonos", details: {}, existing: true }],
      rejected: null,
      diff: [{ type: "moved", stat: "sensor.tv", from: null, to: "sensor.server" }],
    };
    const el = await mount(mock);
    await el._readImport(new File([JSON.stringify(exportDocument)], "settings.json"));
    await settle(el);
    const dialog = root(el).querySelector("dialog")!;
    expect(dialog.textContent).toContain("already in your energy settings");
    expect(dialog.textContent).not.toContain("Fix these problems first");
    expect(dialog.querySelector<HTMLButtonElement>("button.primary")!.disabled).toBe(false);
  });

  it("does not call old problems harmless when Home Assistant rejects the result", async () => {
    const mock = mockHass();
    mock.responses["energy_flow_mapper/import_check"] = {
      valid: false,
      changed: true,
      issues: [{ code: "duplicate_source", severity: "error", stat: "sensor.tv", details: { count: 2 }, existing: true }],
      rejected: "Grid import used twice",
      diff: [{ type: "moved", stat: "sensor.tv", from: null, to: "sensor.server" }],
    };
    const el = await mount(mock);
    await el._readImport(new File([JSON.stringify(exportDocument)], "settings.json"));
    await settle(el);
    const dialog = root(el).querySelector("dialog")!;
    expect(dialog.textContent).toContain("Grid import used twice");
    expect(dialog.textContent).not.toContain("don't prevent saving");
  });

  it("says when a file holds the current settings", async () => {
    const mock = mockHass();
    mock.responses["energy_flow_mapper/import_check"] = {
      valid: true,
      changed: false,
      issues: [],
      rejected: null,
      diff: [],
    };
    const el = await mount(mock);
    await el._readImport(new File([JSON.stringify(exportDocument)], "same.json"));
    await settle(el);
    const dialog = root(el).querySelector("dialog")!;
    expect(dialog.textContent).toContain("There is nothing to import");
    expect(dialog.querySelector<HTMLButtonElement>("button.primary")!.disabled).toBe(true);
  });

  it("does not import what Home Assistant rejects", async () => {
    const mock = mockHass();
    mock.responses["energy_flow_mapper/import_check"] = {
      valid: false,
      changed: true,
      issues: [],
      rejected: "required key not provided",
      diff: [],
    };
    const el = await mount(mock);
    await el._readImport(new File([JSON.stringify(exportDocument)], "broken.json"));
    await settle(el);
    const dialog = root(el).querySelector("dialog")!;
    expect(dialog.querySelector(".rejected")!.textContent).toContain("required key not provided");
    expect(dialog.querySelector<HTMLButtonElement>("button.primary")!.disabled).toBe(true);
  });

  it("reports files that are not exports", async () => {
    const mock = mockHass();
    mock.responses["energy_flow_mapper/import_check"] = { translation_key: "invalid_import" };
    const el = await mount(mock);
    await el._readImport(new File(["not json"], "notes.txt"));
    await settle(el);
    expect(text(el)).toContain("This file could not be read.");
    expect(lastCall(mock, "energy_flow_mapper/import_check")).toBeUndefined();

    await el._readImport(new File(['{"format": "other"}'], "other.json"));
    await settle(el);
    expect(text(el)).toContain("This file is not an Energy Flow Mapper export.");
    expect(root(el).querySelector("dialog")!.open).toBe(false);
  });

  it("reports a failed import and an import without effect", async () => {
    const mock = mockHass();
    mock.responses["energy_flow_mapper/import"] = { translation_key: "conflict" };
    const el = await mount(mock);
    await el._import(exportDocument);
    await settle(el);
    expect(text(el)).toContain("changed elsewhere");

    mock.responses["energy_flow_mapper/import"] = { hash: "hash-1", backup_id: null };
    await el._import(exportDocument);
    await settle(el);
    expect(text(el)).toContain("Nothing changed");
  });

  it("opens a file picker for JSON files", async () => {
    const el = await mount(mockHass());
    const read = vi.spyOn(el, "_readImport").mockResolvedValue();
    let picker: HTMLInputElement | undefined;
    vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(function (this: HTMLInputElement) {
      picker = this;
    });
    el._pickImportFile();
    expect(picker!.type).toBe("file");
    expect(picker!.accept).toBe(".json,application/json");
    const file = new File(["{}"], "pick.json");
    Object.defineProperty(picker!, "files", { value: [file], configurable: true });
    picker!.dispatchEvent(new Event("change"));
    expect(read).toHaveBeenCalledWith(file);
    // Cancelling the picker leaves nothing to read.
    Object.defineProperty(picker!, "files", { value: [], configurable: true });
    picker!.dispatchEvent(new Event("change"));
    expect(read).toHaveBeenCalledTimes(1);
  });
});

describe("narrow screens", () => {
  it("toggles the sidebar and opens free sensors and details as dialogs", async () => {
    const el = await mount(mockHass(), true);
    const toggled = vi.fn();
    el.addEventListener("hass-toggle-menu", toggled);
    root(el).querySelector<HTMLButtonElement>('button[aria-label="Menu"]')!.click();
    expect(toggled).toHaveBeenCalled();
    expect(root(el).querySelector("aside")).toBeNull();

    expect(root(el).querySelector(".header-actions")).toBeNull();
    root(el).querySelector<HTMLButtonElement>('button[aria-label="More"]')!.click();
    await settle(el);
    expect(root(el).querySelector("dialog")!.textContent).toContain("Backups");
    buttonWith(el, "Free sensors").click();
    await settle(el);
    expect(root(el).querySelector("dialog")!.textContent).toContain("3D printer");

    node(el, "sensor.sonos").click();
    await settle(el);
    expect(root(el).querySelector("dialog")!.textContent).toContain("sensor.sonos_power");
  });

  it("keeps the footer and toast clear of the phone's navigation bar", () => {
    // Home Assistant sets --safe-area-inset-bottom: 0 in a browser, the height of
    // the on-screen buttons or gesture bar in the companion app.
    const css = EnergyFlowMapperPanel.styles.cssText.replace(/\s+/g, " ");
    expect(css).toMatch(
      /\.footer \{[^}]*padding-bottom: calc\(12px \+ var\(--safe-area-inset-bottom, 0px\)\)/,
    );
    // Without a footer the toast keeps the inset free; over the footer, whose
    // height includes the inset, it sits on the footer's measured height.
    expect(css).toMatch(
      /\.toast \{[^}]*bottom: calc\(16px \+ var\(--safe-area-inset-bottom, 0px\)\)/,
    );
    expect(css).toMatch(/\.toast\.over-footer \{[^}]*bottom: calc\(var\(--efm-footer-height, 0px\) \+ 12px\)/);
  });

  it("fits a phone panel into the room Home Assistant leaves between the system bars", () => {
    // Home Assistant pads its custom-panel container by the safe-area insets, so a
    // phone panel that is as tall as the screen made the page scroll by the
    // navigation bar and reserved it twice below the footer.
    const css = EnergyFlowMapperPanel.styles.cssText.replace(/\s+/g, " ");
    expect(css).toMatch(
      /:host\(\[narrow\]\) \{[^}]*height: calc\(100dvh - var\(--safe-area-inset-top, 0px\) - var\(--safe-area-inset-bottom, 0px\)\)/,
    );
    const narrowFooter = /:host\(\[narrow\]\) \.footer \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(narrowFooter).not.toContain("safe-area");
    expect(css).not.toMatch(/\.content\.narrow:not\(\.above-footer\) \{[^}]*safe-area/);
    // The toast is fixed to the screen: on a phone it adds the navigation bar below the footer.
    expect(css).toMatch(
      /:host\(\[narrow\]\) \.toast\.over-footer \{[^}]*bottom: calc\(var\(--efm-footer-height, 0px\) \+ var\(--safe-area-inset-bottom, 0px\) \+ 12px\)/,
    );
  });
});

describe("texts", () => {
  it("translates errors", () => {
    const hass = mockHass("de").hass;
    expect(errorText(hass, { translation_key: "conflict" })).toContain("an anderer Stelle");
    // Groups alone can cause a conflict too.
    for (const [language, word] of [["en", "groups"], ["de", "Gruppen"], ["fr", "groupes"], ["it", "gruppi"]]) {
      expect(errorText(mockHass(language).hass, { translation_key: "conflict" })).toContain(word);
    }
    // A loop also covers moving a group below one of its own devices.
    for (const [language, word] of [["en", "devices"], ["de", "Geräte"], ["fr", "appareils"], ["it", "dispositivi"]]) {
      expect(errorText(mockHass(language).hass, { translation_key: "group_loop" })).toContain(word);
    }
    expect(errorText(hass, { translation_key: "nope", message: "Boom" })).toBe("Fehler: Boom");
    expect(errorText(hass, new Error("x"))).toBe("Fehler: x");
    expect(
      errorText(hass, {
        translation_key: "rejected_by_home_assistant",
        translation_placeholders: { error: "kaputt" },
      }),
    ).toBe("Home Assistant hat die Einstellungen abgelehnt: kaputt");
    expect(errorText(hass, { translation_key: "unknown_device" })).toContain("Verwirf den Entwurf");
  });

  it("describes diff entries", async () => {
    const el = await mount(mockHass());
    expect(el._diffText({ type: "added", stat: "sensor.tv", parent: null })).toBe("TV added");
    expect(el._diffText({ type: "added", stat: "sensor.tv", parent: "sensor.server" })).toBe(
      "TV added under Server & co",
    );
    expect(el._diffText({ type: "removed", stat: "sensor.sonos" })).toBe("Sonos amp removed");
    expect(el._diffText({ type: "moved", stat: "sensor.sonos", to: null })).toBe(
      "Sonos amp moved to the top level",
    );
    expect(el._diffText({ type: "renamed", stat: "sensor.tv", from: "TV", to: "Telly" })).toBe(
      "TV renamed to “Telly”",
    );
    expect(el._diffText({ type: "renamed", stat: "sensor.tv", from: "TV", to: null })).toBe(
      "TV uses the entity name again",
    );
    el._change({ type: "rename", stat: "sensor.sonos", name: "Living room amp" });
    expect(
      el._diffText({ type: "renamed", stat: "sensor.sonos", from: null, to: "Living room amp" }),
    ).toBe("Sonos amp renamed to “Living room amp”");
    expect(el._diffText({ type: "rate", stat: "sensor.tv" })).toBe("Power sensor of TV changed");
    expect(
      el._issueText({ code: "not_energy_unit", severity: "warning", stat: "x", details: { unit: "W" } }),
    ).toBe("Unit W is not an energy unit");
  });
});

describe("diagram", () => {
  function sized(el: EnergyFlowMapperPanel, width: number, height: number): HTMLElement {
    const viewport = root(el).querySelector<HTMLElement>(".viewport")!;
    Object.defineProperty(viewport, "clientWidth", { value: width, configurable: true });
    Object.defineProperty(viewport, "clientHeight", { value: height, configurable: true });
    viewport.getBoundingClientRect = () => ({ left: 0, top: 0 }) as DOMRect;
    return viewport;
  }

  function pointer(type: string, id: number, x: number, y: number): PointerEvent {
    return Object.assign(new Event(type, { bubbles: true }), {
      pointerId: id,
      clientX: x,
      clientY: y,
    }) as unknown as PointerEvent;
  }

  it("fits the diagram into the viewport and zooms with the buttons", async () => {
    const el = await mount(mockHass());
    sized(el, 400, 300);
    expect(el.fit()).toBe(true);
    const { width, height } = el.diagramLayout();
    const k = Math.min(400 / width, 300 / height);
    expect(el._zoom.k).toBeCloseTo(k);
    expect(el._zoom.x).toBeCloseTo((400 - width * k) / 2);
    buttonWith(el, "+").click();
    expect(el._zoom.k).toBeCloseTo(k * 1.25);
    buttonWith(el, "−").click();
    expect(el._zoom.k).toBeCloseTo(k);
    el._zoom = { x: 5, y: 5, k: 2 };
    buttonWith(el, "Fit").click();
    expect(el._zoom.k).toBeCloseTo(k);
  });

  it("stays fitted while the viewport resizes, until the user zooms", async () => {
    const el = await mount(mockHass());
    sized(el, 400, 300);
    el._onViewportResize();
    const small = el._zoom.k;
    sized(el, 800, 600);
    el._onViewportResize();
    expect(el._zoom.k).toBeGreaterThan(small);

    buttonWith(el, "+").click();
    const zoomed = el._zoom;
    sized(el, 400, 300);
    el._onViewportResize();
    expect(el._zoom).toEqual(zoomed);

    buttonWith(el, "Fit").click();
    expect(el._autoFit).toBe(true);
    expect(el._zoom.k).toBeCloseTo(small);
  });

  it("switches between horizontal and vertical, fits again and remembers it", async () => {
    localStorage.clear();
    const el = await mount(mockHass());
    sized(el, 800, 600);
    const buttons = () => [...root(el).querySelectorAll<HTMLButtonElement>(".orientation button")];
    expect(buttons().map((b) => [b.textContent!.trim(), b.getAttribute("aria-pressed")])).toEqual([
      ["Horizontal", "true"],
      ["Vertical", "false"],
    ]);
    const wide = el.diagramLayout();
    el._autoFit = false;
    buttons()[1].click();
    await el.updateComplete;
    const tall = el.diagramLayout();
    expect(tall.width).not.toBe(wide.width);
    expect(buttons()[1].getAttribute("aria-pressed")).toBe("true");
    expect(el._autoFit).toBe(true);
    expect(el._zoom.k).toBeCloseTo(Math.min(800 / tall.width, 600 / tall.height, 1.4));
    // The arrows run sideways: from the right side of Home.
    const home = tall.blocks.find((b) => b.id === "home")!;
    const path = root(el).querySelector('.edge-device[data-from="home"] path')!;
    expect(path.getAttribute("d")).toContain(`M ${home.x + home.w} `);
    // A new panel in this browser opens the same way.
    const again = await mount(mockHass());
    expect(again.diagramLayout().width).toBe(tall.width);
    again.setOrientation("horizontal");
    expect(localStorage.getItem("energy_flow_mapper.orientation")).toBe("horizontal");
    localStorage.clear();
  });

  it("still switches when the browser cannot store it", async () => {
    const el = await mount(mockHass());
    const blocked = () => {
      throw new Error("blocked");
    };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });
    try {
      el.setOrientation("vertical");
      expect(el._orientation).toBe("vertical");
      expect((await mount(mockHass()))._orientation).toBe("horizontal");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("does not fit before the viewport has a size", async () => {
    const el = await mount(mockHass());
    expect(el.fit()).toBe(false);
  });

  it("zooms around a point within the limits", async () => {
    const el = await mount(mockHass());
    el._zoom = { x: 0, y: 0, k: 1 };
    el.zoomAt(100, 50, 2);
    expect(el._zoom).toEqual({ x: -100, y: -50, k: 2 });
    el.zoomAt(0, 0, 100);
    expect(el._zoom.k).toBe(MAX_ZOOM);
    el.zoomAt(0, 0, 0.0001);
    expect(el._zoom.k).toBe(MIN_ZOOM);
  });

  it("zooms with the wheel and pans and pinches with pointers", async () => {
    const el = await mount(mockHass());
    const viewport = sized(el, 400, 300);
    el._zoom = { x: 0, y: 0, k: 1 };
    const wheel = Object.assign(new Event("wheel", { cancelable: true }), {
      deltaY: -100,
      clientX: 0,
      clientY: 0,
    });
    viewport.dispatchEvent(wheel);
    expect(wheel.defaultPrevented).toBe(true);
    expect(el._zoom.k).toBeGreaterThan(1);

    el._zoom = { x: 0, y: 0, k: 1 };
    viewport.dispatchEvent(pointer("pointerdown", 1, 10, 10));
    viewport.dispatchEvent(pointer("pointermove", 1, 30, 25));
    expect(el._zoom).toEqual({ x: 20, y: 15, k: 1 });

    // A second finger: spreading them doubles the zoom.
    viewport.dispatchEvent(pointer("pointerdown", 2, 50, 25));
    viewport.dispatchEvent(pointer("pointermove", 2, 70, 25));
    expect(el._zoom.k).toBeCloseTo(2);
    viewport.dispatchEvent(pointer("pointerup", 1, 30, 25));
    viewport.dispatchEvent(pointer("pointercancel", 2, 70, 25));
    const before = { ...el._zoom };
    viewport.dispatchEvent(pointer("pointermove", 1, 90, 90));
    expect(el._zoom).toEqual(before);
  });

  it("does not pan when a block is pressed", async () => {
    const el = await mount(mockHass());
    sized(el, 400, 300);
    el._zoom = { x: 0, y: 0, k: 1 };
    node(el, "sensor.server").dispatchEvent(pointer("pointerdown", 1, 10, 10));
    root(el).querySelector(".viewport")!.dispatchEvent(pointer("pointermove", 1, 50, 50));
    expect(el._zoom).toEqual({ x: 0, y: 0, k: 1 });
  });

  it("collapses a device with children", async () => {
    const el = await mount(mockHass());
    node(el, "sensor.server").querySelector<HTMLButtonElement>("button.toggle")!.click();
    await settle(el);
    expect(root(el).querySelector('.node[data-stat="sensor.sonos"]')).toBeNull();
    expect(root(el).querySelector(".untracked")).toBeNull();
    node(el, "sensor.server").querySelector<HTMLButtonElement>("button.toggle")!.click();
    await settle(el);
    expect(node(el, "sensor.sonos")).not.toBeNull();
  });

  it("opens the energy settings from a source block", async () => {
    const el = await mount(mockHass());
    const navigated = vi.fn();
    window.addEventListener("location-changed", navigated);
    root(el).querySelector<HTMLButtonElement>('.block.source[data-role="import"]')!.click();
    await settle(el);
    buttonWith(el, "Energy settings").click();
    expect(location.pathname).toBe("/config/energy");
    expect(navigated).toHaveBeenCalled();
    window.removeEventListener("location-changed", navigated);
  });

  it("draws power-scaled, dashed and coloured edges", async () => {
    const el = await mount(mockHass());
    const path = (from: string, to: string) =>
      root(el).querySelector(`.edge[data-from="${from}"][data-to="${to}"] path`)!;
    // The server has the largest power: the widest stroke.
    expect(path("home", "sensor.server").getAttribute("stroke-width")).toBe("8");
    // The TV has no power sensor: thin and dashed.
    expect(path("home", "sensor.tv").getAttribute("stroke-dasharray")).toBe("4 4");
    expect(path("source:0", "home").getAttribute("stroke")).toContain("grid-consumption");
    expect(path("home", "source:1").getAttribute("stroke")).toContain("grid-return");
  });
});

describe("dragging in the diagram", () => {
  it("uses a drag image scaled like the diagram", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const el = await mount(mockHass());
    el._zoom = { x: 0, y: 0, k: 0.5 };
    await settle(el);
    const block = node(el, "sensor.tv");
    Object.defineProperty(block, "offsetWidth", { value: 220, configurable: true });
    Object.defineProperty(block, "offsetHeight", { value: 72, configurable: true });
    block.getBoundingClientRect = () => ({ left: 100, top: 50 }) as DOMRect;
    const dataTransfer = { setData: vi.fn(), setDragImage: vi.fn(), effectAllowed: "" };
    block.dispatchEvent(
      Object.assign(new Event("dragstart", { bubbles: true }), {
        dataTransfer,
        clientX: 120,
        clientY: 60,
      }),
    );
    expect(dataTransfer.setDragImage).toHaveBeenCalledTimes(1);
    const [ghost, x, y] = dataTransfer.setDragImage.mock.calls[0];
    expect(ghost.style.width).toBe("110px");
    expect(ghost.style.height).toBe("36px");
    expect((ghost.firstElementChild as HTMLElement).style.transform).toBe("scale(0.5)");
    expect([x, y]).toEqual([20, 10]);
    expect(root(el).querySelector(".drag-ghost")).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(root(el).querySelector(".drag-ghost")).toBeNull();
  });

  it("keeps the default drag image for free sensors and without support", async () => {
    const el = await mount(mockHass());
    const candidate = root(el).querySelector<HTMLElement>('.candidate[data-stat="sensor.printer"]')!;
    const dataTransfer = { setData: vi.fn(), setDragImage: vi.fn(), effectAllowed: "" };
    candidate.dispatchEvent(Object.assign(new Event("dragstart", { bubbles: true }), { dataTransfer }));
    expect(dataTransfer.setDragImage).not.toHaveBeenCalled();
    const plain = { setData: vi.fn(), effectAllowed: "" };
    node(el, "sensor.tv").dispatchEvent(
      Object.assign(new Event("dragstart", { bubbles: true }), { dataTransfer: plain }),
    );
    expect(el._dragged).toEqual({ kind: "device", stat: "sensor.tv" });
  });
});

describe("drag feedback", () => {
  function startDrag(el: EnergyFlowMapperPanel, stat: string, extra: Record<string, unknown> = {}) {
    const block = node(el, stat);
    Object.defineProperty(block, "offsetWidth", { value: 220, configurable: true });
    Object.defineProperty(block, "offsetHeight", { value: 72, configurable: true });
    block.getBoundingClientRect = () => ({ left: 0, top: 0 }) as DOMRect;
    const dataTransfer = { setData: vi.fn(), setDragImage: vi.fn(), effectAllowed: "" };
    block.dispatchEvent(
      Object.assign(new Event("dragstart", { bubbles: true }), { dataTransfer, ...extra }),
    );
    return dataTransfer;
  }

  it("lifts a larger drag image above the finger on touch", async () => {
    const el = await mount(mockHass());
    el._zoom = { x: 0, y: 0, k: 0.3 };
    await settle(el);
    const press = Object.assign(new Event("pointerdown", { bubbles: true }), {
      pointerId: 1,
      pointerType: "touch",
      clientX: 0,
      clientY: 0,
    });
    node(el, "sensor.tv").dispatchEvent(press);
    expect(el._pointerType).toBe("touch");
    const transfer = startDrag(el, "sensor.tv");
    const [ghost, x, y] = transfer.setDragImage.mock.calls[0];
    expect(ghost.style.width).toBe(`${220 * TOUCH_DRAG_SCALE}px`);
    expect(x).toBeCloseTo((220 * TOUCH_DRAG_SCALE) / 2);
    expect(y).toBeCloseTo(72 * TOUCH_DRAG_SCALE + TOUCH_DRAG_LIFT);
  });

  it("marks the dragged block, valid targets and the target under the pointer", async () => {
    const el = await mount(mockHass());
    startDrag(el, "sensor.server");
    await settle(el);
    expect(root(el).querySelector(".viewport")!.classList.contains("dragging")).toBe(true);
    expect(node(el, "sensor.server").classList.contains("dragged")).toBe(true);
    // The server cannot go below its own child or stay where it is.
    expect(node(el, "sensor.sonos").classList.contains("can-drop")).toBe(false);
    expect(root(el).querySelector(".block.home")!.classList.contains("can-drop")).toBe(false);
    expect(node(el, "sensor.tv").classList.contains("can-drop")).toBe(true);
    node(el, "sensor.tv").dispatchEvent(new Event("dragover", { bubbles: true, cancelable: true }));
    await settle(el);
    expect(node(el, "sensor.tv").classList.contains("drop")).toBe(true);
    node(el, "sensor.server").dispatchEvent(new Event("dragend", { bubbles: true }));
    await settle(el);
    expect(root(el).querySelector(".viewport")!.classList.contains("dragging")).toBe(false);
    expect(root(el).querySelector(".can-drop, .dragged, .drop")).toBeNull();
  });
});

describe("sources", () => {
  function withPower(): Mock {
    const mock = mockHass();
    const snap = snapshot();
    snap.prefs.energy_sources = [
      {
        type: "grid",
        stat_energy_from: "sensor.import",
        stat_energy_to: "sensor.export",
        stat_rate: "sensor.grid_power",
      },
      { type: "solar", stat_energy_from: "sensor.roof", stat_rate: "sensor.roof_power" },
      { type: "solar", stat_energy_from: "sensor.shed" },
    ];
    mock.responses["energy_flow_mapper/get"] = snap;
    // Home Assistant's sign: negative is going to the grid.
    mock.hass.states["sensor.grid_power"] = entity("sensor.grid_power", "-1.2", "kW");
    mock.hass.states["sensor.roof_power"] = entity("sensor.roof_power", "800");
    return mock;
  }

  function sourceBlock(el: EnergyFlowMapperPanel, role: string, nth = 0): HTMLElement {
    return root(el).querySelectorAll<HTMLElement>(`.block.source:not(.placeholder)[data-role="${role}"]`)[nth];
  }

  it("shows the power now on the source blocks", async () => {
    const el = await mount(withPower());
    expect(sourceBlock(el, "import").querySelector(".value")!.textContent).toBe("0 W");
    expect(sourceBlock(el, "export").querySelector(".value")!.textContent).toBe("1.2 kW");
    expect(sourceBlock(el, "production").querySelector(".value")!.textContent).toBe("800 W");
    // A source without a power sensor in the energy settings shows no value.
    expect(sourceBlock(el, "production", 1).querySelector(".value")).toBeNull();
    // Placeholders never show one.
    expect(root(el).querySelector(".block.placeholder .value")).toBeNull();
  });

  it("puts the value in front of the sensor name, like devices, so the role keeps two lines", async () => {
    const el = await mount(withPower());
    const solar = sourceBlock(el, "production");
    const subs = solar.querySelectorAll(".sub");
    expect(subs).toHaveLength(1);
    expect(subs[0].textContent!.replace(/\s+/g, " ").trim()).toMatch(/^800 W · /);
    // Without a value only the sensor name.
    expect(sourceBlock(el, "production", 1).querySelector(".sub")!.textContent!.trim()).not.toContain("·");
    // The role is not forced onto one line any more, and keeps the drop hint as tooltip.
    const css = EnergyFlowMapperPanel.styles.cssText.replace(/\s+/g, " ");
    expect(css).not.toMatch(/\.block\.source \.node-name \{/);
    expect(solar.querySelector(".node-name")!.hasAttribute("title")).toBe(false);
  });

  it("shows no part value for a home meter whose data is late", async () => {
    const mock = withPower();
    const snap = mock.responses["energy_flow_mapper/get"] as Snapshot;
    snap.home_supported = true;
    snap.prefs.energy_sources.push({ type: "home", stat_energy_to: "sensor.main" });
    mock.responses["energy_flow_mapper/energy"] = {
      period: "today",
      start: "2026-11-16T00:00:00+01:00",
      end: "2026-11-16T12:00:00+01:00",
      water_unit: "L",
      energy: { "sensor.main": 2.1, "sensor.import": 3 },
      untracked: {},
      issues: [],
      home: { value: null, basis: null, stale: "sensor.main", untracked: null },
    };
    const el = await mount(mock);
    el.setPeriod("today");
    await settle(el);
    expect(sourceBlock(el, "home").querySelector(".value")).toBeNull();
    expect(sourceBlock(el, "import").querySelector(".value")!.textContent).toBe("3 kWh");
  });

  it("shows the home meter's power now and nothing for a source of an unknown type", async () => {
    const mock = withPower();
    const snap = mock.responses["energy_flow_mapper/get"] as Snapshot;
    snap.home_supported = true;
    snap.prefs.energy_sources.push(
      { type: "home", stat_energy_to: "sensor.main", stat_rate: "sensor.main_power" },
      { type: "heat", stat_energy_from: "sensor.heat", stat_rate: "sensor.roof_power" },
    );
    mock.hass.states["sensor.main_power"] = entity("sensor.main_power", "640");
    mock.responses["energy_flow_mapper/energy"] = {
      period: "week",
      start: "2026-11-09T00:00:00+01:00",
      end: "2026-11-16T00:00:00+01:00",
      water_unit: "L",
      energy: { "sensor.heat": 5 },
      untracked: {},
      issues: [],
    };
    const el = await mount(mock);
    expect(sourceBlock(el, "home").querySelector(".value")!.textContent).toBe("640 W");
    expect(sourceBlock(el, "consumption").querySelector(".value")).toBeNull();
    el.setPeriod("week");
    await settle(el);
    // Its unit is unknown: no value in a period either.
    expect(sourceBlock(el, "consumption").querySelector(".value")).toBeNull();
  });

  it("shows no power for an unavailable power sensor", async () => {
    const mock = withPower();
    mock.hass.states["sensor.roof_power"] = entity("sensor.roof_power", "unavailable");
    const el = await mount(mock);
    expect(sourceBlock(el, "production").querySelector(".value")).toBeNull();
  });

  it("shows the energy of the period on the source blocks", async () => {
    const mock = withPower();
    mock.responses["energy_flow_mapper/energy"] = {
      period: "week",
      start: "2026-11-09T00:00:00+01:00",
      end: "2026-11-16T00:00:00+01:00",
      water_unit: "L",
      energy: { "sensor.import": 12.5, "sensor.export": 3, "sensor.roof": 20 },
      untracked: {},
      issues: [],
    };
    const el = await mount(mock);
    el.setPeriod("week");
    await settle(el);
    expect(sourceBlock(el, "import").querySelector(".value")!.textContent).toBe("12.5 kWh");
    expect(sourceBlock(el, "export").querySelector(".value")!.textContent).toBe("3 kWh");
    expect(sourceBlock(el, "production").querySelector(".value")!.textContent).toBe("20 kWh");
    expect(sourceBlock(el, "production", 1).querySelector(".value")).toBeNull();
  });

  it("assigns a free sensor by dropping it on a placeholder", async () => {
    const mock = mockHass();
    const el = await mount(mock);
    const candidate = root(el).querySelector<HTMLElement>('.candidate[data-stat="sensor.attic"]')!;
    const solar = root(el).querySelector<HTMLElement>('.block.placeholder[data-role="production"]')!;
    const dataTransfer = { setData: vi.fn(), effectAllowed: "" };
    candidate.dispatchEvent(Object.assign(new Event("dragstart", { bubbles: true }), { dataTransfer }));
    await settle(el);
    expect(solar.classList.contains("can-drop")).toBe(true);
    solar.dispatchEvent(new Event("dragover", { bubbles: true, cancelable: true }));
    solar.dispatchEvent(new Event("drop", { bubbles: true, cancelable: true }));
    await settle(el);
    expect(el._changes).toEqual([{ type: "assign_source", role: "production", stat: "sensor.attic" }]);
    // The draft shows it as a source and it is no longer free.
    expect(root(el).querySelector('.block.source[data-role="production"]:not(.placeholder)')).not.toBeNull();
    expect(root(el).querySelector('.candidate[data-stat="sensor.attic"]')).toBeNull();
  });

  it("does not accept devices on sources", async () => {
    const el = await mount(mockHass());
    const solar = root(el).querySelector<HTMLElement>('.block.placeholder[data-role="production"]')!;
    drag(node(el, "sensor.tv"), solar);
    expect(el._changes).toEqual([]);
  });

  it("assigns with the dialog from a placeholder", async () => {
    const el = await mount(mockHass());
    root(el).querySelector<HTMLButtonElement>('.block.placeholder[data-role="production"]')!.click();
    await settle(el);
    expect(root(el).querySelector("dialog")!.textContent).toContain("Assign Solar production");
    root(el).querySelector<HTMLButtonElement>('button.target[data-target="sensor.printer"]')!.click();
    await settle(el);
    expect(el._changes).toEqual([{ type: "assign_source", role: "production", stat: "sensor.printer" }]);
  });

  it("asks for the charging meter of a battery", async () => {
    const el = await mount(mockHass());
    const candidate = root(el).querySelector<HTMLElement>('.candidate[data-stat="sensor.attic"]')!;
    drag(candidate, root(el).querySelector<HTMLElement>('.block.placeholder[data-role="battery"]')!);
    await settle(el);
    const dialog = root(el).querySelector("dialog")!;
    expect(dialog.textContent).toContain("Attic measures discharging");
    // The discharging meter itself is not offered again.
    expect(dialog.querySelector('button.target[data-target="sensor.attic"]')).toBeNull();
    dialog.querySelector<HTMLButtonElement>('button.target[data-target="sensor.printer"]')!.click();
    await settle(el);
    expect(el._changes).toEqual([
      { type: "assign_source", role: "battery", stat: "sensor.attic", stat_to: "sensor.printer" },
    ]);
  });

  it("shows a battery measured per direction, but only HA's settings change it", async () => {
    const mock = mockHass();
    const snap = snapshot();
    snap.prefs.energy_sources = [
      ...snap.prefs.energy_sources.filter((s) => s.type !== "battery"),
      {
        type: "battery",
        stat_energy_from_grid: "sensor.bat_from_grid",
        stat_energy_to_home: "sensor.bat_to_home",
        power_config: { stat_rate_to_home: "sensor.bat_to_home_power" },
      } as never,
    ];
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    expect(root(el).querySelector('.block.source[data-role="from_grid"]')).not.toBeNull();
    root(el).querySelector<HTMLButtonElement>('.block.source[data-role="to_home"]')!.click();
    await settle(el);
    const dialog = root(el).querySelector("dialog")!;
    expect(dialog.textContent).toContain("Battery discharge to home");
    expect(dialog.textContent).toContain("measured per direction");
    const labels = [...dialog.querySelectorAll("button")].map((b) => b.textContent!.trim());
    expect(labels).not.toContain("Remove as source");
    expect(labels.some((l) => l.includes("Power sensor"))).toBe(false);
    expect(labels.some((l) => l.includes("Replace"))).toBe(false);
  });

  it("replaces and removes a grid meter from the source dialog", async () => {
    const el = await mount(mockHass());
    root(el).querySelector<HTMLButtonElement>('.block.source[data-role="export"]')!.click();
    await settle(el);
    const dialog = root(el).querySelector("dialog")!;
    expect(dialog.textContent).toContain("Grid export");
    buttonWith(el, "Replace sensor").click();
    await settle(el);
    root(el).querySelector<HTMLButtonElement>('button.target[data-target="portal:import"]')!.click();
    await settle(el);
    expect(el._changes).toEqual([
      { type: "assign_source", role: "export", stat: "portal:import", replace: "sensor.export" },
    ]);

    root(el).querySelector<HTMLButtonElement>('.block.source[data-role="import"]')!.click();
    await settle(el);
    expect(text(el)).not.toContain("last meter");
    buttonWith(el, "Remove as source").click();
    await settle(el);
    expect(el._changes.at(-1)).toEqual({ type: "unassign_source", stat: "sensor.import", role: "import" });
    expect(root(el).querySelector('.block.placeholder[data-role="import"]')).not.toBeNull();

    // The export meter is now the last one: removing it removes the connection.
    root(el).querySelector<HTMLButtonElement>('.block.source[data-role="export"]')!.click();
    await settle(el);
    expect(root(el).querySelector("dialog")!.textContent).toContain("last meter of this grid connection");
  });

  it("replaces the meter of the grid connection it was dropped on", async () => {
    const mock = mockHass();
    const snap = snapshot();
    snap.prefs.energy_sources = [
      { type: "grid", stat_energy_from: "sensor.import", stat_energy_to: null },
      { type: "grid", stat_energy_from: "sensor.import2", stat_energy_to: null },
    ];
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    const imports = root(el).querySelectorAll<HTMLElement>('.block.source[data-role="import"]');
    const candidate = root(el).querySelector<HTMLElement>('.candidate[data-stat="sensor.attic"]')!;
    drag(candidate, imports[1]);
    await settle(el);
    expect(el._changes).toEqual([
      { type: "assign_source", role: "import", stat: "sensor.attic", replace: "sensor.import2" },
    ]);
    expect(el.draftSources.map((s) => s.stat_energy_from)).toEqual(["sensor.import", "sensor.attic"]);
  });

  it("lists all free sensors in the source dialog, whatever the search", async () => {
    const el = await mount(mockHass());
    el._search = "nothing matches this";
    root(el).querySelector<HTMLButtonElement>('.block.placeholder[data-role="production"]')!.click();
    await settle(el);
    expect(root(el).querySelector('dialog button.target[data-target="sensor.printer"]')).not.toBeNull();
  });

  it("offers assigning on solar blocks; gas has its own tab", async () => {
    const mock = mockHass();
    const snap = snapshot();
    snap.prefs.energy_sources = [
      { type: "solar", stat_energy_from: "sensor.pv" },
      { type: "gas", stat_energy_from: "sensor.gas" },
    ];
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    root(el).querySelector<HTMLButtonElement>('.block.source[data-role="production"]:not(.placeholder)')!.click();
    await settle(el);
    expect(root(el).querySelector("dialog")!.textContent).toContain("Assign sensor");
    expect(root(el).querySelector('.block.source[data-role="gas"]')).toBeNull();
  });

  it("describes source changes", async () => {
    const el = await mount(mockHass());
    expect(el._diffText({ type: "source_added", stat: "sensor.attic", role: "production" })).toBe(
      "Attic assigned as Solar production",
    );
    expect(el._diffText({ type: "source_removed", stat: "sensor.import", role: "import" })).toBe(
      "Grid import removed as Grid import",
    );
    expect(el._roleLabel("weird")).toBe("weird");
    expect(el._roleLabel(undefined)).toBe("");
    expect(el._summaryText({ source_added: 2 })).toBe("2 assigned as source");
    // A changed power sensor of a source, like the `source_rate` entry of hierarchy.diff.
    expect(el._diffText({ type: "source_rate", stat: "sensor.import", role: "import" })).toBe(
      "Power sensor of Grid import (Grid import) changed",
    );
    expect(el._diffText({ type: "source_rate", stat: "sensor.attic", role: "gas" })).toBe(
      "Flow sensor of Attic (Gas) changed",
    );
    expect(el._summaryText({ source_rate: 1 })).toBe("1 source(s) with new power or flow sensor");
    expect(assignRole("charge")).toBe("battery");
    expect(assignRole("consumption")).toBeNull();
  });
});

describe("power-only sensors and external statistics", () => {
  it("lists power-only sensors and creates a meter", async () => {
    const mock = mockHass();
    mock.responses["energy_flow_mapper/create_integral"] = {
      entity_id: "sensor.ups_power_energy",
      stat_rate: "sensor.ups_power",
    };
    const el = await mount(mock);
    const row = root(el).querySelector<HTMLElement>('.power-only li[data-stat="sensor.ups_power"]')!;
    expect(row.textContent).toContain("UPS power");
    row.querySelector("button")!.click();
    await settle(el);
    expect(root(el).querySelector("dialog")!.textContent).toContain("UPS power Energy");
    root(el).querySelector<HTMLButtonElement>("dialog button.primary")!.click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/create_integral")).toMatchObject({
      power_entity_id: "sensor.ups_power",
      name: "UPS power Energy",
    });
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.ups_power_energy", parent: null, stat_rate: "sensor.ups_power" },
    ]);
    expect(text(el)).toContain("created and added to the draft");
    // The power sensor is now used as stat_rate in the draft.
    expect(root(el).querySelector(".power-only")).toBeNull();
  });

  it("reports a failed meter", async () => {
    const mock = mockHass();
    mock.responses["energy_flow_mapper/create_integral"] = { translation_key: "integral_failed" };
    const el = await mount(mock);
    await el._createMeter("sensor.ups_power");
    await settle(el);
    expect(text(el)).toContain("could not be created");
    expect(el._changes).toEqual([]);
  });

  it("labels external statistics and created helpers", async () => {
    const mock = mockHass();
    const snap = snapshot();
    snap.stats["sensor.server"].created_helper = true;
    snap.candidates[0].created_helper = true;
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    const external = root(el).querySelector('.candidate[data-stat="portal:import"]')!;
    expect(external.textContent).toContain("External statistic");
    const printer = root(el).querySelector('.candidate[data-stat="sensor.printer"]')!;
    expect(printer.textContent).toContain("Created by Energy Flow Mapper");
    node(el, "sensor.server").click();
    await settle(el);
    expect(text(el)).toContain("Helper Created by Energy Flow Mapper");
  });
});

describe("energy in a period", () => {
  function energyResponse(msg: { period: string }) {
    return {
      period: msg.period,
      start: "2026-10-17T00:00:00+02:00",
      end: "2026-10-23T15:00:00+02:00",
      energy: { "sensor.server": 12.5, "sensor.sonos": 14, "sensor.tv": 0.42 },
      untracked: { "sensor.server": -1.5 },
      issues: [
        {
          code: "children_exceed_parent",
          severity: "warning",
          stat: "sensor.server",
          details: { parent: 12.5, children: 14, excess: 1.5 },
        },
      ],
    };
  }

  it("switches to kWh, shows untracked energy and the warning", async () => {
    const mock = mockHass();
    mock.responses["energy_flow_mapper/energy"] = energyResponse;
    const el = await mount(mock);
    expect(root(el).querySelector('.periods button[data-period="now"]')!.getAttribute("aria-pressed")).toBe(
      "true",
    );
    root(el).querySelector<HTMLButtonElement>('.periods button[data-period="week"]')!.click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/energy")).toEqual({
      type: "energy_flow_mapper/energy",
      period: "week",
    });
    expect(node(el, "sensor.server").textContent).toContain("12.5 kWh");
    expect(node(el, "sensor.tv").textContent).toContain("420 Wh");
    expect(root(el).querySelector(".untracked")!.textContent).toContain("-1.5 kWh");
    expect(root(el).querySelector(".block.home")!.textContent).toContain("12.9 kWh measured");
    // The warning marks the server; the details show the energy.
    expect(node(el, "sensor.server").querySelector(".badge")!.getAttribute("title")).toBe(
      "Its child devices use more than this device",
    );
    node(el, "sensor.server").click();
    await settle(el);
    expect(text(el)).toContain("Energy in period 12.5 kWh");
    expect(text(el)).toContain("Power now 50 W");
    // Arrow width follows the energy: the Sonos amp has the most.
    const path = root(el).querySelector('.edge[data-from="sensor.server"][data-to="sensor.sonos"] path')!;
    expect(path.getAttribute("stroke-width")).toBe("8");

    root(el).querySelector<HTMLButtonElement>('.periods button[data-period="now"]')!.click();
    await settle(el);
    expect(node(el, "sensor.server").textContent).toContain("50 W");
    expect(node(el, "sensor.server").querySelector(".badge")).toBeNull();
  });

  it("asks for the draft's energy and shows a loading hint", async () => {
    const mock = mockHass();
    let resolve: (value: unknown) => void = () => undefined;
    mock.responses["energy_flow_mapper/energy"] = () => new Promise((r) => (resolve = r));
    const el = await mount(mock);
    el._change({ type: "remove", stat: "sensor.tv" });
    el.setPeriod("today");
    await settle(el);
    expect(text(el)).toContain("Loading consumption");
    expect(lastCall(mock, "energy_flow_mapper/energy")).toMatchObject({
      period: "today",
      base_hash: "hash-1",
      changes: [{ type: "remove", stat: "sensor.tv" }],
    });
    resolve(energyResponse({ period: "today" }));
    await settle(el);
    expect(text(el)).not.toContain("Loading consumption");
  });

  it("ignores outdated answers", async () => {
    const mock = mockHass();
    const pending: ((value: unknown) => void)[] = [];
    mock.responses["energy_flow_mapper/energy"] = () => new Promise((r) => pending.push(r));
    const el = await mount(mock);
    el.setPeriod("week");
    el.setPeriod("month");
    await settle(el);
    pending[1](energyResponse({ period: "month" }));
    pending[0](energyResponse({ period: "week" }));
    await settle(el);
    expect(el._energy?.period).toBe("month");
  });

  it("reports errors of the current request only", async () => {
    const mock = mockHass();
    mock.responses["energy_flow_mapper/energy"] = { translation_key: "not_loaded" };
    const el = await mount(mock);
    el.setPeriod("today");
    await settle(el);
    expect(text(el)).toContain("not loaded");
    expect(el._energy).toBeNull();
  });

  it("refreshes after saving and discarding", async () => {
    const mock = mockHass();
    mock.responses["energy_flow_mapper/energy"] = energyResponse;
    const el = await mount(mock);
    el.setPeriod("week");
    await settle(el);
    const before = mock.calls.filter((c) => c.type === "energy_flow_mapper/energy").length;
    el._change({ type: "remove", stat: "sensor.tv" });
    el._discard();
    await settle(el);
    expect(mock.calls.filter((c) => c.type === "energy_flow_mapper/energy").length).toBe(before + 2);
  });
});

describe("water", () => {
  function waterMock(): Mock {
    const mock = mockHass();
    const snap = snapshot();
    snap.prefs.energy_sources.push({
      type: "water",
      stat_energy_from: "sensor.water_main",
      stat_cost: null,
      number_energy_price: 2,
    });
    snap.prefs.device_consumption_water = [
      { stat_consumption: "sensor.house_water", stat_rate: "sensor.house_flow" },
      {
        stat_consumption: "sensor.shower",
        stat_rate: "sensor.shower_flow",
        included_in_stat: "sensor.house_water",
      },
    ];
    const water = { unit: "m³", device_class: "water" };
    snap.stats["sensor.water_main"] = info("sensor.water_main", "Water main", water);
    snap.stats["sensor.house_water"] = info("sensor.house_water", "House water", water);
    snap.stats["sensor.shower"] = info("sensor.shower", "Shower", water);
    mock.responses["energy_flow_mapper/get"] = snap;
    // 0.5 m³/h are 8.33 L/min.
    mock.hass.states["sensor.house_flow"] = entity("sensor.house_flow", "0.5", "m³/h");
    mock.hass.states["sensor.shower_flow"] = entity("sensor.shower_flow", "6", "L/min");
    return mock;
  }

  async function waterTab(mock: Mock): Promise<EnergyFlowMapperPanel> {
    const el = await mount(mock);
    root(el).querySelector<HTMLButtonElement>('.tabs button[data-tab="water"]')!.click();
    await settle(el);
    return el;
  }

  it("shows the water meter's flow now and its volume in a period", async () => {
    const mock = waterMock();
    const snap = mock.responses["energy_flow_mapper/get"] as Snapshot;
    snap.prefs.energy_sources = snap.prefs.energy_sources.map((s) =>
      s.type === "water" ? { ...s, stat_rate: "sensor.main_flow" } : s,
    );
    mock.hass.states["sensor.main_flow"] = entity("sensor.main_flow", "0.6", "m³/h");
    mock.responses["energy_flow_mapper/energy"] = {
      period: "week",
      start: "2026-11-09T00:00:00+01:00",
      end: "2026-11-16T00:00:00+01:00",
      water_unit: "L",
      energy: { "sensor.water_main": 1250 },
      untracked: {},
      issues: [],
    };
    const el = await waterTab(mock);
    const meter = () => root(el).querySelector('.block.source[data-role="water"] .value')!.textContent;
    // 0.6 m³/h are 10 L/min.
    expect(meter()).toBe("10 L/min");
    el.setPeriod("week");
    await settle(el);
    // Like the devices: a large volume in m³.
    expect(meter()).toBe("1.25 m³");
  });

  it("shows water devices, meters and free water meters in their own tab", async () => {
    const mock = waterMock();
    const el = await mount(mock);
    expect(root(el).querySelector('.block.source[data-role="water"]')).toBeNull();
    const tab = root(el).querySelector<HTMLButtonElement>('.tabs button[data-tab="water"]')!;
    expect(tab.getAttribute("aria-selected")).toBe("false");
    el._selected = "sensor.server";
    tab.click();
    await settle(el);
    expect(tab.getAttribute("aria-selected")).toBe("true");
    expect(el._selected).toBeNull();
    expect(root(el).querySelector(".diagram-card h2")!.textContent).toBe("Water flow");
    expect(node(el, "sensor.house_water").textContent).toContain("8.33 L/min");
    expect(node(el, "sensor.shower").textContent).toContain("6 L/min");
    expect(root(el).querySelector(".untracked")!.textContent).toContain("2.33 L/min");
    expect(root(el).querySelector('.node[data-stat="sensor.server"]')).toBeNull();
    // The water meter flows into Home; with a meter there is no placeholder.
    expect(root(el).querySelector('.block.source[data-role="water"]')!.textContent).toContain("Water main");
    expect(root(el).querySelectorAll(".placeholder").length).toBe(0);
    expect(text(el)).toContain("Water meters that are not in the energy dashboard yet.");
    expect(text(el)).toContain("Garden tap");
    expect(text(el)).not.toContain("3D printer");
    expect(text(el)).not.toContain("Power only");
    node(el, "sensor.house_water").click();
    await settle(el);
    expect(text(el)).toContain("Flow sensor sensor.house_flow");
    expect(text(el)).toContain("Flow now 8.33 L/min");
    // Switching to the same tab changes nothing.
    el.setTab("water");
    expect(el._selected).toBe("sensor.house_water");
  });

  it("adds and moves water devices in the water list", async () => {
    const el = await waterTab(waterMock());
    const tap = root(el).querySelector<HTMLElement>('.candidate[data-stat="sensor.tap"]')!;
    drag(tap, node(el, "sensor.shower"));
    await settle(el);
    drag(node(el, "sensor.shower"), root(el).querySelector<HTMLElement>(".block.home")!);
    await settle(el);
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.tap", parent: "sensor.shower", stat_rate: "sensor.tap_flow", kind: "water" },
      { type: "move", stat: "sensor.shower", parent: null, kind: "water" },
    ]);
    expect(node(el, "sensor.tap")).not.toBeNull();
    // The add dialog names the flow sensor.
    el._changes = [];
    await settle(el);
    root(el).querySelector<HTMLElement>('.candidate[data-stat="sensor.tap"] button')!.click();
    await settle(el);
    expect(root(el).querySelector("dialog")!.textContent).toContain("Flow sensor: sensor.tap_flow");
    root(el).querySelector<HTMLButtonElement>('button.target[data-target="__home__"]')!.click();
    await settle(el);
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.tap", parent: null, stat_rate: "sensor.tap_flow", kind: "water" },
    ]);
    // Electricity is not touched by water changes.
    el.setTab("electricity");
    await settle(el);
    expect(root(el).querySelector('.node[data-stat="sensor.tap"]')).toBeNull();
    expect(node(el, "sensor.server")).not.toBeNull();
  });

  it("renames and removes water devices with the menu", async () => {
    const el = await waterTab(waterMock());
    const actions = () =>
      node(el, "sensor.shower").querySelector<HTMLButtonElement>('button[aria-label^="Actions"]')!;
    actions().click();
    await settle(el);
    buttonWith(el, "Move to").click();
    await settle(el);
    root(el).querySelector<HTMLButtonElement>('button.target[data-target="__home__"]')!.click();
    await settle(el);
    actions().click();
    await settle(el);
    buttonWith(el, "Rename").click();
    await settle(el);
    el._renameValue = "Bath";
    buttonWith(el, "OK").click();
    await settle(el);
    actions().click();
    await settle(el);
    buttonWith(el, "Remove from the energy dashboard").click();
    await settle(el);
    expect(el._changes).toEqual([
      { type: "move", stat: "sensor.shower", parent: null, kind: "water" },
      { type: "rename", stat: "sensor.shower", name: "Bath", kind: "water" },
      { type: "remove", stat: "sensor.shower", kind: "water" },
    ]);
  });

  it("replaces, removes and assigns water meters", async () => {
    const el = await waterTab(waterMock());
    root(el).querySelector<HTMLButtonElement>('.block.source[data-role="water"]')!.click();
    await settle(el);
    buttonWith(el, "Replace sensor").click();
    await settle(el);
    expect(root(el).querySelector("dialog")!.textContent).toContain("Pick a free water meter.");
    root(el).querySelector<HTMLButtonElement>('button.target[data-target="sensor.tap"]')!.click();
    await settle(el);
    expect(el._changes).toEqual([
      { type: "assign_source", role: "water", stat: "sensor.tap", replace: "sensor.water_main" },
    ]);
    // The draft already shows the new meter; remove it again.
    root(el).querySelector<HTMLButtonElement>('.block.source[data-role="water"]')!.click();
    await settle(el);
    buttonWith(el, "Remove as source").click();
    await settle(el);
    expect(el._changes.at(-1)).toEqual({ type: "unassign_source", stat: "sensor.tap", role: "water" });
    // Without a water meter the placeholder offers one; dropping adds it.
    const placeholder = root(el).querySelector<HTMLElement>('.block.placeholder[data-role="water"]')!;
    expect(placeholder.textContent!.trim()).toBe("+ Water");
    drag(root(el).querySelector<HTMLElement>('.candidate[data-stat="sensor.tap"]')!, placeholder);
    await settle(el);
    expect(el._changes.at(-1)).toEqual({ type: "assign_source", role: "water", stat: "sensor.tap" });
  });

  it("shows water in litres and m³ for a period, or in gallons", async () => {
    const mock = waterMock();
    mock.responses["energy_flow_mapper/energy"] = (msg: { period: string }) => ({
      period: msg.period,
      start: "2026-10-17T00:00:00+02:00",
      end: "2026-10-23T15:00:00+02:00",
      energy: { "sensor.house_water": 1500, "sensor.shower": 400 },
      water_unit: "L",
      untracked: { "sensor.house_water": 1100 },
      issues: [
        {
          code: "children_exceed_parent",
          severity: "warning",
          stat: "sensor.server",
          details: {},
          kind: "electricity",
        },
      ],
    });
    const el = await waterTab(mock);
    el.setPeriod("week");
    await settle(el);
    expect(node(el, "sensor.house_water").textContent).toContain("1.5 m³");
    expect(node(el, "sensor.shower").textContent).toContain("400 L");
    expect(root(el).querySelector(".untracked")!.textContent).toContain("1.1 m³");
    node(el, "sensor.shower").click();
    await settle(el);
    expect(text(el)).toContain("Water in period 400 L");
    // An electricity warning does not mark a water device.
    expect(root(el).querySelector(".badge")).toBeNull();

    const us = waterMock();
    us.hass.config = { unit_system: { volume: "gal" } };
    const el2 = await waterTab(us);
    expect(node(el2, "sensor.shower").textContent).toContain("1.59 gal/min");
  });

  it("marks issues and diff lines of water devices", async () => {
    const mock = waterMock();
    const snap = mock.responses["energy_flow_mapper/get"] as Snapshot;
    snap.issues = [
      { code: "not_water_unit", severity: "warning", stat: "sensor.shower", details: { unit: "kWh" }, kind: "water" },
    ];
    const el = await waterTab(mock);
    expect(node(el, "sensor.shower").querySelector(".badge")!.getAttribute("title")).toBe(
      "Unit kWh is not a water unit",
    );
    expect(el._diffText({ type: "added", stat: "sensor.tap", parent: null, kind: "water" })).toBe(
      "Water: Garden tap added",
    );
    expect(el._diffText({ type: "rate", stat: "sensor.shower", kind: "water" })).toBe(
      "Water: Flow sensor of Shower changed",
    );
    expect(el._diffText({ type: "removed", stat: "sensor.house_water", kind: "water" })).toBe(
      "Water: House water removed",
    );
    expect(el._diffText({ type: "source_added", stat: "sensor.tap", role: "water" })).toBe(
      "Garden tap assigned as Water",
    );
    // Electricity entries read as before.
    expect(el._diffText({ type: "rate", stat: "sensor.tv", kind: "electricity" })).toBe(
      "Power sensor of TV changed",
    );
  });
});

describe("gas", () => {
  function gasMock(): Mock {
    const mock = mockHass();
    const snap = snapshot();
    snap.prefs.energy_sources.push({
      type: "gas",
      stat_energy_from: "sensor.gas",
      stat_rate: "sensor.gas_flow",
      number_energy_price: 1.2,
    });
    snap.stats["sensor.gas"] = info("sensor.gas", "Gas meter", { unit: "m³", device_class: "gas" });
    snap.gas_candidates = [
      { ...info("sensor.boiler_gas", "Boiler gas", { unit: "m³", device_class: "gas" }), power: null },
    ];
    mock.responses["energy_flow_mapper/get"] = snap;
    mock.hass.states["sensor.gas_flow"] = entity("sensor.gas_flow", "0.42", "m³/h");
    return mock;
  }

  it("has its own tab with the gas meters and free gas sensors", async () => {
    const mock = gasMock();
    const snap = mock.responses["energy_flow_mapper/get"] as Snapshot;
    // Before Home Assistant 2026.12: no gas devices, even with gas flow sensors.
    snap.gas_devices_supported = false;
    snap.gas_flow_candidates = [info("sensor.heater_flow", "Heater flow", { unit: "m³/h" })];
    const el = await mount(mock);
    expect(el.diagramLayout().blocks.some((b) => b.role === "gas")).toBe(false);
    root(el).querySelector<HTMLButtonElement>('.tabs button[data-tab="gas"]')!.click();
    await settle(el);
    expect(el._tab).toBe("gas");
    const blocks = el.diagramLayout().blocks;
    expect(blocks.filter((b) => b.kind === "source").map((b) => b.stat)).toEqual(["sensor.gas"]);
    expect(blocks.some((b) => b.kind === "device" || b.kind === "placeholder")).toBe(false);
    const candidates = [...root(el).querySelectorAll(".candidate")].map((c) => c.getAttribute("data-stat"));
    expect(candidates).toEqual(["sensor.boiler_gas"]);
    // The gas flow now, read from the meter's flow sensor.
    expect(root(el).querySelector('.block.source[data-role="gas"]')!.textContent).toContain("0.42 m³/h");
    expect(root(el).querySelector(".diagram-card h2")!.textContent).toBe("Gas meters");
    expect(text(el)).toContain("Gas devices need Home Assistant 2026.12 or newer");
    expect(text(el)).not.toContain("Flow only");
    expect(text(el)).not.toContain("Heater flow");
    expect(root(el).querySelector(".select-mode")).toBeNull();
    expect(root(el).querySelector(".types-toggle")).toBeNull();
    expect(el.draft).toEqual([]);
    expect(el._groups).toEqual([]);
  });

  it("offers a gas placeholder without a gas meter", async () => {
    const mock = mockHass();
    mock.responses["energy_flow_mapper/get"] = {
      ...snapshot(),
      gas_candidates: [{ ...info("sensor.boiler_gas", "Boiler gas", { unit: "m³" }), power: null }],
    };
    const el = await mount(mock);
    el.setTab("gas");
    await settle(el);
    const placeholder = root(el).querySelector<HTMLButtonElement>('.block.placeholder[data-role="gas"]')!;
    expect(placeholder.textContent).toContain("+ Gas");
    placeholder.click();
    await settle(el);
    expect(root(el).querySelector("dialog")!.textContent).toContain("Pick a free gas meter");
    root(el).querySelector<HTMLButtonElement>('dialog [data-target="sensor.boiler_gas"]')!.click();
    await settle(el);
    expect(el._changes).toEqual([{ type: "assign_source", role: "gas", stat: "sensor.boiler_gas" }]);
  });

  it("adds, replaces and removes gas meters", async () => {
    const el = await mount(gasMock());
    el.setTab("gas");
    await settle(el);
    root(el).querySelector<HTMLButtonElement>('.candidate[data-stat="sensor.boiler_gas"] button')!.click();
    await settle(el);
    expect(el._changes).toEqual([{ type: "assign_source", role: "gas", stat: "sensor.boiler_gas" }]);
    const gas = () => el.draftSources.filter((s) => s.type === "gas");
    expect(gas().map((s) => s.stat_energy_from)).toEqual(["sensor.gas", "sensor.boiler_gas"]);
    el._undoChange();
    await settle(el);

    // A free gas meter goes onto a gas meter (replacing it), never below Home.
    el._dragged = { kind: "candidate", stat: "sensor.boiler_gas" };
    expect((el._snapshot as Snapshot).gas_devices_supported).toBeUndefined();
    expect(el._canDrop("__home__")).toBe(false);
    const block = el.diagramLayout().blocks.find((b) => b.stat === "sensor.gas")!;
    el._drop(`src:gas:${block.id}`);
    await settle(el);
    expect(el._changes).toEqual([
      { type: "assign_source", role: "gas", stat: "sensor.boiler_gas", replace: "sensor.gas" },
    ]);
    expect(gas()).toEqual([
      expect.objectContaining({ stat_energy_from: "sensor.boiler_gas", number_energy_price: 1.2 }),
    ]);

    root(el).querySelector<HTMLButtonElement>('.block.source[data-role="gas"]')!.click();
    await settle(el);
    buttonWith(el, "Remove as source").click();
    await settle(el);
    expect(el._changes.at(-1)).toEqual({ type: "unassign_source", stat: "sensor.boiler_gas", role: "gas" });
    expect(gas()).toEqual([]);
  });

  it("shows the gas used in a period, by volume or by energy", async () => {
    const mock = gasMock();
    const snap = mock.responses["energy_flow_mapper/get"] as Snapshot;
    snap.prefs.energy_sources.push({ type: "gas", stat_energy_from: "sensor.gas_kwh" });
    snap.stats["sensor.gas_kwh"] = info("sensor.gas_kwh", "Gas kWh");
    mock.responses["energy_flow_mapper/energy"] = {
      period: "week",
      start: "",
      end: "",
      energy: { "sensor.gas": 3.5, "sensor.gas_kwh": 41 },
      water_unit: "L",
      gas_unit: "m³",
      untracked: {},
      issues: [],
    };
    const el = await mount(mock);
    el.setTab("gas");
    el.setPeriod("week");
    await settle(el);
    const blocks = [...root(el).querySelectorAll('.block.source[data-role="gas"]')].map((b) => b.textContent);
    expect(blocks[0]).toContain("3.5 m³");
    expect(blocks[1]).toContain("41 kWh");
  });

  it("offers the gas meter the flow sensors without a meter, as before", async () => {
    const mock = gasMock();
    const snap = mock.responses["energy_flow_mapper/get"] as Snapshot;
    // Older backends send no gas flow sensors (or an empty list) before 2026.12.
    snap.flow_candidates = [info("sensor.tap_flow", "Tap flow", { unit: "L/min" })];
    snap.gas_flow_candidates = [];
    const el = await mount(mock);
    el.setTab("gas");
    await settle(el);
    expect(el._powerOptions("sensor.gas").map((o) => o.entity_id)).toEqual(["sensor.tap_flow"]);
  });

  it("puts Home Assistant's gas messages in the gas tab", async () => {
    const mock = gasMock();
    (mock.responses["energy_flow_mapper/get"] as Snapshot).ha_issues = [
      { stat: "sensor.gas", kind: "gas", type: "entity_unavailable", placeholders: null, entities: [] },
    ];
    const el = await mount(mock);
    el.setTab("gas");
    await settle(el);
    expect(root(el).querySelector('.block.source[data-role="gas"] .badge')).not.toBeNull();
  });
});

describe("gas devices (Home Assistant 2026.12)", () => {
  const GAS = { unit: "m³", device_class: "gas" };

  function gasMock(): Mock {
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
    // 0.42 m³/h are 7 L/min; 2 L/min are 0.12 m³/h.
    mock.hass.states["sensor.boiler_flow"] = entity("sensor.boiler_flow", "0.42", "m³/h");
    mock.hass.states["sensor.stove_flow"] = entity("sensor.stove_flow", "2", "L/min");
    mock.hass.states["sensor.main_gas_flow"] = entity("sensor.main_gas_flow", "0.5", "m³/h");
    return mock;
  }

  async function gasTab(mock: Mock): Promise<EnergyFlowMapperPanel> {
    const el = await mount(mock);
    root(el).querySelector<HTMLButtonElement>('.tabs button[data-tab="gas"]')!.click();
    await settle(el);
    return el;
  }

  function dialogEl(el: EnergyFlowMapperPanel): HTMLDialogElement {
    return root(el).querySelector("dialog")!;
  }

  function meter(entity_id: string, deviceClass = "gas"): HassEntity {
    return {
      entity_id,
      state: "12.5",
      attributes: { unit_of_measurement: "m³", device_class: deviceClass, state_class: "total_increasing" },
    };
  }

  it("gives no untracked value where m³ and kWh meet", async () => {
    const mock = gasMock();
    const snap = mock.responses["energy_flow_mapper/get"] as Snapshot;
    snap.stats["sensor.stove"] = info("sensor.stove", "Stove", { unit: "kWh", device_class: "energy" });
    mock.responses["energy_flow_mapper/energy"] = {
      period: "week",
      start: "2026-11-09T00:00:00+01:00",
      end: "2026-11-16T00:00:00+01:00",
      water_unit: "L",
      gas_unit: "m³",
      energy: { "sensor.boiler": 5, "sensor.stove": 45, "sensor.gas_main": 9 },
      untracked: {},
      issues: [],
    };
    const el = await gasTab(mock);
    el.setPeriod("week");
    await settle(el);
    expect(node(el, "sensor.boiler").textContent).toContain("5 m³");
    expect(node(el, "sensor.stove").textContent).toContain("45 kWh");
    // 5 m³ − 45 kWh would be −40: no untracked value is shown.
    expect(root(el).querySelector(".untracked")?.textContent ?? "").not.toContain("40");
  });

  it("shows gas devices, meters and free gas meters in the gas tab", async () => {
    const el = await gasTab(gasMock());
    expect(root(el).querySelector(".diagram-card h2")!.textContent).toBe("Gas flow");
    expect(node(el, "sensor.boiler").textContent).toContain("0.42 m³/h");
    expect(node(el, "sensor.stove").textContent).toContain("0.12 m³/h");
    expect(root(el).querySelector(".untracked")!.textContent).toContain("0.3 m³/h");
    expect(root(el).querySelector('.node[data-stat="sensor.server"]')).toBeNull();
    // The gas meter flows into Home; with a meter there is no placeholder.
    expect(root(el).querySelector('.block.source[data-role="gas"]')!.textContent).toContain("Gas main");
    expect(root(el).querySelectorAll(".placeholder").length).toBe(0);
    expect(text(el)).toContain("Gas meters that are not in the energy dashboard yet.");
    expect(text(el)).not.toContain("2026.12");
    expect(text(el)).toContain("Dryer gas");
    expect(text(el)).not.toContain("Garden tap");
    // Flow sensors without a gas meter, from the gas list (no gallons).
    expect(text(el)).toContain("Flow only");
    expect(text(el)).toContain("These flow sensors have no gas meter.");
    expect(text(el)).toContain("Heater flow");
    // Groups and marks work like in the other tabs.
    expect(root(el).querySelector(".select-mode")).not.toBeNull();
    expect(root(el).querySelector(".suggest-groups")).not.toBeNull();
    expect(root(el).querySelector(".types-toggle")).not.toBeNull();
    node(el, "sensor.boiler").click();
    await settle(el);
    expect(text(el)).toContain("Flow sensor sensor.boiler_flow");
    expect(text(el)).toContain("Flow now 0.42 m³/h");

    const us = gasMock();
    us.hass.config = { unit_system: { volume: "gal" } };
    const el2 = await gasTab(us);
    // 7 L/min are 14.8 ft³/h: gas never in gallons.
    expect(node(el2, "sensor.boiler").textContent).toContain("14.8 ft³/h");
  });

  it("adds and moves gas devices in the gas list", async () => {
    const el = await gasTab(gasMock());
    const dryer = root(el).querySelector<HTMLElement>('.candidate[data-stat="sensor.dryer_gas"]')!;
    drag(dryer, node(el, "sensor.stove"));
    await settle(el);
    drag(node(el, "sensor.stove"), root(el).querySelector<HTMLElement>(".block.home")!);
    await settle(el);
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.dryer_gas", parent: "sensor.stove", stat_rate: "sensor.dryer_flow", kind: "gas" },
      { type: "move", stat: "sensor.stove", parent: null, kind: "gas" },
    ]);
    expect(el.draftOf("gas").map((d) => d.stat_consumption)).toContain("sensor.dryer_gas");
    // «Add» opens the add dialog, which names the flow sensor.
    el._changes = [];
    await settle(el);
    root(el).querySelector<HTMLElement>('.candidate[data-stat="sensor.dryer_gas"] button')!.click();
    await settle(el);
    expect(dialogEl(el).textContent).toContain("Flow sensor: sensor.dryer_flow");
    root(el).querySelector<HTMLButtonElement>('button.target[data-target="__home__"]')!.click();
    await settle(el);
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.dryer_gas", parent: null, stat_rate: "sensor.dryer_flow", kind: "gas" },
    ]);
    // Electricity and water are not touched by gas changes.
    expect(el.draftOf("electricity").some((d) => d.stat_consumption === "sensor.dryer_gas")).toBe(false);
    expect(el.draftOf("water")).toEqual([]);
    el.setTab("electricity");
    await settle(el);
    expect(root(el).querySelector('.node[data-stat="sensor.dryer_gas"]')).toBeNull();
  });

  it("still puts a free gas meter onto a gas source", async () => {
    const el = await gasTab(gasMock());
    el._dragged = { kind: "candidate", stat: "sensor.dryer_gas" };
    expect(el._canDrop("__home__")).toBe(true);
    const block = el.diagramLayout().blocks.find((b) => b.stat === "sensor.gas_main")!;
    el._drop(`src:gas:${block.id}`);
    await settle(el);
    expect(el._changes).toEqual([
      { type: "assign_source", role: "gas", stat: "sensor.dryer_gas", replace: "sensor.gas_main" },
    ]);
  });

  it("renames, removes and replaces gas devices with the menu", async () => {
    const el = await gasTab(gasMock());
    const actions = () => node(el, "sensor.stove").querySelector<HTMLButtonElement>('button[aria-label^="Actions"]')!;
    actions().click();
    await settle(el);
    // Gas devices have a flow sensor, not a power sensor.
    expect(dialogEl(el).textContent).toContain("Flow sensor …");
    buttonWith(el, "Rename").click();
    await settle(el);
    el._renameValue = "Hob";
    buttonWith(el, "OK").click();
    await settle(el);
    actions().click();
    await settle(el);
    buttonWith(el, "Remove from the energy dashboard").click();
    await settle(el);
    expect(el._changes).toEqual([
      { type: "rename", stat: "sensor.stove", name: "Hob", kind: "gas" },
      { type: "remove", stat: "sensor.stove", kind: "gas" },
    ]);
    el._changes = [];
    el._dialog = { kind: "replace", stat: "sensor.boiler" };
    await settle(el);
    expect(dialogEl(el).textContent).toContain("Flow sensor: sensor.dryer_flow");
    dialogEl(el).querySelector<HTMLButtonElement>('button.target[data-target="sensor.dryer_gas"]')!.click();
    await settle(el);
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.dryer_gas", parent: null, stat_rate: "sensor.dryer_flow", kind: "gas" },
      { type: "move", stat: "sensor.stove", parent: "sensor.dryer_gas", kind: "gas" },
      { type: "remove", stat: "sensor.boiler", kind: "gas" },
    ]);
  });

  it("gives gas devices a flow sensor from the gas flow sensors", async () => {
    const mock = gasMock();
    mock.hass.states["sensor.heater_flow"] = {
      entity_id: "sensor.heater_flow",
      state: "0.1",
      attributes: { unit_of_measurement: "m³/h", device_class: "volume_flow_rate", friendly_name: "Heater flow" },
    };
    const el = await gasTab(mock);
    el._openPowerDialog({ kind: "device", stat: "sensor.stove" });
    await settle(el);
    const select = dialogEl(el).querySelector<HTMLSelectElement>("select")!;
    expect([...select.options].map((o) => o.value)).toContain("sensor.heater_flow");
    expect(dialogEl(el).textContent).toContain("Flow sensor");
    select.value = "sensor.heater_flow";
    select.dispatchEvent(new Event("change"));
    await settle(el);
    buttonWith(el, "OK").click();
    await settle(el);
    expect(el._changes).toEqual([
      { type: "set_rate", stat: "sensor.stove", stat_rate: "sensor.heater_flow", kind: "gas" },
    ]);
  });

  it("offers gas meters only the gas flow sensors", async () => {
    const mock = gasMock();
    (mock.responses["energy_flow_mapper/get"] as Snapshot).flow_candidates = [
      info("sensor.tap_flow", "Tap flow", { unit: "gal/min" }),
    ];
    const el = await gasTab(mock);
    expect(el._powerOptions("sensor.gas_main").map((o) => o.entity_id)).toEqual(["sensor.heater_flow"]);
    el.setTab("water");
    await settle(el);
    expect(el._powerOptions("sensor.tap").map((o) => o.entity_id)).toEqual(["sensor.tap_flow"]);
  });

  it("shows gas in m³ or kWh for a period", async () => {
    const mock = gasMock();
    const snap = mock.responses["energy_flow_mapper/get"] as Snapshot;
    snap.prefs.device_consumption_gas!.push({ stat_consumption: "sensor.oven" });
    snap.stats["sensor.oven"] = info("sensor.oven", "Oven", { unit: "kWh", device_class: "energy" });
    mock.responses["energy_flow_mapper/energy"] = (msg: { period: string }) => ({
      period: msg.period,
      start: "",
      end: "",
      energy: { "sensor.boiler": 3.5, "sensor.stove": 1.25, "sensor.oven": 41, "sensor.gas_main": 5 },
      water_unit: "L",
      gas_unit: "m³",
      untracked: {},
      issues: [],
    });
    const el = await gasTab(mock);
    el.setPeriod("week");
    await settle(el);
    expect(node(el, "sensor.boiler").textContent).toContain("3.5 m³");
    expect(node(el, "sensor.stove").textContent).toContain("1.25 m³");
    expect(node(el, "sensor.oven").textContent).toContain("41 kWh");
    expect(root(el).querySelector(".untracked")!.textContent).toContain("2.25 m³");
    expect(root(el).querySelector('.block.source[data-role="gas"] .value')!.textContent).toBe("5 m³");
    node(el, "sensor.stove").click();
    await settle(el);
    expect(text(el)).toContain("Gas in period 1.25 m³");
  });

  it("marks issues and diff lines of gas devices", async () => {
    const mock = gasMock();
    const snap = mock.responses["energy_flow_mapper/get"] as Snapshot;
    snap.issues = [
      { code: "not_gas_unit", severity: "warning", stat: "sensor.stove", details: { unit: "L" }, kind: "gas" },
    ];
    const el = await gasTab(mock);
    expect(node(el, "sensor.stove").querySelector(".badge")!.getAttribute("title")).toBe("Unit L is not a gas unit");
    expect(el._diffText({ type: "added", stat: "sensor.dryer_gas", parent: null, kind: "gas" })).toBe(
      "Gas: Dryer gas added",
    );
    expect(el._diffText({ type: "rate", stat: "sensor.stove", kind: "gas" })).toBe(
      "Gas: Flow sensor of Stove changed",
    );
    expect(el._diffText({ type: "removed", stat: "sensor.boiler", kind: "gas" })).toBe("Gas: Boiler removed");
    // A gas issue does not mark an electricity device.
    el.setTab("electricity");
    await settle(el);
    expect(root(el).querySelector(".badge")).toBeNull();
  });

  it("creates a gas meter from a gas flow sensor", async () => {
    const mock = gasMock();
    mock.responses["energy_flow_mapper/create_integral"] = {
      entity_id: "sensor.heater_gas",
      stat_rate: "sensor.heater_flow",
      kind: "gas",
    };
    const el = await gasTab(mock);
    root(el).querySelector<HTMLButtonElement>('.power-only li[data-stat="sensor.heater_flow"] button')!.click();
    await settle(el);
    expect(dialogEl(el).textContent).toContain("Create a gas meter for Heater flow?");
    expect(dialogEl(el).textContent).toContain("“Heater flow Gas”");
    root(el).querySelector<HTMLButtonElement>("dialog button.primary")!.click();
    await settle(el);
    // A flow sensor may measure water or gas: the panel names the kind.
    expect(lastCall(mock, "energy_flow_mapper/create_integral")).toEqual({
      type: "energy_flow_mapper/create_integral",
      power_entity_id: "sensor.heater_flow",
      name: "Heater flow Gas",
      kind: "gas",
    });
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.heater_gas", parent: null, stat_rate: "sensor.heater_flow", kind: "gas" },
    ]);
    expect(el._selected).toBe("sensor.heater_gas");
  });

  it("adds a created gas meter to the gas list without a kind in the answer", async () => {
    const mock = gasMock();
    mock.responses["energy_flow_mapper/create_integral"] = { entity_id: "sensor.heater_gas", stat_rate: "sensor.heater_flow" };
    const el = await gasTab(mock);
    await el._createMeter("sensor.heater_flow");
    await settle(el);
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.heater_gas", parent: null, stat_rate: "sensor.heater_flow", kind: "gas" },
    ]);
  });

  it("groups gas devices and suggests groups from areas", async () => {
    const mock = gasMock();
    const snap = mock.responses["energy_flow_mapper/get"] as Snapshot;
    snap.prefs.device_consumption_gas!.push({ stat_consumption: "sensor.oven" });
    snap.stats["sensor.oven"] = info("sensor.oven", "Oven", { ...GAS, area_name: "Kitchen" });
    snap.stats["sensor.boiler"] = info("sensor.boiler", "Boiler", { ...GAS, area_name: "Kitchen" });
    snap.groups = {
      electricity: [{ id: "e1", name: "Rack", parent: null, group: null, members: ["sensor.server"] }],
    };
    const el = await gasTab(mock);
    // Groups of another list (and an old snapshot without gas groups) stay out.
    expect(el._groups).toEqual([]);
    buttonWith(el, "Suggest groups from areas").click();
    await settle(el);
    expect(el._changes).toEqual([
      expect.objectContaining({
        type: "create_group",
        name: "Kitchen",
        parent: null,
        members: ["sensor.boiler", "sensor.oven"],
        kind: "gas",
      }),
    ]);
    expect(el._groups.map((g) => g.members)).toEqual([["sensor.boiler", "sensor.oven"]]);
    expect(el.groupsOf("electricity").map((g) => g.id)).toEqual(["e1"]);
  });

  it("sums gas meters with a flow sum, never with a gas source", async () => {
    const mock = gasMock();
    mock.hass.states["sensor.stove"] = meter("sensor.stove");
    mock.responses["energy_flow_mapper/create_sum_meter"] = { entity_id: "sensor.cooking", stat_rate: "sensor.cooking_flow" };
    const el = await gasTab(mock);
    el._openSum({ origin: "sensor.stove" });
    await settle(el);
    expect(dialogEl(el).textContent).toContain("“Stove Flow” adds up their flow");
    [...dialogEl(el).querySelectorAll("button")].find((b) => b.textContent!.trim() === "Create")!.click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/create_sum_meter")).toMatchObject({
      kind: "gas",
      name: "Stove Gas",
      entity_ids: ["sensor.stove"],
      rate_entity_ids: ["sensor.stove_flow"],
      rate_name: "Stove Flow",
    });
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.cooking", parent: "sensor.boiler", stat_rate: "sensor.cooking_flow", kind: "gas" },
      { type: "move", stat: "sensor.stove", parent: "sensor.cooking", kind: "gas" },
    ]);
    // An energy meter is not a gas meter; a gas source has no flow to add.
    mock.hass.states["sensor.tv"] = meter("sensor.tv", "energy");
    el._dialog = {
      kind: "sum",
      group: null,
      origin: "sensor.stove",
      added: ["sensor.stove", "sensor.tv", "sensor.gas_main"],
      picking: false,
    };
    el._renameValue = "Panel Gas";
    await settle(el);
    expect(dialogEl(el).querySelector('.sum-member[data-stat="sensor.tv"]')!.textContent).toContain(
      "Device class is not gas",
    );
    expect(dialogEl(el).textContent).toContain("the flow of a gas source cannot be added to a flow sum");
  });

  it("names gas devices that share a name with the entity part", async () => {
    const mock = gasMock();
    const snap = mock.responses["energy_flow_mapper/get"] as Snapshot;
    for (const [stat, entityName] of [
      ["sensor.boiler", "Boiler Heating"],
      ["sensor.stove", "Boiler Water"],
    ]) {
      snap.stats[stat] = info(stat, entityName, { ...GAS, energy_name: "Boiler", energy_entity_name: entityName });
    }
    const el = await gasTab(mock);
    expect(node(el, "sensor.boiler").querySelector(".node-name")!.textContent).toBe("Boiler Heating");
    expect(node(el, "sensor.stove").querySelector(".node-name")!.textContent).toBe("Boiler Water");
  });
});

describe("meters for flow sensors", () => {
  function flowMock(): Mock {
    const mock = mockHass();
    const snap = snapshot();
    snap.flow_candidates = [
      info("sensor.tap_flow", "Tap flow", { unit: "L/min", device_class: "volume_flow_rate", area_name: "Garden" }),
    ];
    mock.responses["energy_flow_mapper/get"] = snap;
    mock.responses["energy_flow_mapper/create_integral"] = {
      entity_id: "sensor.tap_flow_water",
      stat_rate: "sensor.tap_flow",
      kind: "water",
    };
    return mock;
  }

  it("creates a water meter in the water tab and adds it there", async () => {
    const mock = flowMock();
    const el = await mount(mock);
    expect(text(el)).not.toContain("Tap flow");
    el.setTab("water");
    await settle(el);
    expect(text(el)).toContain("Flow only");
    expect(text(el)).toContain("These flow sensors have no water meter.");
    root(el).querySelector<HTMLButtonElement>('.power-only li[data-stat="sensor.tap_flow"] button')!.click();
    await settle(el);
    const dialog = root(el).querySelector("dialog")!.textContent!;
    expect(dialog).toContain("Create a water meter for Tap flow?");
    expect(dialog).toContain("“Tap flow Water”");
    root(el).querySelector<HTMLButtonElement>("dialog button.primary")!.click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/create_integral")).toMatchObject({
      power_entity_id: "sensor.tap_flow",
      name: "Tap flow Water",
      kind: "water",
    });
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.tap_flow_water", parent: null, stat_rate: "sensor.tap_flow", kind: "water" },
    ]);
    expect(el._selected).toBe("sensor.tap_flow_water");
  });
});

describe("undo in the draft", () => {
  it("takes back the last change with the button and Ctrl+Z", async () => {
    const mock = mockHass();
    const el = await mount(mock);
    el._change({ type: "move", stat: "sensor.tv", parent: "sensor.server" });
    el._change({ type: "rename", stat: "sensor.tv", name: "Telly" });
    await settle(el);
    const validations = mock.calls.filter((c) => c.type === "energy_flow_mapper/validate").length;
    buttonWith(el, "Undo change").click();
    await settle(el);
    expect(el._changes).toEqual([{ type: "move", stat: "sensor.tv", parent: "sensor.server" }]);
    expect(mock.calls.filter((c) => c.type === "energy_flow_mapper/validate").length).toBe(validations + 1);
    expect(root(el).querySelector(".toast")!.textContent).toContain("Last change taken back.");
    // Ctrl+Z in a text field is the field's own undo.
    const input = root(el).querySelector<HTMLInputElement>('input[type="search"]')!;
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true, composed: true }));
    expect(el._changes.length).toBe(1);
    // Not while a dialog is open, then outside: the draft is empty again.
    el._dialog = { kind: "menu" };
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true }));
    expect(el._changes.length).toBe(1);
    el._dialog = null;
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Z", metaKey: true }));
    await settle(el);
    expect(el._changes).toEqual([]);
    expect(root(el).querySelector(".footer")).toBeNull();
    // Nothing left: Ctrl+Z and the method do nothing.
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true }));
    el._undoChange();
    expect(el._changes).toEqual([]);
    // After removal the shortcut is gone.
    el.remove();
    el._change({ type: "remove", stat: "sensor.tv" });
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true }));
    expect(el._changes.length).toBe(1);
  });

  it("leaves Ctrl+Z outside the panel alone, such as in Home Assistant's own dialogs", async () => {
    const mock = mockHass();
    const el = await mount(mock);
    el._change({ type: "rename", stat: "sensor.tv", name: "Telly" });
    await settle(el);
    const ctrlZ = (target: EventTarget) =>
      target.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true, composed: true }));
    // A button of a more-info dialog the panel opened, and a code editor (contenteditable) there.
    const button = document.createElement("button");
    const editor = document.createElement("div");
    editor.contentEditable = "true";
    document.body.append(button, editor);
    ctrlZ(button);
    ctrlZ(editor);
    expect(el._changes.length).toBe(1);
    // A code editor inside the panel keeps its own undo too.
    const inner = document.createElement("div");
    inner.contentEditable = "true";
    root(el).append(inner);
    ctrlZ(inner);
    expect(el._changes.length).toBe(1);
    // Nothing focused (after a click on the diagram): the draft's undo.
    ctrlZ(document.body);
    await settle(el);
    expect(el._changes).toEqual([]);
  });
});

describe("find in the diagram", () => {
  function sizeViewport(el: EnergyFlowMapperPanel): void {
    const viewport = root(el).querySelector<HTMLElement>(".viewport")!;
    Object.defineProperty(viewport, "clientWidth", { value: 800, configurable: true });
    Object.defineProperty(viewport, "clientHeight", { value: 600, configurable: true });
  }

  it("highlights matches, cycles through them and centres the current one", async () => {
    const el = await mount(mockHass());
    sizeViewport(el);
    const input = root(el).querySelector<HTMLInputElement>(".find input")!;
    input.value = "o";
    input.dispatchEvent(new Event("input"));
    await settle(el);
    // "Server & co" (Office) and "Sonos amp" match; "sensor." does not count.
    expect(el.findMatches()).toEqual(["sensor.server", "sensor.sonos"]);
    expect(root(el).querySelector(".find-count")!.textContent).toContain("1 of 2");
    expect(node(el, "sensor.server").classList.contains("current")).toBe(true);
    expect(node(el, "sensor.tv").classList.contains("dim")).toBe(true);
    expect(el._selected).toBe("sensor.server");
    expect(el._autoFit).toBe(false);
    expect(el._zoom.k).toBeGreaterThanOrEqual(0.9);
    const block = el.diagramLayout().blocks.find((b) => b.stat === "sensor.server")!;
    expect(el._zoom.x + (block.x + block.w / 2) * el._zoom.k).toBeCloseTo(400);
    expect(el._zoom.y + (block.y + block.h / 2) * el._zoom.k).toBeCloseTo(300);
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    await settle(el);
    expect(root(el).querySelector(".find-count")!.textContent).toContain("2 of 2");
    expect(el._selected).toBe("sensor.sonos");
    buttonWith(el, "Next").click();
    await settle(el);
    expect(root(el).querySelector(".find-count")!.textContent).toContain("1 of 2");
    // Other keys do nothing.
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
    expect(el._findIndex).toBe(0);
  });

  it("opens collapsed devices, reports no match and clears", async () => {
    const el = await mount(mockHass());
    el._collapsed = new Set(["sensor.server"]);
    await settle(el);
    expect(root(el).querySelector('.node[data-stat="sensor.sonos"]')).toBeNull();
    el.setFind("amp");
    await settle(el);
    expect(el._collapsed.has("sensor.server")).toBe(false);
    expect(node(el, "sensor.sonos").classList.contains("match")).toBe(true);
    // Without a sized viewport nothing moves.
    expect(el._autoFit).toBe(true);
    el.setFind("zzz");
    await settle(el);
    expect(root(el).querySelector(".find-count")!.textContent).toContain("No match");
    el.nextMatch();
    expect(el._findIndex).toBe(0);
    el.setFind("");
    await settle(el);
    expect(root(el).querySelector(".find-count")).toBeNull();
    expect(root(el).querySelector(".block.dim")).toBeNull();
    // The area counts too, and switching tabs clears the search.
    el.setFind("office");
    expect(el.findMatches()).toEqual(["sensor.server"]);
    el.setTab("water");
    expect(el._find).toBe("");
  });
});

describe("helper marks", () => {
  function typed(created = false): Mock {
    const mock = mockHass();
    const snap = snapshot();
    snap.stats["sensor.server"].stat_type = "integral";
    snap.stats["sensor.server"].created_helper = created;
    snap.stats["sensor.tv"].stat_type = "external";
    mock.responses["energy_flow_mapper/get"] = snap;
    return mock;
  }

  it("are off until switched on, and the choice is remembered", async () => {
    localStorage.clear();
    const el = await mount(typed());
    expect(root(el).querySelector(".type-mark")).toBeNull();
    const toggle = buttonWith(el, "Mark helpers");
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    toggle.click();
    await settle(el);
    const mark = (stat: string) => root(el).querySelector(`.block.device[data-stat="${stat}"] .type-mark`);
    expect(mark("sensor.server")!.getAttribute("title")).toBe("Helper: integral");
    expect(mark("sensor.tv")!.getAttribute("title")).toBe("External statistic");
    // A device's own sensor gets no mark.
    expect(mark("sensor.sonos")).toBeNull();
    const again = await mount(typed());
    expect(buttonWith(again, "Mark helpers").getAttribute("aria-pressed")).toBe("true");
    expect(root(again).querySelector(".type-mark")).not.toBeNull();
    buttonWith(again, "Mark helpers").click();
    await settle(again);
    expect(root(again).querySelector(".type-mark")).toBeNull();
  });

  it("shows the switch as pressed like the other switches", () => {
    const css = [EnergyFlowMapperPanel.styles].flat().map((s) => String(s)).join(" ");
    expect(css).toMatch(/\.types-toggle\.active/);
  });

  it("says when Energy Flow Mapper created the helper", async () => {
    localStorage.clear();
    const el = await mount(typed(true));
    buttonWith(el, "Mark helpers").click();
    await settle(el);
    expect(root(el).querySelector('.block.device[data-stat="sensor.server"] .type-mark')!.getAttribute("title")).toBe(
      "Helper: integral · Created by Energy Flow Mapper",
    );
  });

  it("names the kind in the details, also when the marks are off", async () => {
    localStorage.clear();
    const el = await mount(typed());
    node(el, "sensor.server").click();
    await settle(el);
    expect(text(el)).toContain("Type Helper: integral");
    node(el, "sensor.sonos").click();
    await settle(el);
    expect(text(el)).toContain("Type Sensor");
  });
});

describe("home meter", () => {
  function homeMock(supported = true, sources?: unknown[]): Mock {
    const mock = mockHass();
    const snap = snapshot();
    snap.home_supported = supported;
    if (sources) {
      snap.prefs.energy_sources = sources as Snapshot["prefs"]["energy_sources"];
    }
    snap.stats["sensor.main"] = info("sensor.main", "Main meter");
    mock.responses["energy_flow_mapper/get"] = snap;
    return mock;
  }

  const WITH_HOME = [
    { type: "grid", stat_energy_from: "sensor.import", stat_energy_to: "sensor.export" },
    { type: "home", stat_energy_to: "sensor.main", stat_rate: "sensor.main_power" },
  ];

  function energy(home: Record<string, unknown>) {
    return (msg: { period: string }) => ({
      period: msg.period,
      start: "2026-10-17T00:00:00+02:00",
      end: "2026-10-23T15:00:00+02:00",
      energy: { "sensor.server": 12.5, "sensor.sonos": 2, "sensor.tv": 0.5, "sensor.main": 20 },
      untracked: { "sensor.server": 10.5, ...(home.untracked == null ? {} : { home: home.untracked }) },
      issues:
        typeof home.value === "number" && home.value < 13
          ? [{ code: "devices_exceed_home", severity: "warning", stat: "home", details: {} }]
          : [],
      home,
    });
  }

  it("does not warn about the grid when the home meter shares the grid's last meter", async () => {
    const shared = [
      { type: "grid", stat_energy_from: "sensor.main", stat_energy_to: null },
      { type: "home", stat_energy_to: "sensor.main" },
    ];
    const el = await mount(homeMock(true, shared));
    root(el).querySelector<HTMLButtonElement>('.block.source[data-role="home"]')!.click();
    await settle(el);
    // Removing the home meter keeps the grid (role "home"), so no warning here …
    expect(root(el).querySelector("dialog")!.textContent).not.toContain("last meter of this grid connection");
    // … but removing the grid import does remove the connection.
    const grid = await mount(homeMock(true, shared));
    root(grid).querySelector<HTMLButtonElement>('.block.source[data-role="import"]')!.click();
    await settle(grid);
    expect(root(grid).querySelector("dialog")!.textContent).toContain("last meter of this grid connection");
  });

  it("previews a second home meter like the backend: skipped", async () => {
    const el = await mount(homeMock(true, WITH_HOME));
    el._changes = [{ type: "use_as_home_meter", stat: "sensor.tv" }];
    await settle(el);
    // The backend refuses it with home_exists; the preview must keep the device.
    expect(el.draftOf("electricity").map((d) => d.stat_consumption)).toContain("sensor.tv");
  });

  it("offers a placeholder only where Home Assistant knows the home meter", async () => {
    const off = await mount(homeMock(false));
    expect(root(off).querySelector('.block.placeholder[data-role="home"]')).toBeNull();
    const el = await mount(homeMock(true));
    expect(root(el).querySelector('.block.placeholder[data-role="home"]')).not.toBeNull();
    el._tab = "water";
    await settle(el);
    expect(root(el).querySelector('.block.placeholder[data-role="home"]')).toBeNull();
  });

  it("assigns a free sensor as home meter from the placeholder", async () => {
    const el = await mount(homeMock());
    root(el).querySelector<HTMLButtonElement>('.block.placeholder[data-role="home"]')!.click();
    await settle(el);
    expect(root(el).querySelector("dialog")!.textContent).toContain("Assign Home meter");
    root(el).querySelector<HTMLButtonElement>('button.target[data-target="sensor.attic"]')!.click();
    await settle(el);
    expect(el._changes).toEqual([{ type: "assign_source", role: "home", stat: "sensor.attic" }]);
    expect(root(el).querySelector('.block.source[data-role="home"]:not(.placeholder)')).not.toBeNull();
    const edge = root(el).querySelector('.edge[data-to="home"] path[stroke-dasharray]:not([stroke-dasharray="none"])');
    expect(edge).not.toBeNull();
  });

  it("uses a device as home meter by dropping it or from its menu, as one change", async () => {
    const el = await mount(homeMock());
    drag(node(el, "sensor.server"), root(el).querySelector<HTMLElement>('.block.placeholder[data-role="home"]')!);
    await settle(el);
    expect(el._changes).toEqual([{ type: "use_as_home_meter", stat: "sensor.server" }]);
    expect(el.draft.map((d) => d.stat_consumption)).toEqual(["sensor.sonos", "sensor.tv"]);
    expect(el.draftSources.at(-1)).toEqual({
      type: "home",
      stat_energy_to: "sensor.server",
      stat_rate: "sensor.server_power",
    });
    el._undoChange();
    await settle(el);
    expect(el._changes).toEqual([]);
    el._dialog = { kind: "actions", stat: "sensor.tv" };
    await settle(el);
    buttonWith(el, "Use as home meter").click();
    await settle(el);
    expect(el._changes).toEqual([{ type: "use_as_home_meter", stat: "sensor.tv" }]);
    // With a home meter, neither is offered any more.
    el._dialog = { kind: "actions", stat: "sensor.server" };
    await settle(el);
    expect(text(el)).not.toContain("Use as home meter");
    expect(root(el).querySelector('.block.placeholder[data-role="home"]')).toBeNull();
  });

  it("does not offer the menu entry without support", async () => {
    const el = await mount(homeMock(false));
    el._dialog = { kind: "actions", stat: "sensor.tv" };
    await settle(el);
    expect(text(el)).not.toContain("Use as home meter");
  });

  it("shows the measured, calculated or late home consumption and what no device covers", async () => {
    const mock = homeMock(true, WITH_HOME);
    mock.responses["energy_flow_mapper/energy"] = energy({
      value: 20,
      basis: "measured",
      stale: null,
      untracked: 5,
    });
    const el = await mount(mock);
    el.setPeriod("week");
    await settle(el);
    const home = () => root(el).querySelector(".block.home")!.textContent!.replace(/\s+/g, " ");
    expect(home()).toContain("20 kWh measured");
    const block = root(el).querySelector('.block.untracked[data-parent="home"]')!;
    expect(block.textContent).toContain("5 kWh");
    mock.responses["energy_flow_mapper/energy"] = energy({ value: 12, basis: "calculated", stale: null, untracked: -3 });
    el.setPeriod("month");
    await settle(el);
    expect(home()).toContain("12 kWh calculated");
    expect(root(el).querySelector(".block.home .badge")).not.toBeNull();
    mock.responses["energy_flow_mapper/energy"] = energy({ value: null, basis: null, stale: "sensor.main", untracked: null });
    el.setPeriod("today");
    await settle(el);
    expect(home()).toContain("Main meter: data not recent enough");
    expect(root(el).querySelector('.block.untracked[data-parent="home"]')).toBeNull();
  });

  it("shows how much of the home the devices cover, switchable", async () => {
    localStorage.clear();
    const mock = homeMock(true, WITH_HOME);
    mock.responses["energy_flow_mapper/energy"] = energy({ value: 20, basis: "measured", stale: null, untracked: 7 });
    const el = await mount(mock);
    el.setPeriod("week");
    await settle(el);
    const home = () => root(el).querySelector(".block.home")!.textContent!.replace(/\s+/g, " ");
    // Server 12.5 kWh and TV 0.5 kWh of 20 kWh.
    expect(home()).toContain("65% covered by devices");
    const toggle = buttonWith(el, "Coverage");
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    toggle.click();
    await settle(el);
    expect(home()).not.toContain("covered by devices");
    expect(localStorage.getItem("energy_flow_mapper.coverage")).toBe("off");
    document.body.innerHTML = "";
    const again = await mount(mock);
    again.setPeriod("week");
    await settle(again);
    expect(buttonWith(again, "Coverage").getAttribute("aria-pressed")).toBe("false");
  });

  it("shows over 100 % when the devices use more than the home", async () => {
    localStorage.clear();
    const mock = homeMock(true, WITH_HOME);
    mock.responses["energy_flow_mapper/energy"] = energy({ value: 12, basis: "calculated", stale: null, untracked: -1 });
    const el = await mount(mock);
    el.setPeriod("week");
    await settle(el);
    expect(root(el).querySelector(".block.home")!.textContent).toContain("over 100% covered by devices");
  });

  it("offers the coverage switch only when there is a coverage to show", async () => {
    localStorage.clear();
    const mock = homeMock(true, WITH_HOME);
    mock.responses["energy_flow_mapper/energy"] = energy({ value: null, basis: null, stale: null, untracked: null });
    const el = await mount(mock);
    el.setPeriod("week");
    await settle(el);
    const hasToggle = () => [...root(el).querySelectorAll("button")].some((b) => b.textContent!.includes("Coverage"));
    expect(hasToggle()).toBe(false);
    mock.responses["energy_flow_mapper/energy"] = energy({ value: 20, basis: "measured", stale: null, untracked: 7 });
    el.setPeriod("month");
    await settle(el);
    expect(hasToggle()).toBe(true);
  });

  it("shows no coverage in the water tab", async () => {
    localStorage.clear();
    const el = await mount(homeMock(true, WITH_HOME));
    el._tab = "water";
    await settle(el);
    expect(text(el)).not.toContain("covered by devices");
    expect([...root(el).querySelectorAll("button")].some((b) => b.textContent!.includes("Coverage"))).toBe(false);
  });

  it("shows no coverage or Home value in the gas tab with gas devices", async () => {
    localStorage.clear();
    const mock = homeMock(true, WITH_HOME);
    const snap = mock.responses["energy_flow_mapper/get"] as Snapshot;
    snap.gas_devices_supported = true;
    snap.prefs.device_consumption_gas = [{ stat_consumption: "sensor.boiler" }];
    const el = await mount(mock);
    el.setTab("gas");
    await settle(el);
    expect(el._home()).toBeNull();
    expect(text(el)).not.toContain("covered by devices");
    expect([...root(el).querySelectorAll("button")].some((b) => b.textContent!.includes("Coverage"))).toBe(false);
  });

  it("measures Home now with the home meter's power sensor", async () => {
    const mock = homeMock(true, WITH_HOME);
    mock.hass.states["sensor.main_power"] = entity("sensor.main_power", "200");
    const el = await mount(mock);
    expect(root(el).querySelector(".block.home")!.textContent).toContain("200 W measured");
    // Server 50 W (with Sonos below it) and TV without power: the TV's share
    // is untracked, and the block says so.
    const rest = root(el).querySelector('.block.untracked[data-parent="home"]')!;
    expect(rest.textContent).toContain("150 W · without TV");
    expect(rest.querySelector(".sub")!.getAttribute("title")).toBe("No value: TV");
    // The TV covers nothing now: the devices cover 50 W of 200 W.
    expect(root(el).querySelector(".block.home")!.textContent).toContain("25% covered by devices");
  });

  it("names how many devices have no value when there are several", async () => {
    const mock = homeMock(true, WITH_HOME);
    mock.hass.states["sensor.main_power"] = entity("sensor.main_power", "200");
    delete mock.hass.states["sensor.server_power"];
    const el = await mount(mock);
    const rest = root(el).querySelector('.block.untracked[data-parent="home"]')!;
    expect(rest.textContent).toContain("200 W · without 2 devices");
    expect(rest.querySelector(".sub")!.getAttribute("title")).toBe("No value: Server & co, TV");
  });
});

describe("home meter without a value", () => {
  it("does not show the sum of the devices as measured", async () => {
    const mock = mockHass();
    const snap = snapshot();
    snap.home_supported = true;
    snap.prefs.energy_sources = [
      ...snap.prefs.energy_sources,
      { type: "home", stat_energy_to: "sensor.main" },
    ];
    mock.responses["energy_flow_mapper/get"] = snap;
    mock.responses["energy_flow_mapper/energy"] = (msg: { period: string }) => ({
      period: msg.period,
      start: "2026-10-17T00:00:00+02:00",
      end: "2026-10-23T15:00:00+02:00",
      energy: { "sensor.server": 12.5, "sensor.sonos": 2, "sensor.tv": 0.5 },
      untracked: {},
      issues: [],
      home: { value: null, basis: null, stale: null, untracked: null },
    });
    const el = await mount(mock);
    // Now: the home meter has no power sensor.
    expect(root(el).querySelector(".block.home")!.textContent).not.toContain("measured");
    el.setPeriod("week");
    await settle(el);
    expect(root(el).querySelector(".block.home")!.textContent).not.toContain("measured");
    expect(root(el).querySelector('.block.untracked[data-parent="home"]')).toBeNull();
  });
});

describe("home meter from a nested device", () => {
  it("is offered for top-level devices only", async () => {
    const mock = mockHass();
    const snap = snapshot();
    snap.home_supported = true;
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    el._dialog = { kind: "actions", stat: "sensor.sonos" };
    await settle(el);
    expect(text(el)).not.toContain("Use as home meter");
    drag(node(el, "sensor.sonos"), root(el).querySelector<HTMLElement>('.block.placeholder[data-role="home"]')!);
    await settle(el);
    expect(el._changes).toEqual([]);
    el._dialog = { kind: "actions", stat: "sensor.tv" };
    await settle(el);
    expect(text(el)).toContain("Use as home meter");
  });
});

describe("Home Assistant's checks", () => {
  function withHa(mock: Mock, issues: Snapshot["ha_issues"]): Mock {
    mock.responses["energy_flow_mapper/get"] = { ...snapshot(), ha_issues: issues };
    mock.hass.localize = vi.fn((key: string) =>
      key === "component.energy.issues.entity_unavailable.title" ? "Entity unavailable" : "",
    );
    mock.hass.loadBackendTranslation = vi.fn(async () => undefined);
    return mock;
  }
  const unavailable = (stat: string, entity = stat) => ({
    stat,
    kind: "electricity" as const,
    type: "entity_unavailable",
    placeholders: null,
    entities: [[entity, "unavailable"]] as [string, unknown][],
  });

  it("marks the device and loads HA's texts", async () => {
    const mock = withHa(mockHass(), [unavailable("sensor.tv")]);
    const el = await mount(mock);
    expect(mock.hass.loadBackendTranslation).toHaveBeenCalledWith("issues", "energy");
    const badge = node(el, "sensor.tv").querySelector(".badge")!;
    expect(badge.getAttribute("title")).toBe("Entity unavailable");
    expect(node(el, "sensor.tv").classList.contains("has-warning")).toBe(true);
  });

  it("lists HA's messages in their own group in the details", async () => {
    const el = await mount(withHa(mockHass(), [unavailable("sensor.tv")]));
    node(el, "sensor.tv").click();
    await settle(el);
    expect(text(el)).toContain("Home Assistant reports");
    expect(text(el)).toContain("Entity unavailable");
  });

  it("names an affected sensor that is not the block's own", async () => {
    const el = await mount(withHa(mockHass(), [unavailable("sensor.server", "sensor.server_power")]));
    expect(node(el, "sensor.server").querySelector(".badge")!.getAttribute("title")).toBe(
      "Entity unavailable: sensor.server_power (unavailable)",
    );
  });

  it("falls back to the type without a translation", async () => {
    const el = await mount(withHa(mockHass(), [{ ...unavailable("sensor.tv"), type: "something_new" }]));
    expect(node(el, "sensor.tv").querySelector(".badge")!.getAttribute("title")).toBe("something_new");
  });

  it("marks a source block", async () => {
    const el = await mount(withHa(mockHass(), [unavailable("sensor.import")]));
    const source = root(el).querySelector('.block.source[data-role="import"]')!;
    expect(source.querySelector(".badge")!.getAttribute("title")).toBe("Entity unavailable");
  });

  it("shows nothing for a device the draft removed", async () => {
    const el = await mount(withHa(mockHass(), [unavailable("sensor.tv")]));
    el._change({ type: "remove", stat: "sensor.tv" });
    await settle(el);
    expect([...root(el).querySelectorAll(".badge")].map((b) => b.getAttribute("title"))).not.toContain(
      "Entity unavailable",
    );
  });

  it("shows the messages of a grid connection with only a power sensor at grid import", async () => {
    const mock = withHa(mockHass(), [unavailable("sensor.grid_power")]);
    const snap = mock.responses["energy_flow_mapper/get"] as Snapshot;
    snap.prefs.energy_sources = [
      { type: "grid", stat_energy_from: null, stat_energy_to: null, power_config: { stat_rate: "sensor.grid_power" } },
    ] as Snapshot["prefs"]["energy_sources"];
    const el = await mount(mock);
    const placeholder = root(el).querySelector('.block.placeholder[data-role="import"]') as HTMLElement;
    expect(placeholder.querySelector(".badge")!.getAttribute("title")).toBe("Entity unavailable");
    placeholder.click();
    await settle(el);
    expect(text(el)).toContain("Home Assistant reports");
  });

  it("ignores messages of the other tab", async () => {
    const el = await mount(withHa(mockHass(), [{ ...unavailable("sensor.tv"), kind: "water" }]));
    expect(node(el, "sensor.tv").querySelector(".badge")).toBeNull();
  });
});

describe("suggestions from child devices", () => {
  const pair = (stat: string, parent: string) => ({ kind: "electricity" as const, stat, parent });

  function withPairs(pairs: ReturnType<typeof pair>[], ignored: ReturnType<typeof pair>[] = []): Mock {
    const mock = mockHass();
    const snap = snapshot();
    snap.prefs.device_consumption.push({ stat_consumption: "sensor.lamp" });
    snap.stats["sensor.lamp"] = info("sensor.lamp", "Lamp");
    snap.child_pairs = pairs;
    snap.ignored_suggestions = ignored;
    mock.responses["energy_flow_mapper/get"] = snap;
    mock.responses["energy_flow_mapper/ignore_suggestion"] = (msg: { kind: string; stat: string; parent: string }) => ({
      ignored: [...ignored, { kind: msg.kind, stat: msg.stat, parent: msg.parent }],
    });
    mock.responses["energy_flow_mapper/clear_suggestions"] = { ignored: [] };
    return mock;
  }

  const hasButton = (el: EnergyFlowMapperPanel, label: string) =>
    [...root(el).querySelectorAll("button")].some((b) => b.textContent!.includes(label));

  it("shows nothing without child devices", async () => {
    const el = await mount(withPairs([]));
    expect(root(el).querySelector(".suggested")).toBeNull();
    expect(hasButton(el, "Apply all suggestions")).toBe(false);
    expect(hasButton(el, "Show ignored suggestions again")).toBe(false);
  });

  it("marks the device and explains the suggestion in the details", async () => {
    const el = await mount(withPairs([pair("sensor.tv", "sensor.server")]));
    expect(node(el, "sensor.tv").classList.contains("suggested")).toBe(true);
    expect(node(el, "sensor.server").classList.contains("suggested")).toBe(false);
    node(el, "sensor.tv").click();
    await settle(el);
    expect(text(el)).toContain("Suggestion: included in Server & co");
  });

  it("applies a suggestion as a normal change of the draft", async () => {
    const el = await mount(withPairs([pair("sensor.tv", "sensor.server")]));
    node(el, "sensor.tv").click();
    await settle(el);
    buttonWith(el, "Apply").click();
    await settle(el);
    expect(el._changes).toEqual([{ type: "move", stat: "sensor.tv", parent: "sensor.server" }]);
    expect(root(el).querySelector(".suggested")).toBeNull();
  });

  it("ignores a suggestion in Home Assistant and shows it again on request", async () => {
    const mock = withPairs([pair("sensor.tv", "sensor.server")]);
    const el = await mount(mock);
    node(el, "sensor.tv").click();
    await settle(el);
    buttonWith(el, "Ignore").click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/ignore_suggestion")).toEqual({
      type: "energy_flow_mapper/ignore_suggestion",
      kind: "electricity",
      stat: "sensor.tv",
      parent: "sensor.server",
    });
    expect(root(el).querySelector(".suggested")).toBeNull();
    expect(el._changes).toEqual([]);
    buttonWith(el, "Show ignored suggestions again").click();
    await settle(el);
    // Only the ignores of this tab come back.
    expect(lastCall(mock, "energy_flow_mapper/clear_suggestions")).toEqual({
      type: "energy_flow_mapper/clear_suggestions",
      kind: "electricity",
    });
    expect(node(el, "sensor.tv").classList.contains("suggested")).toBe(true);
  });

  it("offers applying all only from two suggestions", async () => {
    const one = await mount(withPairs([pair("sensor.tv", "sensor.server")]));
    expect(hasButton(one, "Apply all suggestions")).toBe(false);
    document.body.innerHTML = "";
    const el = await mount(withPairs([pair("sensor.tv", "sensor.server"), pair("sensor.lamp", "sensor.server")]));
    buttonWith(el, "Apply all suggestions").click();
    await settle(el);
    expect(el._changes).toEqual([
      { type: "move", stat: "sensor.tv", parent: "sensor.server" },
      { type: "move", stat: "sensor.lamp", parent: "sensor.server" },
    ]);
  });

  it("does not suggest what the tree already shows", async () => {
    const el = await mount(withPairs([pair("sensor.sonos", "sensor.server")]));
    expect(root(el).querySelector(".suggested")).toBeNull();
  });

  it("suggests a meter the draft adds as a device", async () => {
    const el = await mount(withPairs([pair("sensor.attic", "sensor.server")]));
    expect(el._suggestions()).toEqual([]);
    el._change({ type: "add", stat: "sensor.attic" });
    await settle(el);
    expect(node(el, "sensor.attic").classList.contains("suggested")).toBe(true);
  });

  it("checks the draft once when applying all suggestions", async () => {
    const mock = withPairs([pair("sensor.tv", "sensor.server"), pair("sensor.lamp", "sensor.server")]);
    const el = await mount(mock);
    buttonWith(el, "Apply all suggestions").click();
    await settle(el);
    expect(el._changes).toHaveLength(2);
    expect(mock.calls.filter((c) => c.type === "energy_flow_mapper/validate")).toHaveLength(1);
  });
});

describe("save as image", () => {
  function capture(el: EnergyFlowMapperPanel) {
    const downloads: { name: string; href: string }[] = [];
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:image");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      downloads.push({ name: this.download, href: this.href });
    });
    const toPng = vi.fn(async (_svg: string, _w: number, _h: number) => new Blob(["png"], { type: "image/png" }));
    el._toPng = toPng;
    return { downloads, toPng };
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function save(el: EnergyFlowMapperPanel, hideNames = false): Promise<void> {
    buttonWith(el, "Save as image").click();
    await settle(el);
    if (hideNames) {
      root(el).querySelector<HTMLInputElement>('dialog input[type="checkbox"]')!.click();
      await settle(el);
    }
    root(el).querySelector<HTMLButtonElement>("dialog button.primary")!.click();
    await settle(el);
  }

  it("opens a dialog with the option to hide names", async () => {
    const el = await mount(mockHass());
    buttonWith(el, "Save as image").click();
    await settle(el);
    expect(root(el).querySelector("dialog")!.textContent).toContain("Hide names");
  });

  it("saves the whole diagram as a PNG named after the tab and the day", async () => {
    const el = await mount(mockHass());
    const { downloads, toPng } = capture(el);
    await save(el);
    expect(downloads).toHaveLength(1);
    expect(downloads[0].name).toMatch(/^energy-flow-mapper-electricity-[0-9]{4}-[0-9]{2}-[0-9]{2}[.]png$/);
    const svg = toPng.mock.calls[0][0];
    expect(svg).toContain("Server &amp; co");
    expect(svg).toContain("Office");
    expect(svg).toContain("Energy Flow Mapper · Electricity · Now");
    expect(svg).not.toContain("Draft, not saved");
    expect(root(el).querySelector("dialog[open]")).toBeNull();
  });

  it("hides names, areas and sensor names on request", async () => {
    const el = await mount(mockHass());
    const { toPng } = capture(el);
    await save(el, true);
    const svg = toPng.mock.calls[0][0];
    for (const secret of ["Server", "Sonos", "TV", "Office", "sensor."]) {
      expect(svg).not.toContain(secret);
    }
    expect(svg).toContain("Device 1");
    expect(svg).toContain("Grid import");
  });

  it("names a device without a value in the picture, but not when it hides names", async () => {
    const mock = mockHass();
    delete mock.hass.states["sensor.sonos_power"];
    const el = await mount(mock);
    const { toPng } = capture(el);
    await save(el);
    expect(toPng.mock.calls[0][0]).toContain("50 W · without Sonos");
    await save(el, true);
    const hidden = toPng.mock.calls[1][0];
    expect(hidden).toContain("50 W");
    expect(hidden).not.toContain("Sonos");
  });

  it("draws the marks in the picture only when they are on", async () => {
    localStorage.clear();
    const mock = mockHass();
    const snap = snapshot();
    snap.stats["sensor.server"].stat_type = "integral";
    snap.stats["sensor.tv"].stat_type = "external";
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    const { toPng } = capture(el);
    await save(el);
    expect(toPng.mock.calls[0][0]).not.toContain("scale(0.5833)");
    buttonWith(el, "Mark helpers").click();
    await settle(el);
    await save(el, true);
    // Two marks (the integral helper and the external statistic), also without names.
    expect(toPng.mock.calls[1][0].match(/scale\(0\.5833\)/g)).toHaveLength(2);
  });

  it("keeps the values of the sources when it hides names", async () => {
    const mock = mockHass();
    const snap = snapshot();
    snap.prefs.energy_sources = [
      { type: "grid", stat_energy_from: "sensor.import", stat_energy_to: "sensor.export", stat_rate: "sensor.grid_power" },
    ];
    mock.responses["energy_flow_mapper/get"] = snap;
    mock.hass.states["sensor.grid_power"] = entity("sensor.grid_power", "-1.2", "kW");
    const el = await mount(mock);
    const { toPng } = capture(el);
    await save(el, true);
    const svg = toPng.mock.calls[0][0];
    expect(svg).toContain("1.2 kW");
    expect(svg).not.toContain("sensor.");
  });

  it("hides the meter name of a late home meter", async () => {
    const mock = mockHass();
    const snap = snapshot();
    snap.home_supported = true;
    snap.prefs.energy_sources.push({ type: "home", stat_energy_to: "sensor.main" });
    snap.stats["sensor.main"] = info("sensor.main", "Main meter");
    mock.responses["energy_flow_mapper/get"] = snap;
    mock.responses["energy_flow_mapper/energy"] = (msg: { period: string }) => ({
      period: msg.period,
      start: "2026-10-17T00:00:00+02:00",
      end: "2026-10-23T15:00:00+02:00",
      energy: {},
      untracked: {},
      issues: [],
      home: { value: null, basis: null, stale: "sensor.main", untracked: null },
    });
    const el = await mount(mock);
    el.setPeriod("week");
    await settle(el);
    const { toPng } = capture(el);
    await save(el, true);
    expect(toPng.mock.calls[0][0]).not.toContain("Main meter");
  });

  it("marks a draft that is not saved", async () => {
    const el = await mount(mockHass());
    const { toPng } = capture(el);
    el._change({ type: "move", stat: "sensor.tv", parent: "sensor.server" });
    await settle(el);
    await save(el);
    expect(toPng.mock.calls[0][0]).toContain("Draft, not saved");
  });
});

describe("groups", () => {
  // The server gets a second child; the Sonos amp sits in the group "Media".
  function groupSnapshot(): Snapshot {
    const snap = snapshot();
    snap.prefs.device_consumption.push({
      stat_consumption: "sensor.nas",
      stat_rate: "sensor.nas_power",
      included_in_stat: "sensor.server",
    });
    snap.stats["sensor.nas"] = info("sensor.nas", "NAS");
    snap.groups = {
      electricity: [{ id: "g1", name: "Media", parent: "sensor.server", group: null, members: ["sensor.sonos"] }],
    };
    return snap;
  }

  function groupMock(language = "en"): Mock {
    const mock = mockHass(language);
    mock.responses["energy_flow_mapper/get"] = groupSnapshot();
    mock.hass.states["sensor.nas_power"] = entity("sensor.nas_power", "20");
    return mock;
  }

  function group(el: EnergyFlowMapperPanel, id: string): HTMLElement {
    return root(el).querySelector<HTMLElement>(`.block.group[data-group="${id}"]`)!;
  }

  /** Tap the ⋮ of a group: its actions. */
  function groupActions(el: EnergyFlowMapperPanel, id: string): void {
    group(el, id).querySelector<HTMLButtonElement>('button[aria-label^="Actions for group"]')!.click();
  }

  function frame(el: EnergyFlowMapperPanel, id: string): HTMLElement | null {
    return root(el).querySelector<HTMLElement>(`.frame[data-group="${id}"]`);
  }

  function ctrlClick(target: HTMLElement): void {
    target.dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
  }

  function edgeList(el: EnergyFlowMapperPanel): string[] {
    return [...root(el).querySelectorAll<SVGGElement>(".edge")].map((e) => `${e.dataset.from}>${e.dataset.to}`);
  }

  async function expand(el: EnergyFlowMapperPanel, id: string): Promise<void> {
    group(el, id).querySelector<HTMLButtonElement>("button.toggle")!.click();
    await settle(el);
  }

  it("shows a saved group collapsed with its device count and value", async () => {
    const mock = groupMock();
    mock.responses["energy_flow_mapper/energy"] = (msg: { period: string }) => ({
      period: msg.period,
      start: "2026-11-04T00:00:00+01:00",
      end: "2026-11-11T12:00:00+01:00",
      energy: { "sensor.server": 9, "sensor.sonos": 1.5, "sensor.nas": 2, "sensor.tv": 1 },
      water_unit: "L",
      untracked: {},
      issues: [],
    });
    const el = await mount(mock);
    expect(el._collapsed.has("group:g1")).toBe(true);
    const block = group(el, "g1");
    expect(block.classList.contains("node")).toBe(false);
    expect(block.textContent).toContain("Media");
    expect(block.textContent).toContain("1 device");
    expect(block.textContent).toContain("10 W");
    expect(block.querySelector("button.toggle")!.textContent).toContain("▸");
    // The amp is hidden in the group; the group hangs from the server.
    expect(root(el).querySelector('.node[data-stat="sensor.sonos"]')).toBeNull();
    expect(edgeList(el)).toContain("sensor.server>group:g1");
    expect(edgeList(el)).toContain("sensor.server>sensor.nas");
    // A period shows the energy of the members.
    el.setPeriod("week");
    await settle(el);
    expect(group(el, "g1").textContent).toContain("1.5 kWh");
    // Tapping the block opens the group (the whole block, not just the arrow) …
    group(el, "g1").querySelector<HTMLElement>(".block-text")!.click();
    await settle(el);
    expect(el._collapsed.has("group:g1")).toBe(false);
    expect(root(el).querySelector("dialog[open]")).toBeNull();
    // … and only ⋮ opens its actions.
    groupActions(el, "g1");
    await settle(el);
    expect(root(el).querySelector("dialog")!.textContent).toContain("Media");
  });

  it("expands a group into a frame and collapses it again", async () => {
    const el = await mount(groupMock());
    expect(frame(el, "g1")).toBeNull();
    await expand(el, "g1");
    expect(el._collapsed.has("group:g1")).toBe(false);
    expect(frame(el, "g1")).not.toBeNull();
    expect(node(el, "sensor.sonos")).not.toBeNull();
    const header = group(el, "g1");
    expect(header.textContent).toContain("▾");
    expect(header.textContent).toContain("Media · 10 W");
    expect(edgeList(el)).toContain("group:g1>sensor.sonos");
    // The header toggles.
    header.click();
    await settle(el);
    expect(el._collapsed.has("group:g1")).toBe(true);
    expect(frame(el, "g1")).toBeNull();
    expect(root(el).querySelector("dialog[open]")).toBeNull();
  });

  it("keeps an expanded group open across reloads and period switches", async () => {
    const mock = groupMock();
    const el = await mount(mock);
    await expand(el, "g1");
    el.setPeriod("week");
    await settle(el);
    el._change({ type: "rename", stat: "sensor.tv", name: "TV" });
    await el._save();
    await settle(el);
    expect(el._collapsed.has("group:g1")).toBe(false);
    // A group new to this panel (saved elsewhere) still starts collapsed.
    const snap = groupSnapshot();
    snap.groups!.electricity!.push({ id: "g9", name: "Rack", parent: null, group: null, members: ["sensor.tv"] });
    mock.responses["energy_flow_mapper/get"] = snap;
    await el._load();
    await settle(el);
    expect(el._collapsed.has("group:g1")).toBe(false);
    expect(el._collapsed.has("group:g9")).toBe(true);
  });

  it("names a vanished group in errors and drops the stale check", async () => {
    const mock = groupMock();
    const el = await mount(mock);
    el._change({ type: "set_group", stat: "sensor.nas", group: "g1" });
    await settle(el);
    expect(el._validation).not.toBeNull();
    // Another admin dissolved Media; the draft still refers to it.
    const snap = groupSnapshot();
    snap.groups = { electricity: [] };
    mock.responses["energy_flow_mapper/get"] = snap;
    mock.responses["energy_flow_mapper/validate"] = {
      translation_key: "unknown_group",
      translation_placeholders: { stat: "g1" },
    };
    await el._load();
    await settle(el);
    expect(el._validation).toBeNull();
    expect(text(el)).toContain("Media is not a group.");
    expect(text(el)).not.toContain("g1 is not a group.");
    // A group the panel never knew keeps its id; a group of the draft its draft name.
    mock.responses["energy_flow_mapper/validate"] = {
      translation_key: "unknown_group",
      translation_placeholders: { stat: "zz" },
    };
    el._change({ type: "create_group", id: "g2", name: " Rack ", parent: null, members: ["sensor.tv"], groups: [] });
    await settle(el);
    expect(text(el)).toContain("zz is not a group.");
    mock.responses["energy_flow_mapper/validate"] = {
      translation_key: "group_loop",
      translation_placeholders: { stat: "g2" },
    };
    el._change({ type: "rename_group", id: "g2", name: "Living" });
    await settle(el);
    expect(text(el)).toContain("A group cannot be moved into itself or below one of its own devices (Living).");
  });

  it("keeps a group created in this panel expanded after saving", async () => {
    const mock = groupMock();
    const el = await mount(mock);
    el._change({ type: "create_group", id: "g2", name: "Living", parent: null, members: ["sensor.tv"], groups: [] });
    await settle(el);
    const snap = groupSnapshot();
    snap.groups!.electricity!.push({ id: "g2", name: "Living", parent: null, group: null, members: ["sensor.tv"] });
    mock.responses["energy_flow_mapper/get"] = snap;
    await el._save();
    await settle(el);
    expect(el._collapsed.has("group:g2")).toBe(false);
    expect(el._collapsed.has("group:g1")).toBe(true);
  });

  it("opens a collapsed group when search finds a device inside", async () => {
    const el = await mount(groupMock());
    el._collapsed = new Set([...el._collapsed, "sensor.server"]);
    await settle(el);
    el.setFind("amp");
    await settle(el);
    expect(el._collapsed.has("group:g1")).toBe(false);
    expect(el._collapsed.has("sensor.server")).toBe(false);
    expect(node(el, "sensor.sonos").classList.contains("match")).toBe(true);
  });

  it("selects several devices with Ctrl+click and groups them", async () => {
    const mock = groupMock();
    const el = await mount(mock);
    ctrlClick(node(el, "sensor.nas"));
    ctrlClick(group(el, "g1"));
    ctrlClick(node(el, "sensor.tv"));
    ctrlClick(node(el, "sensor.tv"));
    await settle(el);
    expect([...el._multi]).toEqual(["sensor.nas", "group:g1"]);
    expect(node(el, "sensor.nas").classList.contains("multi")).toBe(true);
    // Ctrl+click neither selects for the details nor opens the group's dialog.
    expect(el._selected).toBeNull();
    expect(root(el).querySelector("dialog[open]")).toBeNull();
    const footer = root(el).querySelector(".footer")!;
    expect(footer.textContent).toContain("2 selected");
    const groupButton = buttonWith(el, "Group");
    expect(groupButton.disabled).toBe(false);
    groupButton.click();
    await settle(el);
    const dialog = root(el).querySelector("dialog")!;
    const ok = () => [...dialog.querySelectorAll("button")].find((b) => b.textContent!.includes("OK"))!;
    // A name is needed, and one the server's groups do not use yet.
    expect(ok().disabled).toBe(true);
    const input = dialog.querySelector<HTMLInputElement>('input[type="text"]')!;
    input.value = "Media";
    input.dispatchEvent(new Event("input"));
    await settle(el);
    expect(ok().disabled).toBe(true);
    expect(dialog.textContent).toContain("There is already a group called Media here");
    input.value = " Rack ";
    input.dispatchEvent(new Event("input"));
    await settle(el);
    ok().click();
    await settle(el);
    expect(el._changes).toEqual([
      {
        type: "create_group",
        id: expect.stringMatching(/^[0-9a-f]{32}$/),
        name: "Rack",
        parent: "sensor.server",
        group: null,
        members: ["sensor.nas"],
        groups: ["g1"],
      },
    ]);
    expect(el._multi.size).toBe(0);
    // A group created now starts expanded, around the NAS and the group Media.
    const id = (el._changes[0] as { id: string }).id;
    expect(el._collapsed.has(`group:${id}`)).toBe(false);
    expect(group(el, id).textContent).toContain("Rack");
    expect(frame(el, id)).not.toBeNull();
    expect(lastCall(mock, "energy_flow_mapper/validate")).toMatchObject({ changes: el._changes });
  });

  it("selects with the touch mode", async () => {
    const el = await mount(groupMock());
    const select = buttonWith(el, "Select");
    expect(select.getAttribute("aria-pressed")).toBe("false");
    select.click();
    await settle(el);
    expect(buttonWith(el, "Select").getAttribute("aria-pressed")).toBe("true");
    node(el, "sensor.nas").click();
    group(el, "g1").click();
    await settle(el);
    expect([...el._multi]).toEqual(["sensor.nas", "group:g1"]);
    expect(el._selected).toBeNull();
    expect(root(el).querySelector("dialog[open]")).toBeNull();
    expect(root(el).querySelector(".footer")!.textContent).toContain("2 selected");
    buttonWith(el, "Clear selection").click();
    await settle(el);
    expect(el._multi.size).toBe(0);
    // Still in select mode: the bar stays, with a way out.
    expect(root(el).querySelector(".footer")!.textContent).toContain("0 selected");
    // Leaving the mode drops the selection, and taps select for the details again.
    node(el, "sensor.nas").click();
    buttonWith(el, "Select").click();
    await settle(el);
    expect(el._multi.size).toBe(0);
    node(el, "sensor.nas").click();
    await settle(el);
    expect(el._selected).toBe("sensor.nas");
  });

  it("does not group devices of different parents", async () => {
    const el = await mount(groupMock());
    ctrlClick(node(el, "sensor.nas"));
    ctrlClick(node(el, "sensor.tv"));
    await settle(el);
    const groupButton = buttonWith(el, "Group");
    expect(groupButton.disabled).toBe(true);
    expect(groupButton.title).toBe("Only devices with the same parent");
    // A device the draft removes leaves the selection.
    el._change({ type: "remove", stat: "sensor.tv" });
    await settle(el);
    expect([...el._multi]).toEqual(["sensor.nas"]);
    expect(buttonWith(el, "Group").disabled).toBe(false);
    // Switching tabs drops the selection.
    el.setTab("water");
    await settle(el);
    expect(el._multi.size).toBe(0);
  });

  it("leaves the select mode when switching tabs", async () => {
    const el = await mount(groupMock());
    el.setSelectMode(true);
    el.setTab("water");
    await settle(el);
    expect(el._selectMode).toBe(false);
    expect(buttonWith(el, "Select").getAttribute("aria-pressed")).toBe("false");
  });

  it("drags a device into a group and out again", async () => {
    const el = await mount(groupMock());
    drag(node(el, "sensor.nas"), group(el, "g1"));
    await settle(el);
    expect(el._changes).toEqual([{ type: "set_group", stat: "sensor.nas", group: "g1" }]);
    expect(group(el, "g1").textContent).toContain("2 devices");
    await expand(el, "g1");
    // Onto its real parent: it leaves the group.
    drag(node(el, "sensor.nas"), node(el, "sensor.server"));
    await settle(el);
    expect(el._changes.at(-1)).toEqual({ type: "set_group", stat: "sensor.nas", group: null });
    // Onto the frame: it joins the group again.
    drag(node(el, "sensor.nas"), frame(el, "g1")!);
    await settle(el);
    expect(el._changes.at(-1)).toEqual({ type: "set_group", stat: "sensor.nas", group: "g1" });
    // Not into the group it is in already.
    drag(node(el, "sensor.nas"), frame(el, "g1")!);
    await settle(el);
    expect(el._changes).toHaveLength(3);
  });

  it("drags a device of another parent into a group: move and set_group", async () => {
    const mock = groupMock();
    const el = await mount(mock);
    const before = mock.calls.filter((c) => c.type === "energy_flow_mapper/validate").length;
    drag(node(el, "sensor.tv"), group(el, "g1"));
    await settle(el);
    expect(el._changes).toEqual([
      { type: "move", stat: "sensor.tv", parent: "sensor.server" },
      { type: "set_group", stat: "sensor.tv", group: "g1" },
    ]);
    expect(group(el, "g1").textContent).toContain("2 devices");
    // Checked once for both.
    expect(mock.calls.filter((c) => c.type === "energy_flow_mapper/validate")).toHaveLength(before + 1);
    // The server cannot go into a group below itself.
    drag(node(el, "sensor.server"), group(el, "g1"));
    await settle(el);
    expect(el._changes).toHaveLength(2);
  });

  it("drags a group onto a device: move_group", async () => {
    const el = await mount(groupMock());
    // Not onto its own parent, where it is already.
    drag(group(el, "g1"), node(el, "sensor.server"));
    await settle(el);
    expect(el._changes).toEqual([]);
    drag(group(el, "g1"), node(el, "sensor.tv"));
    await settle(el);
    expect(el._changes).toEqual([{ type: "move_group", id: "g1", parent: "sensor.tv" }]);
    expect(el.draft.find((d) => d.stat_consumption === "sensor.sonos")?.included_in_stat).toBe("sensor.tv");
    expect(edgeList(el)).toContain("sensor.tv>group:g1");
    el._undoChange();
    // Onto a group of another parent: it moves there and into that group.
    el._change({ type: "create_group", id: "g2", name: "Living", parent: null, members: ["sensor.tv"], groups: [] });
    await settle(el);
    drag(group(el, "g1"), frame(el, "g2")!);
    await settle(el);
    expect(el._changes.at(-1)).toEqual({ type: "move_group", id: "g1", parent: null, group: "g2" });
    // Out of the frame onto Home, its real parent now: it leaves the group.
    drag(group(el, "g1"), root(el).querySelector<HTMLElement>(".block.home")!);
    await settle(el);
    expect(el._changes.at(-1)).toEqual({ type: "set_group", group_id: "g1", group: null });
  });

  it("lists group changes in the confirm dialog", async () => {
    const mock = groupMock("de");
    mock.responses["energy_flow_mapper/validate"] = {
      valid: true,
      issues: [],
      diff: [
        { type: "group_created", stat: "group:g2", id: "g2", name: "Küche", count: 4, kind: "electricity" },
        { type: "group_renamed", stat: "group:g1", id: "g1", from: "Media", to: "TV & Audio", kind: "electricity" },
        { type: "group_changed", stat: "group:g1", id: "g1", name: "Media", count: 1, kind: "electricity" },
        { type: "group_dissolved", stat: "group:g3", id: "g3", name: "Bad", kind: "water" },
      ],
    } satisfies ValidateResult;
    const el = await mount(mock);
    el._change({ type: "rename_group", id: "g1", name: "TV & Audio" });
    await el._openConfirm();
    await settle(el);
    const dialog = root(el).querySelector("dialog")!.textContent!;
    expect(dialog).toContain("Gruppe «Küche» erstellt (4 Geräte)");
    expect(dialog).toContain("Gruppe «Media» umbenannt in «TV & Audio»");
    expect(dialog).toContain("Gruppe «Media» geändert (1 Gerät)");
    expect(dialog).toContain("Wasser: Gruppe «Bad» aufgelöst");
    // Backups count them too.
    expect(el._summaryText({ group_created: 2 })).toBe("2 Gruppe(n) erstellt");
  });

  it("keeps group changes in the kept draft", async () => {
    const changes: Change[] = [
      { type: "create_group", id: "g2", name: "Rack", parent: "sensor.server", members: ["sensor.nas"], groups: [] },
      { type: "set_group", group_id: "g1", group: "g2" },
    ];
    const first = await mount(groupMock());
    for (const change of changes) {
      first._change(change);
    }
    await settle(first);
    first.remove();
    const again = await mount(groupMock());
    expect(again._changes).toEqual(changes);
    expect(text(again)).toContain("Your unsaved changes were restored");
    expect(group(again, "g2").textContent).toContain("Rack");
    // Media sits in Rack and is still collapsed.
    expect(group(again, "g1")).not.toBeNull();
    expect(again._collapsed.has("group:g1")).toBe(true);
  });

  it("draws groups as shown in the saved image", async () => {
    const el = await mount(groupMock());
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:image");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    const toPng = vi.fn(async (_svg: string, _w: number, _h: number) => new Blob(["png"]));
    el._toPng = toPng;
    try {
      await el._saveImage(false);
      expect(toPng.mock.calls[0][0]).toContain("Media");
      expect(toPng.mock.calls[0][0]).toContain("1 device");
      await expand(el, "g1");
      await el._saveImage(true);
      const hidden = toPng.mock.calls[1][0];
      expect(hidden).not.toContain("Media");
      expect(hidden).toContain("Group 1");
      expect(hidden).toContain('class="frame"');
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("takes back a drag that moves a device into a group of another parent as one step", async () => {
    const el = await mount(groupMock());
    el._change({ type: "rename", stat: "sensor.nas", name: "Disk" });
    drag(node(el, "sensor.tv"), group(el, "g1"));
    await settle(el);
    expect(el._changes).toHaveLength(3);
    el._undoChange();
    await settle(el);
    expect(el._changes).toEqual([{ type: "rename", stat: "sensor.nas", name: "Disk" }]);
    el._undoChange();
    expect(el._changes).toEqual([]);
  });

  it("drops a group onto a group of the same parent: set_group", async () => {
    const el = await mount(groupMock());
    el._change({ type: "create_group", id: "g2", name: "Rack", parent: "sensor.server", members: ["sensor.nas"], groups: [] });
    await settle(el);
    drag(group(el, "g1"), group(el, "g2"));
    await settle(el);
    expect(el._changes.at(-1)).toEqual({ type: "set_group", group_id: "g1", group: "g2" });
    expect(el._groups.find((g) => g.id === "g1")?.group).toBe("g2");
  });

  it("refuses a group dropped into its own nested group", async () => {
    const el = await mount(groupMock());
    el._change({ type: "create_group", id: "g2", name: "Rack", parent: "sensor.server", members: ["sensor.nas"], groups: ["g1"] });
    await settle(el);
    drag(group(el, "g2"), group(el, "g1"));
    await settle(el);
    expect(el._changes).toHaveLength(1);
  });

  it("refuses a move_group when a group of that name exists at the target", async () => {
    const el = await mount(groupMock());
    el._change({ type: "create_group", id: "g2", name: "Media", parent: null, members: ["sensor.tv"], groups: [] });
    await settle(el);
    drag(group(el, "g1"), root(el).querySelector<HTMLElement>(".block.home")!);
    await settle(el);
    expect(el._changes).toHaveLength(1);
    // Onto a device without such a group it moves.
    drag(group(el, "g1"), node(el, "sensor.tv"));
    await settle(el);
    expect(el._changes.at(-1)).toEqual({ type: "move_group", id: "g1", parent: "sensor.tv" });
  });

  // --- group actions, area suggestions, sum meter -----------------------------

  /** An energy meter as Home Assistant reports it. */
  function meter(entity_id: string, stateClass = "total_increasing", deviceClass = "energy"): HassEntity {
    return {
      entity_id,
      state: "12.5",
      attributes: { unit_of_measurement: "kWh", device_class: deviceClass, state_class: stateClass },
    };
  }

  function dialogEl(el: EnergyFlowMapperPanel): HTMLDialogElement {
    return root(el).querySelector("dialog")!;
  }

  function dialogButton(el: EnergyFlowMapperPanel, label: string): HTMLButtonElement {
    const button = [...dialogEl(el).querySelectorAll("button")].find((b) => b.textContent!.includes(label));
    if (!button) {
      throw new Error(`No dialog button "${label}"`);
    }
    return button;
  }

  async function typeName(el: EnergyFlowMapperPanel, value: string): Promise<void> {
    const input = dialogEl(el).querySelector<HTMLInputElement>('input[type="text"]')!;
    input.value = value;
    input.dispatchEvent(new Event("input"));
    await settle(el);
  }

  function members(el: EnergyFlowMapperPanel): string[] {
    return [...dialogEl(el).querySelectorAll<HTMLElement>(".sum-member")].map((m) => m.dataset.stat!);
  }

  it("renames and dissolves a group", async () => {
    const el = await mount(groupMock());
    groupActions(el, "g1");
    await settle(el);
    expect(dialogEl(el).querySelector("h2")!.textContent).toContain("Media");
    expect(dialogEl(el).textContent).toContain("Dissolve group");
    expect(dialogEl(el).textContent).toContain("Create sum meter");
    dialogButton(el, "Rename").click();
    await settle(el);
    expect(dialogEl(el).querySelector<HTMLInputElement>('input[type="text"]')!.value).toBe("Media");
    await typeName(el, " ");
    expect(dialogButton(el, "OK").disabled).toBe(true);
    await typeName(el, " Audio ");
    dialogButton(el, "OK").click();
    await settle(el);
    expect(el._changes).toEqual([{ type: "rename_group", id: "g1", name: "Audio" }]);
    expect(group(el, "g1").textContent).toContain("Audio");
    // Dissolving: the amp shows again, the group is gone.
    groupActions(el, "g1");
    await settle(el);
    dialogButton(el, "Dissolve group").click();
    await settle(el);
    expect(el._changes.at(-1)).toEqual({ type: "dissolve_group", id: "g1" });
    expect(group(el, "g1")).toBeNull();
    expect(node(el, "sensor.sonos")).not.toBeNull();
    expect(root(el).querySelector("dialog[open]")).toBeNull();
  });

  it("refuses a group name taken by another group of the parent", async () => {
    const el = await mount(groupMock());
    el._change({ type: "create_group", id: "g2", name: "Rack", parent: "sensor.server", members: ["sensor.nas"], groups: [] });
    el._dialog = { kind: "group", id: "g1" };
    await settle(el);
    dialogButton(el, "Rename").click();
    await settle(el);
    await typeName(el, "Rack");
    expect(dialogButton(el, "OK").disabled).toBe(true);
    expect(dialogEl(el).textContent).toContain("There is already a group called Rack here");
  });

  it("adds a power sensor that two members share once to the sum", async () => {
    const el = await mount(mockHass());
    el._change({ type: "set_rate", stat: "sensor.tv", stat_rate: "sensor.server_power" });
    const sum = (el as unknown as { _sumContext(): SumContext })._sumContext();
    expect(sumRates(sum, ["sensor.server", "sensor.tv"]).rates).toEqual(["sensor.server_power"]);
  });

  it("creates a sum meter from a group: add, move_group and moves, group gone", async () => {
    const mock = groupMock();
    const snap = groupSnapshot();
    // The NAS sits in the group "Shelf" inside "Media".
    snap.groups!.electricity!.push({ id: "g2", name: "Shelf", parent: "sensor.server", group: "g1", members: ["sensor.nas"] });
    mock.responses["energy_flow_mapper/get"] = snap;
    mock.hass.states["sensor.sonos"] = meter("sensor.sonos");
    mock.hass.states["sensor.nas"] = meter("sensor.nas");
    mock.responses["energy_flow_mapper/create_sum_meter"] = {
      entity_id: "sensor.media_energy",
      stat_rate: "sensor.media_power",
    };
    const el = await mount(mock);
    groupActions(el, "g1");
    await settle(el);
    dialogButton(el, "Create sum meter").click();
    await settle(el);
    expect(dialogEl(el).querySelector<HTMLInputElement>('input[type="text"]')!.value).toBe("Media Energy");
    expect(members(el)).toEqual(["sensor.sonos", "sensor.nas"]);
    // The group's devices are fixed.
    expect(dialogEl(el).querySelector(".sum-member button.remove")).toBeNull();
    expect(dialogEl(el).textContent).toContain("stays");
    dialogButton(el, "Create").click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/create_sum_meter")).toEqual({
      type: "energy_flow_mapper/create_sum_meter",
      kind: "electricity",
      name: "Media Energy",
      entity_ids: ["sensor.sonos", "sensor.nas"],
      rate_entity_ids: ["sensor.sonos_power", "sensor.nas_power"],
      rate_name: "Media Power",
    });
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.media_energy", parent: "sensor.server", stat_rate: "sensor.media_power" },
      { type: "move_group", id: "g2", parent: "sensor.media_energy" },
      { type: "move", stat: "sensor.sonos", parent: "sensor.media_energy" },
    ]);
    // Media is gone; Shelf now hangs from the new meter, with the NAS.
    expect(el._groups.map((g) => [g.id, g.parent, g.group])).toEqual([["g2", "sensor.media_energy", null]]);
    const parents = Object.fromEntries(el.draft.map((d) => [d.stat_consumption, d.included_in_stat ?? null]));
    expect(parents).toMatchObject({
      "sensor.media_energy": "sensor.server",
      "sensor.sonos": "sensor.media_energy",
      "sensor.nas": "sensor.media_energy",
    });
    expect(el._selected).toBe("sensor.media_energy");
    expect(text(el)).toContain("Sum meter “Media Energy” created");
    // One undo takes back the whole draft sequence; the helper stays.
    el._undoChange();
    await settle(el);
    expect(el._changes).toEqual([]);
  });

  it("creates a free sum meter from a device with a source added", async () => {
    const mock = mockHass();
    const snap = snapshot();
    snap.prefs.energy_sources.push({ type: "solar", stat_energy_from: "sensor.solar" });
    snap.stats["sensor.solar"] = info("sensor.solar", "Roof solar");
    mock.responses["energy_flow_mapper/get"] = snap;
    mock.hass.states["sensor.tv"] = meter("sensor.tv");
    mock.hass.states["sensor.import"] = meter("sensor.import");
    mock.responses["energy_flow_mapper/create_sum_meter"] = { entity_id: "sensor.tv_sum", stat_rate: null };
    const el = await mount(mock);
    el._dialog = { kind: "actions", stat: "sensor.tv" };
    await settle(el);
    dialogButton(el, "Create sum meter").click();
    await settle(el);
    expect(dialogEl(el).querySelector<HTMLInputElement>('input[type="text"]')!.value).toBe("TV Energy");
    expect(members(el)).toEqual(["sensor.tv"]);
    dialogButton(el, "Add sensor").click();
    await settle(el);
    // Devices and sources of the tab; not the TV itself.
    const offered = [...dialogEl(el).querySelectorAll<HTMLElement>("button.target")].map((b) => b.dataset.target);
    expect(offered).toContain("sensor.solar");
    expect(offered).toContain("sensor.import");
    expect(offered).toContain("sensor.server");
    expect(offered).not.toContain("sensor.tv");
    dialogEl(el).querySelector<HTMLButtonElement>('button.target[data-target="sensor.import"]')!.click();
    await settle(el);
    expect(members(el)).toEqual(["sensor.tv", "sensor.import"]);
    // Freely chosen sensors can be removed again.
    expect(dialogEl(el).querySelectorAll(".sum-member button.remove")).toHaveLength(2);
    await typeName(el, "Sub panel");
    dialogButton(el, "Create").click();
    await settle(el);
    // The TV has no power sensor, so there is no rate sum.
    expect(lastCall(mock, "energy_flow_mapper/create_sum_meter")).toEqual({
      type: "energy_flow_mapper/create_sum_meter",
      kind: "electricity",
      name: "Sub panel",
      entity_ids: ["sensor.tv", "sensor.import"],
    });
    // With a source and one device, the new meter replaces the TV, named as typed.
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.tv_sum", parent: null, name: "Sub panel" },
      { type: "remove", stat: "sensor.tv" },
    ]);
    // The grid sensor stays a source.
    expect(el.draft.some((d) => d.stat_consumption === "sensor.import")).toBe(false);
  });

  /**
   * The group setup plus a solar source with a power sensor, and meter
   * states for the server, the TV, the solar and the grid import.
   */
  function solarMock(): Mock {
    const mock = groupMock();
    const snap = groupSnapshot();
    snap.prefs.energy_sources.push({ type: "solar", stat_energy_from: "sensor.solar", stat_rate: "sensor.solar_power" });
    snap.stats["sensor.solar"] = info("sensor.solar", "Roof solar");
    mock.responses["energy_flow_mapper/get"] = snap;
    for (const stat of ["sensor.server", "sensor.tv", "sensor.solar", "sensor.import"]) {
      mock.hass.states[stat] = meter(stat);
    }
    mock.hass.states["sensor.solar_power"] = entity("sensor.solar_power", "300");
    mock.responses["energy_flow_mapper/create_sum_meter"] = {
      entity_id: "sensor.panel_energy",
      stat_rate: "sensor.panel_power",
    };
    return mock;
  }

  /** Open a free sum of `added` (from the first), named «Panel Energy». */
  async function openSum(el: EnergyFlowMapperPanel, added: string[]): Promise<void> {
    el._dialog = { kind: "sum", group: null, origin: added[0], added, picking: false };
    el._renameValue = "Panel Energy";
    await settle(el);
  }

  function replaceBox(el: EnergyFlowMapperPanel): HTMLInputElement | null {
    return dialogEl(el).querySelector<HTMLInputElement>(".sum-replace input[type=checkbox]");
  }

  function dialogText(el: EnergyFlowMapperPanel): string {
    return dialogEl(el).textContent!.replace(/\s+/g, " ");
  }

  function hasButton(el: EnergyFlowMapperPanel, label: string): boolean {
    return [...dialogEl(el).querySelectorAll("button")].some((b) => b.textContent!.includes(label));
  }

  function checkCalls(mock: Mock): number {
    return mock.calls.filter((c) => c.type === "energy_flow_mapper/daily_check").length;
  }

  it("sum with solar opens the setup instead of building", async () => {
    const mock = solarMock();
    // The setup asks for its preview at once; its own dialog is rebuilt elsewhere.
    mock.responses["energy_flow_mapper/solar_setup_preview"] = new Error("not here");
    const el = await mount(mock);
    await openSum(el, ["sensor.server", "sensor.solar"]);
    expect(dialogText(el)).toContain("A solar or part of one: Roof solar.");
    expect(dialogText(el)).toContain("A sum meter with a solar needs the guided setup “Solar feeds in here…”");
    expect(dialogButton(el, "Create").disabled).toBe(true);
    // No power sum, no replace offer, no check of the members: it is never built.
    expect(replaceBox(el)).toBeNull();
    expect(dialogText(el)).not.toContain("adds up their power");
    expect(checkCalls(mock)).toBe(0);
    dialogButton(el, "Set up the solar for Server & co").click();
    await settle(el);
    expect(el._dialog).toEqual({ kind: "solar", stat: "sensor.server", solar: "sensor.solar" });
    const setup = dialogEl(el).querySelector("efm-solar-setup") as unknown as { context: { stat: string; solar: string } };
    expect(setup.context).toMatchObject({ stat: "sensor.server", solar: "sensor.solar" });
    expect(lastCall(mock, "energy_flow_mapper/create_sum_meter")).toBeUndefined();
    el._dialog = null;
    await settle(el);
  });

  it("sum with a solar and two devices offers the setup for each", async () => {
    const mock = solarMock();
    mock.responses["energy_flow_mapper/solar_setup_preview"] = new Error("not here");
    const el = await mount(mock);
    await openSum(el, ["sensor.tv", "sensor.server", "sensor.solar"]);
    expect(dialogText(el)).toContain("needs the guided setup");
    expect(dialogText(el)).toContain("its gross meter then stays a device of its own");
    expect(hasButton(el, "Set up the solar for Server & co")).toBe(true);
    dialogButton(el, "Set up the solar for TV").click();
    await settle(el);
    expect(el._dialog).toEqual({ kind: "solar", stat: "sensor.tv", solar: "sensor.solar" });
    el._dialog = null;
    await settle(el);
    // Without a device the solar has nowhere to feed in.
    await openSum(el, ["sensor.solar", "sensor.import"]);
    expect(dialogText(el)).toContain("The sum has no device the solar could feed into");
    expect(hasButton(el, "Set up the solar")).toBe(false);
  });

  /** The solar setup plus «Roof total», a gross device (state class total) as `hold` says. */
  function holderMock(hold: "solar" | "holder" | null): Mock {
    const mock = solarMock();
    const snap = mock.responses["energy_flow_mapper/get"] as Snapshot;
    snap.prefs.device_consumption.push({ stat_consumption: "sensor.roof_total" });
    snap.stats["sensor.roof_total"] = info("sensor.roof_total", "Roof total");
    snap.solar_holds = { "sensor.solar": "solar", ...(hold ? { "sensor.roof_total": hold } : {}) };
    // A real gross meter counts total, like the TV here.
    mock.hass.states["sensor.roof_total"] = meter("sensor.roof_total", "total");
    mock.hass.states["sensor.tv"] = meter("sensor.tv", "total");
    return mock;
  }

  function grossBox(el: EnergyFlowMapperPanel, stat: string): HTMLInputElement | null {
    return dialogEl(el).querySelector<HTMLInputElement>(`.sum-member[data-stat="${stat}"] .sum-gross-ok input`);
  }

  it("sum with our gross meter builds", async () => {
    const mock = holderMock(null);
    const el = await mount(mock);
    await openSum(el, ["sensor.tv", "sensor.roof_total"]);
    expect(dialogText(el)).not.toContain("needs the guided setup");
    expect(grossBox(el, "sensor.roof_total")).toBeNull();
    expect(checkCalls(mock)).toBe(1);
    expect(dialogButton(el, "Create").disabled).toBe(false);
    dialogButton(el, "Create").click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/create_sum_meter")).toEqual({
      type: "energy_flow_mapper/create_sum_meter",
      kind: "electricity",
      name: "Panel Energy",
      entity_ids: ["sensor.tv", "sensor.roof_total"],
    });
  });

  it("sum with a hand-made gross meter builds only when marked", async () => {
    const mock = holderMock("holder");
    const el = await mount(mock);
    await openSum(el, ["sensor.tv", "sensor.roof_total"]);
    expect(dialogText(el)).toContain("Already hold a solar: Roof total.");
    expect(dialogText(el)).toContain("mark it below");
    expect(dialogButton(el, "Create").disabled).toBe(true);
    // Never a setup for the other device: the solar is in Roof total already.
    expect(hasButton(el, "Set up the solar")).toBe(false);
    expect(checkCalls(mock)).toBe(0);
    const box = grossBox(el, "sensor.roof_total")!;
    expect(box.checked).toBe(false);
    expect(box.closest("label")!.textContent!.replace(/\s+/g, " ")).toContain(
      "Roof total is already a gross meter (consumption with solar) – sum anyway",
    );
    box.click();
    await settle(el);
    // Marked: an ordinary sum, checked like any other.
    expect(grossBox(el, "sensor.roof_total")!.checked).toBe(true);
    expect(dialogText(el)).not.toContain("needs the guided setup");
    expect(checkCalls(mock)).toBe(1);
    expect(dialogButton(el, "Create").disabled).toBe(false);
    dialogButton(el, "Create").click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/create_sum_meter")).toEqual({
      type: "energy_flow_mapper/create_sum_meter",
      kind: "electricity",
      // The name still follows the members: nobody typed one.
      name: "TV Energy",
      entity_ids: ["sensor.tv", "sensor.roof_total"],
      gross_ok: ["sensor.roof_total"],
    });
    // Unticked again, it is blocked again.
    await openSum(el, ["sensor.tv", "sensor.roof_total"]);
    grossBox(el, "sensor.roof_total")!.click();
    await settle(el);
    grossBox(el, "sensor.roof_total")!.click();
    await settle(el);
    expect(dialogText(el)).toContain("needs the guided setup");
    expect(dialogButton(el, "Create").disabled).toBe(true);
  });

  it("a group's sum says to move a fixed solar holder out of the group, not to remove it", async () => {
    const mock = holderMock("holder");
    const snap = mock.responses["energy_flow_mapper/get"] as Snapshot;
    snap.groups = {
      electricity: [{ id: "g1", name: "Roof", parent: null, group: null, members: ["sensor.tv", "sensor.roof_total"] }],
    };
    const el = await mount(mock);
    el._openSum({ group: "g1" });
    await settle(el);
    const content = dialogText(el);
    expect(content).toContain("Already hold a solar: Roof total.");
    expect(content).toContain("move it out of the group first");
    expect(content).not.toContain("remove it from the sum");
    // A group's devices are fixed: no remove button.
    expect(dialogEl(el).querySelector('.sum-member[data-stat="sensor.roof_total"] button.remove')).toBeNull();
    expect(dialogButton(el, "Create").disabled).toBe(true);

    // The solar itself in a group: move it out, not remove it.
    snap.groups = {
      electricity: [{ id: "g2", name: "Roof", parent: null, group: null, members: ["sensor.solar", "sensor.tv"] }],
    };
    snap.prefs.device_consumption.push({ stat_consumption: "sensor.solar" });
    await el._load();
    el._openSum({ group: "g2" });
    await settle(el);
    expect(dialogText(el)).toContain("Move the solar out of the group first");
    expect(dialogText(el)).not.toContain("Sum the other devices without the solar");
  });

  it("sum never takes the solar itself", async () => {
    const mock = holderMock("solar");
    mock.responses["energy_flow_mapper/solar_setup_preview"] = new Error("not here");
    const el = await mount(mock);
    await openSum(el, ["sensor.server", "sensor.solar"]);
    expect(grossBox(el, "sensor.solar")).toBeNull();
    expect(dialogText(el)).toContain("needs the guided setup");
    expect(dialogButton(el, "Create").disabled).toBe(true);
    // A meter made only of the solar is the solar too: no mark, the setup instead.
    await openSum(el, ["sensor.server", "sensor.roof_total"]);
    expect(grossBox(el, "sensor.roof_total")).toBeNull();
    expect(dialogText(el)).toContain("A solar or part of one: Roof total.");
    expect(hasButton(el, "Set up the solar for Server & co")).toBe(true);
    expect(dialogButton(el, "Create").disabled).toBe(true);
  });

  it("sum with a solar removed only in the draft asks to save first", async () => {
    const mock = solarMock();
    const el = await mount(mock);
    el._change({ type: "unassign_source", stat: "sensor.solar", role: "production" });
    await settle(el);
    await openSum(el, ["sensor.server", "sensor.solar"]);
    expect(dialogText(el)).toContain("Roof solar: a solar changed in your draft only");
    expect(dialogText(el)).toContain("Save first, then create the sum.");
    expect(dialogText(el)).not.toContain("needs the guided setup");
    expect(dialogButton(el, "Create").disabled).toBe(true);
  });

  it("sum holding a solar that is only in the draft asks to save first", async () => {
    const mock = holderMock(null);
    (mock.responses["energy_flow_mapper/get"] as Snapshot).inputs = {
      "sensor.roof_total": ["sensor.new_power", "sensor.x"],
    };
    const el = await mount(mock);
    // The solar's new power sensor is in the draft only; the backend does not know it yet.
    el._change({ type: "set_source_rate", stat: "sensor.solar", role: "production", stat_rate: "sensor.new_power" });
    await settle(el);
    await openSum(el, ["sensor.tv", "sensor.roof_total"]);
    expect(dialogText(el)).toContain("Roof total: a solar changed in your draft only");
    expect(dialogButton(el, "Create").disabled).toBe(true);
    // Without that change it sums.
    el._undoChange();
    await settle(el);
    await openSum(el, ["sensor.tv", "sensor.roof_total"]);
    expect(dialogText(el)).not.toContain("changed in your draft only");
    expect(dialogButton(el, "Create").disabled).toBe(false);
  });

  it("sum gives a marked gross meter no setup button", async () => {
    const mock = holderMock("holder");
    mock.responses["energy_flow_mapper/solar_setup_preview"] = new Error("not here");
    const el = await mount(mock);
    await openSum(el, ["sensor.server", "sensor.roof_total", "sensor.solar"]);
    grossBox(el, "sensor.roof_total")!.click();
    await settle(el);
    expect(grossBox(el, "sensor.roof_total")!.checked).toBe(true);
    // The solar still routes into the setup, for the server only.
    expect(hasButton(el, "Set up the solar for Server & co")).toBe(true);
    expect(hasButton(el, "Set up the solar for Roof total")).toBe(false);
  });

  it("sum blocks a periodic draft member", async () => {
    const mock = solarMock();
    mock.hass.config = { time_zone: "Europe/Zurich" };
    mock.hass.states["sensor.printer"] = meter("sensor.printer");
    mock.responses["energy_flow_mapper/daily_check"] = (msg: { stats: string[] }) => ({
      unknown: false,
      evidence: Object.fromEntries(
        msg.stats.map((stat) => [
          stat,
          stat === "sensor.printer"
            ? {
                periodic: true,
                certain: false,
                reason: "drops",
                drops: [
                  { at: "2026-11-21T00:00:00+01:00", before: 1.5, after: 0 },
                  { at: "2026-11-22T06:00:00+01:00", before: 2.1, after: 0 },
                ],
                went_negative: false,
                series: [],
              }
            : { periodic: false, certain: false, reason: null, drops: [], went_negative: false, series: [] },
        ]),
      ),
    });
    const el = await mount(mock);
    // The printer is only in the draft, with its power sensor.
    el._change({ type: "add", stat: "sensor.printer", parent: null, stat_rate: "sensor.printer_power" });
    await settle(el);
    await openSum(el, ["sensor.server", "sensor.printer"]);
    expect(lastCall(mock, "energy_flow_mapper/daily_check")).toEqual({
      type: "energy_flow_mapper/daily_check",
      stats: ["sensor.server", "sensor.printer"],
      power: { "sensor.server": "sensor.server_power", "sensor.printer": "sensor.printer_power" },
    });
    const text = dialogText(el);
    expect(text).toContain("These meters start again at 0 now and then (daily, for example)");
    // The latest fall is the evidence, and the way on is named.
    expect(text).toContain("3D printer: fell on 11/22 at 06:00 AM from 2.1 kWh to 0 kWh");
    expect(text).toContain("use the device's lifetime total sensor instead");
    expect(text).toContain("create a meter from its power sensor");
    // With a solar on the tab, the setup is named too.
    expect(text).toContain("“Solar feeds in here…” builds the gross meter");
    expect(dialogButton(el, "Create").disabled).toBe(true);
    // Without the printer the sum can be built; what was checked is not asked again.
    const calls = checkCalls(mock);
    dialogEl(el).querySelector<HTMLButtonElement>('.sum-member[data-stat="sensor.printer"] button.remove')!.click();
    await settle(el);
    expect(checkCalls(mock)).toBe(calls);
    expect(dialogText(el)).not.toContain("start again at 0");
    expect(dialogButton(el, "Create").disabled).toBe(false);
    // A utility meter with a cycle says so; only the new member is asked.
    mock.responses["energy_flow_mapper/daily_check"] = {
      unknown: false,
      evidence: {
        "sensor.tv": { periodic: true, certain: true, reason: "utility_meter", drops: [], went_negative: false, series: [] },
      },
    };
    await openSum(el, ["sensor.tv", "sensor.server"]);
    expect(lastCall(mock, "energy_flow_mapper/daily_check")).toEqual({ type: "energy_flow_mapper/daily_check", stats: ["sensor.tv"] });
    expect(dialogText(el)).toContain("TV: a utility meter helper that resets in a cycle");
    expect(dialogButton(el, "Create").disabled).toBe(true);
  });

  it("sum member without evidence falls back to the last load's check", async () => {
    const mock = solarMock();
    const snap = mock.responses["energy_flow_mapper/get"] as Snapshot;
    snap.stats["sensor.tv"] = info("sensor.tv", "TV backlight", { daily_reset: true });
    const none = { periodic: null, certain: false, reason: "no_data", drops: [], went_negative: false, series: [] };
    mock.responses["energy_flow_mapper/daily_check"] = {
      unknown: false,
      evidence: { "sensor.tv": none, "sensor.server": none },
    };
    const el = await mount(mock);
    await openSum(el, ["sensor.server", "sensor.tv"]);
    // The TV fell back to 0 by the last load's check: it blocks.
    expect(dialogText(el)).toContain("TV: its statistics show it starting again at 0");
    expect(dialogButton(el, "Create").disabled).toBe(true);
    // The server could not be checked, and says so.
    const server = dialogEl(el).querySelector('.sum-member[data-stat="sensor.server"]')!;
    expect(server.textContent).toContain("Not checked");
    expect(dialogEl(el).querySelector('.sum-member[data-stat="sensor.tv"]')!.textContent).not.toContain("Not checked");
  });

  it("sum retry when daily check unknown", async () => {
    const mock = solarMock();
    let answer: unknown = { unknown: true, evidence: {} };
    let resolve: (value: unknown) => void = () => {};
    mock.responses["energy_flow_mapper/daily_check"] = () => answer;
    const el = await mount(mock);
    await openSum(el, ["sensor.server", "sensor.tv"]);
    expect(dialogText(el)).toContain("Not checked");
    // Not a dead end: the sum can still be built, and the check can run again.
    expect(dialogButton(el, "Create").disabled).toBe(false);
    // Not while something is being created.
    el._busy = true;
    await settle(el);
    expect(dialogButton(el, "Check again").disabled).toBe(true);
    el._busy = false;
    await settle(el);
    answer = new Promise((r) => (resolve = r));
    dialogButton(el, "Check again").click();
    await settle(el);
    // While it runs, Create waits and says why.
    expect(dialogText(el)).toContain("Checking whether a meter starts again at 0");
    expect(dialogButton(el, "Create").disabled).toBe(true);
    const fine = { periodic: false, certain: false, reason: null, drops: [], went_negative: false, series: [] };
    resolve({
      unknown: false,
      evidence: {
        "sensor.server": fine,
        "sensor.tv": { periodic: true, certain: true, reason: "last_reset", drops: [], went_negative: false, series: [] },
      },
    });
    await settle(el);
    expect(dialogText(el)).not.toContain("Not checked");
    expect(dialogText(el)).toContain("TV: its start time (last_reset) changes");
    expect(dialogButton(el, "Create").disabled).toBe(true);
    // A failed request is unknown too.
    answer = new Error("lost");
    await openSum(el, ["sensor.nas"]);
    expect(dialogText(el)).toContain("Not checked");
  });

  it("sum says why Create is disabled", async () => {
    const el = await mount(solarMock());
    await openSum(el, ["sensor.server", "sensor.tv"]);
    el._renameValue = " ";
    await settle(el);
    expect(dialogButton(el, "Create").disabled).toBe(true);
    expect(dialogText(el)).toContain("Give the helper a name.");
    el._dialog = { kind: "sum", group: null, origin: "sensor.tv", added: [], picking: false };
    el._renameValue = "Panel Energy";
    await settle(el);
    expect(dialogText(el)).toContain("Add at least one sensor.");
  });

  it("sum name prefilled with old user name and used for both", async () => {
    const mock = solarMock();
    mock.responses["energy_flow_mapper/create_sum_meter"] = { entity_id: "sensor.tv_sum", stat_rate: null };
    const el = await mount(mock);
    const input = () => dialogEl(el).querySelector<HTMLInputElement>('input[type="text"]')!;
    const addImport = async () => {
      dialogButton(el, "Add sensor").click();
      await settle(el);
      dialogEl(el).querySelector<HTMLButtonElement>('button.target[data-target="sensor.import"]')!.click();
      await settle(el);
    };
    el._dialog = { kind: "actions", stat: "sensor.tv" };
    await settle(el);
    dialogButton(el, "Create sum meter").click();
    await settle(el);
    expect(input().value).toBe("TV Energy");
    await addImport();
    // The sum takes the TV's place: the field holds the name the user gave the TV.
    expect(replaceBox(el)!.checked).toBe(true);
    expect(input().value).toBe("TV");
    // Unticked, the sum is a meter of its own again.
    replaceBox(el)!.click();
    await settle(el);
    expect(input().value).toBe("TV Energy");
    replaceBox(el)!.click();
    await settle(el);
    expect(input().value).toBe("TV");
    dialogButton(el, "Create").click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/create_sum_meter")).toMatchObject({ name: "TV" });
    expect(el._changes[0]).toEqual({ type: "add", stat: "sensor.tv_sum", parent: null, name: "TV" });
    expect(el._toast).toBe("Sum meter “TV” created and added to the draft.");
    // A typed name names the helper and the device, and is kept when members change.
    el._undoChange();
    await settle(el);
    el._openSum({ origin: "sensor.tv" });
    await settle(el);
    await typeName(el, "Telly");
    await addImport();
    expect(input().value).toBe("Telly");
    dialogButton(el, "Create").click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/create_sum_meter")).toMatchObject({ name: "Telly" });
    expect(el._changes[0]).toEqual({ type: "add", stat: "sensor.tv_sum", parent: null, name: "Telly" });
    expect(el._toast).toBe("Sum meter “Telly” created and added to the draft.");
    // A device without a name of its own keeps the default; the helper's name shows.
    el._undoChange();
    await settle(el);
    el._openSum({ origin: "sensor.server" });
    await settle(el);
    await addImport();
    expect(input().value).toBe("Server & co Energy");
    dialogButton(el, "Create").click();
    await settle(el);
    expect(el._changes[0]).toEqual({ type: "add", stat: "sensor.tv_sum", parent: null });
  });

  it("sum tab switch during create keeps the tab", async () => {
    const mock = mockHass();
    const snap = snapshot();
    snap.prefs.device_consumption_water = [{ stat_consumption: "sensor.tap", stat_rate: "sensor.tap_flow" }];
    snap.stats["sensor.tap"] = info("sensor.tap", "Garden tap", { unit: "L", device_class: "water" });
    mock.responses["energy_flow_mapper/get"] = snap;
    mock.hass.states["sensor.tap"] = meter("sensor.tap", "total_increasing", "water");
    let resolve: (value: unknown) => void = () => {};
    mock.responses["energy_flow_mapper/create_sum_meter"] = () => new Promise((r) => (resolve = r));
    const el = await mount(mock);
    el.setTab("water");
    el._openSum({ origin: "sensor.tap" });
    await settle(el);
    dialogButton(el, "Create").click();
    await settle(el);
    // The user goes to the electricity tab before the answer comes.
    el.setTab("electricity");
    resolve({ entity_id: "sensor.garden", stat_rate: "sensor.garden_flow" });
    await settle(el);
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.garden", parent: null, stat_rate: "sensor.garden_flow", kind: "water" },
      { type: "move", stat: "sensor.tap", parent: "sensor.garden", kind: "water" },
    ]);
    expect(el.draftOf("water").map((d) => d.stat_consumption)).toEqual(["sensor.tap", "sensor.garden"]);
    expect(el.draftOf("electricity").some((d) => d.stat_consumption === "sensor.garden")).toBe(false);
    // The user stays where they went.
    expect(el._tab).toBe("electricity");
  });

  it("sum with source preselects replace and replaces the device", async () => {
    const mock = solarMock();
    mock.responses["energy_flow_mapper/create_sum_meter"] = { entity_id: "sensor.panel_energy", stat_rate: null };
    const el = await mount(mock);
    await openSum(el, ["sensor.server", "sensor.import"]);
    expect(replaceBox(el)!.checked).toBe(true);
    expect(dialogEl(el).querySelector(".sum-replace")!.textContent).toContain("Replace Server & co");
    expect(dialogEl(el).textContent).toContain(
      "It is already part of the sum; below the new meter it would count twice.",
    );
    expect(dialogEl(el).textContent).toContain("Its meter then takes the place of Server & co in your draft");
    expect(dialogEl(el).textContent).not.toContain("every device in the sum moves below it");
    dialogButton(el, "Create").click();
    await settle(el);
    // One step: the new meter takes the server's place, its children and their group.
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.panel_energy", parent: null },
      { type: "move_group", id: "g1", parent: "sensor.panel_energy" },
      { type: "move", stat: "sensor.sonos", parent: "sensor.panel_energy" },
      { type: "move", stat: "sensor.nas", parent: "sensor.panel_energy" },
      { type: "remove", stat: "sensor.server" },
    ]);
    expect(el.draft.some((d) => d.stat_consumption === "sensor.server")).toBe(false);
    expect(el._groups.map((g) => [g.id, g.parent, g.members])).toEqual([["g1", "sensor.panel_energy", ["sensor.sonos"]]]);
    expect(el._selected).toBe("sensor.panel_energy");
    el._undoChange();
    await settle(el);
    expect(el._changes).toEqual([]);
  });

  it("sum of a group with a source replaces its device in the group's place", async () => {
    const mock = solarMock();
    mock.hass.states["sensor.sonos"] = meter("sensor.sonos");
    mock.responses["energy_flow_mapper/create_sum_meter"] = { entity_id: "sensor.panel_energy", stat_rate: null };
    const el = await mount(mock);
    el._openSum({ group: "g1" });
    el._dialog = { ...(el._dialog as Extract<typeof el._dialog, { kind: "sum" }>), added: ["sensor.import"] };
    await settle(el);
    expect(replaceBox(el)!.checked).toBe(true);
    dialogButton(el, "Create").click();
    await settle(el);
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.panel_energy", parent: "sensor.server" },
      { type: "remove", stat: "sensor.sonos" },
    ]);
    // The group is left empty and gone; the meter is where it was.
    expect(el._groups).toEqual([]);
  });

  it("sum with two devices and a source keeps today's behaviour", async () => {
    const mock = solarMock();
    mock.responses["energy_flow_mapper/create_sum_meter"] = { entity_id: "sensor.panel_energy", stat_rate: null };
    const el = await mount(mock);
    await openSum(el, ["sensor.tv", "sensor.server", "sensor.import"]);
    // Only one meter can take a place: no offer.
    expect(replaceBox(el)).toBeNull();
    dialogButton(el, "Create").click();
    await settle(el);
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.panel_energy", parent: null },
      { type: "move", stat: "sensor.tv", parent: "sensor.panel_energy" },
      { type: "move", stat: "sensor.server", parent: "sensor.panel_energy" },
    ]);
    // Unticked, the one device moves below the new meter.
    el._undoChange();
    await openSum(el, ["sensor.server", "sensor.import"]);
    replaceBox(el)!.click();
    await settle(el);
    expect(replaceBox(el)!.checked).toBe(false);
    expect(dialogEl(el).textContent).toContain("every device in the sum moves below it");
    dialogButton(el, "Create").click();
    await settle(el);
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.panel_energy", parent: null },
      { type: "move", stat: "sensor.server", parent: "sensor.panel_energy" },
    ]);
  });

  it("sum names members without power sensor", async () => {
    const mock = solarMock();
    mock.responses["energy_flow_mapper/create_sum_meter"] = { entity_id: "sensor.panel_energy", stat_rate: null };
    const el = await mount(mock);
    await openSum(el, ["sensor.tv", "sensor.server"]);
    expect(dialogEl(el).textContent).toContain("No power sum, because these have no power sensor: TV.");
    expect(dialogEl(el).textContent).not.toContain("adds up their power");
    // Grid and battery never add their power.
    await openSum(el, ["sensor.server", "sensor.import"]);
    expect(dialogEl(el).textContent).toContain("grid and battery cannot be added up");
    expect(dialogEl(el).textContent).not.toContain("have no power sensor");
    dialogButton(el, "Create").click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/create_sum_meter")).toEqual({
      type: "energy_flow_mapper/create_sum_meter",
      kind: "electricity",
      name: "Panel Energy",
      entity_ids: ["sensor.server", "sensor.import"],
    });
  });

  it("sum of meters with different state classes says so", async () => {
    const mock = solarMock();
    mock.hass.states["sensor.server"] = meter("sensor.server", "total");
    const el = await mount(mock);
    await openSum(el, ["sensor.server", "sensor.tv"]);
    const text = dialogText(el);
    expect(text).toContain("do not all have the same state class");
    // Each member's class, and what to do with a meter that counts total.
    expect(text).toContain("Server & co: total, TV: total_increasing");
    expect(text).toContain("keep these devices separate in the tree");
    expect(text).not.toContain("Solar feeds in here");
    expect(dialogButton(el, "Create").disabled).toBe(true);
  });

  it("sum with a water source makes no flow sum", async () => {
    const mock = mockHass();
    const snap = snapshot();
    snap.prefs.device_consumption_water = [{ stat_consumption: "sensor.tap", stat_rate: "sensor.tap_flow" }];
    snap.prefs.energy_sources.push({ type: "water", stat_energy_from: "sensor.water_main", stat_rate: "sensor.main_flow" });
    snap.stats["sensor.tap"] = info("sensor.tap", "Garden tap", { unit: "L", device_class: "water" });
    snap.stats["sensor.water_main"] = info("sensor.water_main", "Water main", { unit: "L", device_class: "water" });
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    el.setTab("water");
    await openSum(el, ["sensor.tap", "sensor.water_main"]);
    expect(dialogEl(el).textContent).toContain("the flow of a water source cannot be added to a flow sum");
    expect(dialogEl(el).textContent).not.toContain("have no flow sensor");
    expect(dialogEl(el).textContent).not.toContain("adds up their flow");
  });

  it("puts a sum meter of a nested group in the group's place", async () => {
    const mock = groupMock();
    const snap = groupSnapshot();
    snap.groups!.electricity!.push({ id: "g2", name: "Shelf", parent: "sensor.server", group: "g1", members: ["sensor.nas"] });
    mock.responses["energy_flow_mapper/get"] = snap;
    mock.hass.states["sensor.nas"] = meter("sensor.nas");
    mock.responses["energy_flow_mapper/create_sum_meter"] = { entity_id: "sensor.shelf_energy", stat_rate: null };
    const el = await mount(mock);
    el._openSum({ group: "g2" });
    await settle(el);
    dialogButton(el, "Create").click();
    await settle(el);
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.shelf_energy", parent: "sensor.server" },
      { type: "set_group", stat: "sensor.shelf_energy", group: "g1" },
      { type: "move", stat: "sensor.nas", parent: "sensor.shelf_energy" },
    ]);
    expect(el._groups.map((g) => [g.id, g.members])).toEqual([["g1", ["sensor.sonos", "sensor.shelf_energy"]]]);
  });

  it("creates a water sum meter with a flow sum", async () => {
    const mock = mockHass();
    const snap = snapshot();
    snap.prefs.device_consumption_water = [{ stat_consumption: "sensor.tap", stat_rate: "sensor.tap_flow" }];
    snap.stats["sensor.tap"] = info("sensor.tap", "Garden tap", { unit: "L", device_class: "water" });
    mock.responses["energy_flow_mapper/get"] = snap;
    mock.hass.states["sensor.tap"] = meter("sensor.tap", "total_increasing", "water");
    mock.responses["energy_flow_mapper/create_sum_meter"] = { entity_id: "sensor.garden", stat_rate: "sensor.garden_flow" };
    const el = await mount(mock);
    el.setTab("water");
    el._dialog = { kind: "actions", stat: "sensor.tap" };
    await settle(el);
    dialogButton(el, "Create sum meter").click();
    await settle(el);
    expect(dialogEl(el).textContent).toContain("“Garden tap Flow” adds up their flow");
    dialogButton(el, "Create").click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/create_sum_meter")).toMatchObject({
      kind: "water",
      name: "Garden tap Water",
      entity_ids: ["sensor.tap"],
      rate_entity_ids: ["sensor.tap_flow"],
      rate_name: "Garden tap Flow",
    });
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.garden", parent: null, stat_rate: "sensor.garden_flow", kind: "water" },
      { type: "move", stat: "sensor.tap", parent: "sensor.garden", kind: "water" },
    ]);
    // An energy meter is not a water meter.
    el._dialog = { kind: "sum", group: null, origin: "sensor.tap", added: ["sensor.tap", "sensor.tv"], picking: false };
    mock.hass.states["sensor.tv"] = meter("sensor.tv");
    await settle(el);
    expect(dialogEl(el).querySelector('.sum-member[data-stat="sensor.tv"]')!.textContent).toContain(
      "Device class is not water",
    );
  });

  it("does not offer the meter's parent or devices above or below the sum", async () => {
    const el = await mount(mockHass());
    const offered = () => [...dialogEl(el).querySelectorAll<HTMLElement>("button.target")].map((b) => b.dataset.target);
    // From the amp: the server is the new meter's parent.
    el._dialog = { kind: "sum", group: null, origin: "sensor.sonos", added: ["sensor.sonos"], picking: true };
    await settle(el);
    expect(offered()).toEqual(["sensor.tv", "sensor.import", "sensor.export"]);
    // With the server in the sum, its amp is not offered.
    el._dialog = { kind: "sum", group: null, origin: "sensor.tv", added: ["sensor.tv", "sensor.server"], picking: true };
    await settle(el);
    expect(offered()).toEqual(["sensor.import", "sensor.export"]);
    // Nothing left to add.
    el._dialog = {
      kind: "sum",
      group: null,
      origin: "sensor.tv",
      added: ["sensor.tv", "sensor.server", "sensor.import", "sensor.export"],
      picking: true,
    };
    await settle(el);
    expect(dialogEl(el).textContent).toContain("No other sensor can be added.");
    // Removing every sensor leaves nothing to create.
    el._dialog = { kind: "sum", group: null, origin: "sensor.tv", added: [], picking: false };
    await settle(el);
    expect(dialogButton(el, "Create").disabled).toBe(true);
  });

  it("refuses a sum with an external statistic", async () => {
    const mock = mockHass();
    const snap = snapshot();
    snap.prefs.device_consumption.push({ stat_consumption: "portal:sub" });
    snap.stats["portal:sub"] = info("portal:sub", "Portal sub meter", { entity_id: null });
    snap.prefs.device_consumption.push({ stat_consumption: "sensor.boiler" });
    snap.stats["sensor.boiler"] = info("sensor.boiler", "Boiler");
    mock.responses["energy_flow_mapper/get"] = snap;
    mock.hass.states["sensor.tv"] = meter("sensor.tv");
    mock.hass.states["sensor.boiler"] = meter("sensor.boiler", "measurement");
    mock.responses["energy_flow_mapper/create_sum_meter"] = {
      translation_key: "sum_not_possible",
      translation_placeholders: { entity: "sensor.tv" },
    };
    const el = await mount(mock);
    el._dialog = { kind: "sum", group: null, origin: "sensor.tv", added: ["sensor.tv", "portal:sub"], picking: false };
    el._renameValue = "Sum";
    await settle(el);
    const external = dialogEl(el).querySelector('.sum-member[data-stat="portal:sub"]')!;
    expect(external.textContent).toContain("External statistic");
    expect(dialogButton(el, "Create").disabled).toBe(true);
    expect(dialogEl(el).textContent).toContain("cannot be summed");
    // Removed, it can be created; a sensor without a meter state class cannot.
    external.querySelector<HTMLButtonElement>("button.remove")!.click();
    await settle(el);
    expect(dialogButton(el, "Create").disabled).toBe(false);
    el._dialog = { kind: "sum", group: null, origin: "sensor.tv", added: ["sensor.tv", "sensor.boiler"], picking: false };
    await settle(el);
    expect(dialogEl(el).querySelector('.sum-member[data-stat="sensor.boiler"]')!.textContent).toContain(
      "State class is not total or total increasing",
    );
    expect(dialogButton(el, "Create").disabled).toBe(true);
    // Different meter state classes cannot be summed either.
    mock.hass.states["sensor.boiler"] = meter("sensor.boiler", "total");
    el.requestUpdate();
    await settle(el);
    expect(dialogEl(el).textContent).toContain("do not all have the same state class");
    expect(dialogButton(el, "Create").disabled).toBe(true);
    // The backend's refusal is shown as other errors are.
    el._dialog = { kind: "sum", group: null, origin: "sensor.tv", added: ["sensor.tv"], picking: false };
    await settle(el);
    el._renameValue = "Kept name";
    await settle(el);
    dialogButton(el, "Create").click();
    await settle(el);
    // The dialog stays open with the reason; nothing typed is lost.
    expect(el._dialog?.kind).toBe("sum");
    expect(dialogEl(el).querySelector(".sum-error")!.textContent).toContain("sensor.tv cannot be summed");
    expect(el._renameValue).toBe("Kept name");
    expect(el._changes).toEqual([]);
  });

  it("suggests groups from areas as one undo step", async () => {
    const mock = mockHass("de");
    const snap = snapshot();
    snap.prefs.device_consumption.push(
      { stat_consumption: "sensor.nas", included_in_stat: "sensor.server" },
      { stat_consumption: "sensor.lamp" },
    );
    snap.stats["sensor.nas"] = info("sensor.nas", "NAS", { area_name: "Rack" });
    snap.stats["sensor.sonos"] = info("sensor.sonos", "Sonos amp", { area_name: "Rack" });
    snap.stats["sensor.tv"] = info("sensor.tv", "TV backlight", { area_name: "Wohnzimmer" });
    snap.stats["sensor.lamp"] = info("sensor.lamp", "Lamp", { area_name: "Wohnzimmer" });
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    el._change({ type: "rename", stat: "sensor.tv", name: "Fernseher" });
    await settle(el);
    const before = mock.calls.filter((c) => c.type === "energy_flow_mapper/validate").length;
    buttonWith(el, "Gruppen aus Bereichen vorschlagen").click();
    await settle(el);
    expect(el._changes.slice(1)).toEqual([
      expect.objectContaining({ type: "create_group", name: "Wohnzimmer", parent: null, members: ["sensor.tv", "sensor.lamp"] }),
      expect.objectContaining({ type: "create_group", name: "Rack", parent: "sensor.server", members: ["sensor.sonos", "sensor.nas"] }),
    ]);
    expect(mock.calls.filter((c) => c.type === "energy_flow_mapper/validate")).toHaveLength(before + 1);
    expect(el._groups.map((g) => g.name).sort()).toEqual(["Rack", "Wohnzimmer"]);
    el._undoChange();
    await settle(el);
    expect(el._changes).toEqual([{ type: "rename", stat: "sensor.tv", name: "Fernseher" }]);
  });

  it("says when there is nothing to suggest", async () => {
    const el = await mount(mockHass());
    buttonWith(el, "Suggest groups from areas").click();
    await settle(el);
    expect(el._changes).toEqual([]);
    expect(root(el).querySelector(".toast")!.textContent).toContain("No groups to suggest");
    // Gas has no devices, so nothing to group there.
    el.setTab("gas");
    await settle(el);
    expect(() => buttonWith(el, "Suggest groups from areas")).toThrow();
  });

  it("takes back all applied suggestions as one step", async () => {
    const mock = groupMock();
    const snap = groupSnapshot();
    snap.child_pairs = [
      { kind: "electricity", stat: "sensor.tv", parent: "sensor.server" },
      { kind: "electricity", stat: "sensor.nas", parent: "sensor.tv" },
    ];
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    buttonWith(el, "Apply all suggestions").click();
    await settle(el);
    expect(el._changes).toHaveLength(2);
    el._undoChange();
    expect(el._changes).toEqual([]);
  });

  // --- replace a device -------------------------------------------------------

  it("replaces a grouped device with a free sensor in one step", async () => {
    const el = await mount(groupMock());
    el._dialog = { kind: "actions", stat: "sensor.sonos" };
    await settle(el);
    dialogButton(el, "Replace with …").click();
    await settle(el);
    expect(dialogEl(el).querySelector("h2")!.textContent).toContain("Replace Sonos amp with …");
    expect(dialogEl(el).textContent).toContain("Takes over place, child devices, group and the name you set");
    // The free sensors of the tab, with the suggested power sensor.
    const offered = [...dialogEl(el).querySelectorAll<HTMLElement>("button.target")].map((b) => b.dataset.target);
    expect(offered).toEqual(["sensor.printer", "sensor.attic", "portal:import"]);
    expect(dialogEl(el).textContent).toContain("Power sensor: sensor.printer_power");
    dialogEl(el).querySelector<HTMLButtonElement>('button.target[data-target="sensor.printer"]')!.click();
    await settle(el);
    expect(el._dialog).toBeNull();
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.printer", parent: "sensor.server", stat_rate: "sensor.printer_power" },
      { type: "set_group", stat: "sensor.printer", group: "g1" },
      { type: "remove", stat: "sensor.sonos" },
    ]);
    expect(el._groups.map((g) => [g.id, g.members])).toEqual([["g1", ["sensor.printer"]]]);
    expect(el._selected).toBe("sensor.printer");
    // One undo takes back the whole replacement.
    el._undoChange();
    await settle(el);
    expect(el._changes).toEqual([]);
  });

  it("replaces a parent: its children and their groups follow", async () => {
    const el = await mount(groupMock());
    el._replace("sensor.server", "sensor.attic");
    await settle(el);
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.attic", parent: null },
      { type: "move_group", id: "g1", parent: "sensor.attic" },
      { type: "move", stat: "sensor.sonos", parent: "sensor.attic" },
      { type: "move", stat: "sensor.nas", parent: "sensor.attic" },
      { type: "remove", stat: "sensor.server" },
    ]);
    expect(el._groups.map((g) => [g.id, g.parent, g.members])).toEqual([["g1", "sensor.attic", ["sensor.sonos"]]]);
    const parents = Object.fromEntries(el.draft.map((d) => [d.stat_consumption, d.included_in_stat ?? null]));
    expect(parents).toEqual({
      "sensor.attic": null,
      "sensor.sonos": "sensor.attic",
      "sensor.nas": "sensor.attic",
      "sensor.tv": null,
    });
  });

  it("keeps the name the user set, not the old power sensor", async () => {
    const el = await mount(mockHass());
    el._replace("sensor.tv", "sensor.attic", null);
    await settle(el);
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.attic", parent: null, name: "TV" },
      { type: "remove", stat: "sensor.tv" },
    ]);
    expect(el.draft.find((d) => d.stat_consumption === "sensor.attic")).toEqual({
      stat_consumption: "sensor.attic",
      name: "TV",
    });
  });

  it("replaces a water device with a free water meter and its flow sensor", async () => {
    const mock = mockHass();
    const snap = snapshot();
    snap.prefs.device_consumption_water = [{ stat_consumption: "sensor.old_tap", name: "Garden" }];
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    el.setTab("water");
    el._dialog = { kind: "replace", stat: "sensor.old_tap" };
    await settle(el);
    expect(dialogEl(el).textContent).toContain("Flow sensor: sensor.tap_flow");
    dialogEl(el).querySelector<HTMLButtonElement>('button.target[data-target="sensor.tap"]')!.click();
    await settle(el);
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.tap", parent: null, name: "Garden", stat_rate: "sensor.tap_flow", kind: "water" },
      { type: "remove", stat: "sensor.old_tap", kind: "water" },
    ]);
  });
});

describe("robustness and phone fixes", () => {
  function css(): string {
    return EnergyFlowMapperPanel.styles.cssText.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
  }

  /** The declarations of every rule whose selector list contains `selector` exactly. */
  function rules(selector: string): string {
    const found: string[] = [];
    for (const match of css().matchAll(/([^{}]+)\{([^}]*)\}/g)) {
      const selectors = match[1].split(",").map((s) => s.trim());
      if (selectors.includes(selector)) {
        found.push(match[2]);
      }
    }
    return found.join(";");
  }

  function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((r) => (resolve = r));
    return { promise, resolve };
  }

  it("shows a source of a type the panel does not know instead of a blank panel", async () => {
    const mock = mockHass();
    const snap = snapshot();
    snap.prefs.energy_sources.push({ type: "heat", stat_energy_from: "sensor.heat" });
    snap.stats["sensor.heat"] = info("sensor.heat", "Heat meter");
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    expect(text(el)).toContain("Heat meter");
    expect(text(el)).toContain("heat");
  });

  it("gives the image canvas the size of the picture, footer included", async () => {
    const mock = mockHass();
    const snap = snapshot();
    snap.prefs.energy_sources.push({ type: "gas", stat_energy_from: "sensor.gas" });
    snap.stats["sensor.gas"] = info("sensor.gas", "Gas meter", { unit: "m³", device_class: "gas" });
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    el.setTab("gas");
    await settle(el);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:image");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    const toPng = vi.fn(async (_svg: string, _w: number, _h: number) => new Blob(["png"]));
    el._toPng = toPng;
    await el._saveImage(false);
    const [svg, width, height] = toPng.mock.calls[0];
    expect(width).toBe(Number(/ width="(\d+)"/.exec(svg)![1]));
    expect(height).toBe(Number(/ height="(\d+)"/.exec(svg)![1]));
    expect(width).toBeGreaterThan(el.diagramLayout().width);
    vi.restoreAllMocks();
  });

  it("lets the selection count wrap instead of pushing it off the screen", () => {
    expect(rules(".footer .selection")).not.toContain("nowrap");
    expect(rules(".footer .selection")).toContain("flex-wrap: wrap");
    expect(rules(".footer .selection")).toContain("min-width: 0");
  });

  it("keeps the toast above the footer and lets taps through", async () => {
    expect(rules(".toast")).toContain("pointer-events: none");
    expect(rules(".toast.over-footer")).toContain("bottom: calc(var(--efm-footer-height, 0px) + 12px)");
    const el = await mount(mockHass(), true);
    el._change({ type: "rename", stat: "sensor.tv", name: "Telly" });
    await settle(el);
    const footer = root(el).querySelector<HTMLElement>(".footer")!;
    Object.defineProperty(footer, "offsetHeight", { configurable: true, value: 108 });
    el._measureFooter();
    expect(el.style.getPropertyValue("--efm-footer-height")).toBe("108px");
    el._undoChange();
    await settle(el);
    expect(root(el).querySelector(".toast")!.classList.contains("over-footer")).toBe(false);
    expect(el.style.getPropertyValue("--efm-footer-height")).toBe("0px");
  });

  it("fits dialogs into a phone screen", () => {
    expect(rules("dialog")).toContain("box-sizing: border-box");
    expect(rules("dialog")).toContain("width: min(480px, calc(100vw - 32px))");
  });

  it("wraps long names without spaces in dialogs and headers", () => {
    for (const selector of ["dialog h2", ".targets button", ".card-header h2", "dialog .node-name"]) {
      expect(rules(selector), selector).toContain("overflow-wrap: anywhere");
    }
  });

  it("shows a message inside an open dialog, where the backdrop does not hide it", async () => {
    const el = await mount(mockHass());
    await el._openBackups(false);
    await settle(el);
    await el._readImport(new File(["not json"], "notes.txt"));
    await settle(el);
    expect(root(el).querySelector("dialog .toast")!.textContent).toContain("could not be read");
    expect(root(el).querySelectorAll(".toast")).toHaveLength(1);
    el._dialog = null;
    await settle(el);
    expect(root(el).querySelector("dialog .toast")).toBeNull();
    expect(root(el).querySelector(".toast")!.textContent).toContain("could not be read");
  });

  it("can cancel the check before saving; a late result is ignored", async () => {
    const mock = mockHass();
    const el = await mount(mock);
    el._change({ type: "rename", stat: "sensor.tv", name: "Telly" });
    await settle(el);
    const pending = deferred<ValidateResult>();
    mock.responses["energy_flow_mapper/validate"] = () => pending.promise;
    const opening = el._openConfirm();
    await settle(el);
    expect(root(el).querySelector("dialog")!.textContent).toContain("Checking");
    root(el).querySelector<HTMLButtonElement>("dialog button.cancel")!.click();
    await settle(el);
    expect(el._dialog).toBeNull();
    pending.resolve({ valid: true, issues: [], diff: [] });
    await opening;
    await settle(el);
    expect(el._dialog).toBeNull();
  });

  it("can cancel the check of an import file; a late result is ignored", async () => {
    const mock = mockHass();
    const el = await mount(mock);
    const pending = deferred<unknown>();
    mock.responses["energy_flow_mapper/import_check"] = pending.promise;
    const reading = el._readImport(new File([JSON.stringify({ format: "energy_flow_mapper" })], "a.json"));
    await settle(el);
    expect(root(el).querySelector("dialog")!.textContent).toContain("Checking");
    root(el).querySelector<HTMLButtonElement>("dialog button.cancel")!.click();
    await settle(el);
    expect(el._dialog).toBeNull();
    // Another dialog opened meanwhile is not replaced by the late result.
    el._dialog = { kind: "menu" };
    pending.resolve({ valid: true, changed: true, issues: [], diff: [] });
    await reading;
    await settle(el);
    expect(el._dialog).toEqual({ kind: "menu" });
  });

  it("says visibly why the selection cannot be grouped", async () => {
    const el = await mount(mockHass(), true);
    el._multi = new Set(["sensor.sonos", "sensor.tv"]);
    await settle(el);
    expect(root(el).querySelector<HTMLButtonElement>(".group-selection")!.disabled).toBe(true);
    expect(root(el).querySelector(".selection .group-hint")!.textContent).toContain(
      "Only devices with the same parent",
    );
    el._multi = new Set(["sensor.server", "sensor.tv"]);
    await settle(el);
    expect(root(el).querySelector(".selection .group-hint")).toBeNull();
  });

  it("asks before discarding a draft of several changes", async () => {
    const el = await mount(mockHass());
    el._change({ type: "rename", stat: "sensor.tv", name: "Telly" });
    el._change({ type: "rename", stat: "sensor.sonos", name: "Amp" });
    await settle(el);
    root(el).querySelector<HTMLButtonElement>(".footer button.discard")!.click();
    await settle(el);
    expect(el._changes).toHaveLength(2);
    expect(root(el).querySelector("dialog")!.textContent).toContain("All 2 changes of the draft will be lost");
    root(el).querySelector<HTMLButtonElement>("dialog button.cancel")!.click();
    await settle(el);
    expect(el._changes).toHaveLength(2);
    root(el).querySelector<HTMLButtonElement>(".footer button.discard")!.click();
    await settle(el);
    root(el).querySelector<HTMLButtonElement>("dialog button.danger")!.click();
    await settle(el);
    expect(el._changes).toEqual([]);
    expect(el._dialog).toBeNull();
  });

  it("discards a single change right away", async () => {
    const el = await mount(mockHass());
    el._change({ type: "rename", stat: "sensor.tv", name: "Telly" });
    await settle(el);
    root(el).querySelector<HTMLButtonElement>(".footer button.discard")!.click();
    await settle(el);
    expect(el._changes).toEqual([]);
    expect(el._dialog).toBeNull();
  });

  it("counts like the footer when deciding to ask before discarding", async () => {
    const mock = mockHass();
    // Two renames of one device are one change in the footer ("1 change").
    mock.responses["energy_flow_mapper/validate"] = {
      valid: true,
      issues: [],
      diff: [{ type: "renamed", stat: "sensor.tv", name: "Telly 2" }],
    };
    const el = await mount(mock);
    el._change({ type: "rename", stat: "sensor.tv", name: "Telly" });
    el._change({ type: "rename", stat: "sensor.tv", name: "Telly 2" });
    await settle(el);
    root(el).querySelector<HTMLButtonElement>(".footer button.discard")!.click();
    await settle(el);
    expect(el._dialog).toBeNull();
    expect(el._changes).toEqual([]);
  });

  it("warns when the sum meter's name is already an entity's name", async () => {
    const mock = mockHass();
    mock.hass.states["sensor.tv_energy_2"] = {
      entity_id: "sensor.tv_energy_2",
      state: "1",
      attributes: { friendly_name: "tv energy" },
    };
    const el = await mount(mock);
    el._openSum({ origin: "sensor.tv" });
    await settle(el);
    expect(el._renameValue).toBe("TV Energy");
    expect(root(el).querySelector("dialog .sum-name-exists")!.textContent).toContain("TV Energy");
    el._renameValue = "Telly Energy";
    await settle(el);
    expect(root(el).querySelector("dialog .sum-name-exists")).toBeNull();
  });

  it("uses Strg in German shortcut texts", async () => {
    const { de } = await import("../src/translations/de");
    expect(de.select_mode_hint).toContain("Strg+Klick");
    expect(Object.values(de).join(" ")).not.toContain("Ctrl");
  });

  describe("phone layout", () => {
    it("sizes the diagram to the room the screen has left", () => {
      expect(rules(":host([narrow])")).toContain("height: calc(100dvh -");
      expect(rules(".narrow .viewport")).toContain("flex: 1 1 0");
      expect(rules(".narrow .viewport")).not.toContain("100vh");
      // Desktop keeps its size.
      expect(rules(".viewport")).toContain("height: calc(100vh - 365px)");
    });

    it("wraps long entity IDs in the solar setup, so it never scrolls sideways", () => {
      // A disabled sensor has no name and is shown by its entity ID.
      for (const selector of [".solar-input-name", ".solar-helpers label", ".solar-picker", ".solar-why"]) {
        expect(rules(selector), selector).toContain("overflow-wrap: anywhere");
        expect(rules(selector), selector).toContain("min-width: 0");
      }
      for (const selector of [".solar-picker select", ".solar-helpers input"]) {
        expect(rules(selector), selector).toContain("max-width: 100%");
      }
      expect(rules(".dialog-actions")).toContain("flex-wrap: wrap");
    });

    it("reflects narrow as an attribute", async () => {
      const el = await mount(mockHass(), true);
      expect(el.hasAttribute("narrow")).toBe(true);
    });

    it("folds the tools and the help text away on a phone", async () => {
      const el = await mount(mockHass(), true);
      expect(root(el).querySelector(".toolbar")).toBeNull();
      expect(text(el)).not.toContain("Drag a device onto another one");
      root(el).querySelector<HTMLButtonElement>("button.tools-toggle")!.click();
      await settle(el);
      expect(root(el).querySelector(".toolbar")!.textContent).toContain("Save as image");
      expect(root(el).querySelector("button.tools-toggle")!.getAttribute("aria-expanded")).toBe("true");
      root(el).querySelector<HTMLButtonElement>("button.help-toggle")!.click();
      await settle(el);
      expect(text(el)).toContain("Drag a device onto another one");
    });

    it("shows select mode in the footer, so it can be left with the tools folded", async () => {
      const el = await mount(mockHass(), true);
      root(el).querySelector<HTMLButtonElement>("button.tools-toggle")!.click();
      await settle(el);
      root(el).querySelector<HTMLButtonElement>("button.select-mode")!.click();
      await settle(el);
      root(el).querySelector<HTMLButtonElement>("button.tools-toggle")!.click();
      await settle(el);
      expect(root(el).querySelector(".toolbar")).toBeNull();
      // Nothing selected yet: the footer still says select mode is on.
      const footer = root(el).querySelector(".footer")!;
      expect(footer.textContent).toContain("0 selected");
      footer.querySelector<HTMLButtonElement>("button.select-done")!.click();
      await settle(el);
      expect(el._selectMode).toBe(false);
      expect(root(el).querySelector(".footer")).toBeNull();
    });

    it("measures the footer only when it changes, not on every update", async () => {
      const observed: Element[] = [];
      const original = globalThis.ResizeObserver;
      globalThis.ResizeObserver = class {
        observe(target: Element) {
          observed.push(target);
        }
        disconnect() {}
        unobserve() {}
      } as unknown as typeof ResizeObserver;
      try {
        const mock = mockHass();
        const el = await mount(mock, true);
        el._change({ type: "rename", stat: "sensor.tv", name: "Telly" });
        await settle(el);
        const measure = vi.spyOn(el, "_measureFooter");
        // State pushes from Home Assistant re-render the panel many times a minute.
        for (let i = 0; i < 3; i++) {
          el.hass = { ...mock.hass };
          await settle(el);
        }
        expect(measure).not.toHaveBeenCalled();
        // The footer going away is measured (its height is 0 then).
        root(el).querySelector<HTMLButtonElement>(".footer button.discard")!.click();
        await settle(el);
        expect(measure).toHaveBeenCalled();
      } finally {
        globalThis.ResizeObserver = original;
      }
    });

    it("keeps tools and help open on a wide screen", async () => {
      const el = await mount(mockHass());
      expect(root(el).querySelector(".toolbar")!.textContent).toContain("Save as image");
      expect(text(el)).toContain("Drag a device onto another one");
      expect(root(el).querySelector("button.tools-toggle")).toBeNull();
    });
  });
});

describe("power sensors", () => {
  function sensor(entity_id: string, name: string, device_class = "power", unit = "W"): HassEntity {
    return { entity_id, state: "1", attributes: { friendly_name: name, device_class, unit_of_measurement: unit } };
  }

  function powerMock(): Mock {
    const mock = mockHass();
    for (const [id, name] of [
      ["sensor.a_power", "A power"],
      ["sensor.grid_in", "Grid in"],
      ["sensor.grid_out", "Grid out"],
      ["sensor.grid_power", "Grid power"],
      ["sensor.pv_power", "PV power"],
      ["sensor.tv_power", "TV power"],
    ]) {
      mock.hass.states[id] = sensor(id, name);
    }
    mock.hass.states["sensor.tv_temperature"] = sensor("sensor.tv_temperature", "TV temperature", "temperature", "°C");
    mock.hass.states["sensor.tap_flow"] = sensor("sensor.tap_flow", "Tap flow", "volume_flow_rate", "L/min");
    return mock;
  }

  /** The picker with `index` in the open dialog. */
  function picker(el: EnergyFlowMapperPanel, index = 0): HTMLSelectElement {
    return root(el).querySelectorAll<HTMLSelectElement>("dialog select")[index];
  }

  function pick(select: HTMLSelectElement, value: string): void {
    select.value = value;
    select.dispatchEvent(new Event("change"));
  }

  async function openDevice(el: EnergyFlowMapperPanel, stat: string, label = "Power sensor"): Promise<void> {
    node(el, stat).querySelector<HTMLButtonElement>('button[aria-label^="Actions"]')!.click();
    await settle(el);
    buttonWith(el, label).click();
    await settle(el);
  }

  async function openSource(el: EnergyFlowMapperPanel, role: string, label = "Power sensor"): Promise<void> {
    root(el).querySelector<HTMLButtonElement>(`.block.source:not(.placeholder)[data-role="${role}"]`)!.click();
    await settle(el);
    buttonWith(el, label).click();
    await settle(el);
  }

  it("power dialog writes set_rate", async () => {
    const el = await mount(powerMock());
    await openDevice(el, "sensor.tv");
    // Nothing is set yet: None is preselected; only power sensors are offered.
    expect(picker(el).value).toBe("");
    const offered = [...picker(el).options].map((o) => o.value);
    expect(offered).toContain("sensor.a_power");
    expect(offered).not.toContain("sensor.tv_temperature");
    expect(offered).not.toContain("sensor.tap_flow");
    pick(picker(el), "sensor.a_power");
    await settle(el);
    buttonWith(el, "OK").click();
    await settle(el);
    expect(el._changes).toEqual([{ type: "set_rate", stat: "sensor.tv", stat_rate: "sensor.a_power" }]);

    // The current sensor is preselected (also when HA does not list it as power); None clears it.
    await openDevice(el, "sensor.server");
    expect(picker(el).value).toBe("sensor.server_power");
    pick(picker(el), "");
    await settle(el);
    buttonWith(el, "OK").click();
    await settle(el);
    expect(el._changes.at(-1)).toEqual({ type: "set_rate", stat: "sensor.server", stat_rate: null });

    // OK without a change adds nothing.
    await openDevice(el, "sensor.sonos");
    buttonWith(el, "OK").click();
    await settle(el);
    expect(el._changes).toHaveLength(2);
  });

  it("water devices pick a flow sensor", async () => {
    const mock = powerMock();
    const snap = snapshot();
    snap.prefs.device_consumption_water = [{ stat_consumption: "sensor.house_water" }];
    snap.stats["sensor.house_water"] = info("sensor.house_water", "House water", { unit: "m³", device_class: "water" });
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    el.setTab("water");
    await settle(el);
    await openDevice(el, "sensor.house_water", "Flow sensor");
    const offered = [...picker(el).options].map((o) => o.value);
    expect(offered).toEqual(["", "sensor.tap_flow"]);
    pick(picker(el), "sensor.tap_flow");
    await settle(el);
    buttonWith(el, "OK").click();
    await settle(el);
    expect(el._changes).toEqual([
      { type: "set_rate", stat: "sensor.house_water", stat_rate: "sensor.tap_flow", kind: "water" },
    ]);
  });

  it("grid power dialog writes two-sensor power_config", async () => {
    const el = await mount(powerMock());
    await openSource(el, "import");
    const variants = root(el).querySelectorAll<HTMLInputElement>('dialog input[type="radio"]');
    expect([...variants].map((v) => v.closest("label")!.textContent!.trim())).toEqual([
      "Standard",
      "Inverted",
      "Two sensors",
    ]);
    expect(variants[0].checked).toBe(true);
    variants[2].click();
    await settle(el);
    const dialog = root(el).querySelector("dialog")!;
    expect(dialog.textContent).toContain("Grid import");
    expect(dialog.textContent).toContain("Grid export");
    pick(picker(el, 0), "sensor.grid_in");
    await settle(el);
    // One of the two sensors is not enough.
    expect(buttonWith(el, "OK").disabled).toBe(true);
    pick(picker(el, 1), "sensor.grid_out");
    await settle(el);
    buttonWith(el, "OK").click();
    await settle(el);
    expect(el._changes).toEqual([
      {
        type: "set_source_rate",
        stat: "sensor.import",
        role: "import",
        power_config: { stat_rate_from: "sensor.grid_in", stat_rate_to: "sensor.grid_out" },
      },
    ]);
    expect(el.draftSources[0].power_config).toEqual({
      stat_rate_from: "sensor.grid_in",
      stat_rate_to: "sensor.grid_out",
    });
  });

  it("power dialog preselects the inverted variant from power_config", async () => {
    const mock = powerMock();
    const snap = snapshot();
    snap.prefs.energy_sources = [
      {
        type: "grid",
        stat_energy_from: "sensor.import",
        stat_energy_to: "sensor.export",
        stat_rate: "sensor.derived_grid_power",
        power_config: { stat_rate_inverted: "sensor.grid_power" },
      },
      {
        type: "battery",
        stat_energy_from: "sensor.discharge",
        stat_energy_to: "sensor.charge",
        power_config: { stat_rate_from: "sensor.grid_in", stat_rate_to: "sensor.grid_out" },
      },
    ];
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    await openSource(el, "export");
    const variants = root(el).querySelectorAll<HTMLInputElement>('dialog input[type="radio"]');
    expect([...variants].map((v) => v.checked)).toEqual([false, true, false]);
    expect(picker(el).value).toBe("sensor.grid_power");
    // Switching to Standard keeps the sensor and writes a plain power_config.
    variants[0].click();
    await settle(el);
    buttonWith(el, "OK").click();
    await settle(el);
    expect(el._changes).toEqual([
      { type: "set_source_rate", stat: "sensor.export", role: "export", power_config: { stat_rate: "sensor.grid_power" } },
    ]);

    // A battery with two sensors: discharge and charge, both preselected; None clears.
    await openSource(el, "charge");
    expect([...root(el).querySelectorAll<HTMLInputElement>('dialog input[type="radio"]')].map((v) => v.checked)).toEqual([
      false,
      false,
      true,
    ]);
    const dialog = root(el).querySelector("dialog")!;
    expect(dialog.textContent).toContain("Battery discharge");
    expect(dialog.textContent).toContain("Battery charge");
    expect([picker(el, 0).value, picker(el, 1).value]).toEqual(["sensor.grid_in", "sensor.grid_out"]);
    pick(picker(el, 0), "");
    pick(picker(el, 1), "");
    await settle(el);
    buttonWith(el, "OK").click();
    await settle(el);
    expect(el._changes.at(-1)).toEqual({
      type: "set_source_rate",
      stat: "sensor.charge",
      role: "charge",
      power_config: null,
    });
  });

  it("solar and water sources take one sensor as stat_rate", async () => {
    const mock = powerMock();
    const snap = snapshot();
    snap.prefs.energy_sources.push({ type: "solar", stat_energy_from: "sensor.pv" });
    snap.prefs.energy_sources.push({ type: "water", stat_energy_from: "sensor.water_main" });
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    await openSource(el, "production");
    expect(root(el).querySelector('dialog input[type="radio"]')).toBeNull();
    pick(picker(el), "sensor.pv_power");
    await settle(el);
    buttonWith(el, "OK").click();
    await settle(el);
    expect(el._changes).toEqual([
      { type: "set_source_rate", stat: "sensor.pv", role: "production", stat_rate: "sensor.pv_power" },
    ]);

    el.setTab("water");
    await settle(el);
    await openSource(el, "water", "Flow sensor");
    pick(picker(el), "sensor.tap_flow");
    await settle(el);
    buttonWith(el, "OK").click();
    await settle(el);
    expect(el._changes.at(-1)).toEqual({
      type: "set_source_rate",
      stat: "sensor.water_main",
      role: "water",
      stat_rate: "sensor.tap_flow",
    });
  });

  it("power options list same-device sensors first", async () => {
    const mock = powerMock();
    const snap = snapshot();
    snap.stats["sensor.tv"] = info("sensor.tv", "TV backlight", { device_id: "dev-tv" });
    mock.responses["energy_flow_mapper/get"] = snap;
    mock.hass.entities = {
      "sensor.tv_power": { entity_id: "sensor.tv_power", device_id: "dev-tv" },
      "sensor.a_power": { entity_id: "sensor.a_power", device_id: "dev-other" },
    };
    const el = await mount(mock);
    const options = el._powerOptions("sensor.tv");
    expect(options[0]).toEqual({ entity_id: "sensor.tv_power", sameDevice: true });
    expect(options.slice(1).every((o) => !o.sameDevice)).toBe(true);
    // The rest by name; power_candidates of the backend are offered as well.
    expect(options.map((o) => o.entity_id)).toEqual([
      "sensor.tv_power",
      "sensor.a_power",
      "sensor.grid_in",
      "sensor.grid_out",
      "sensor.grid_power",
      "sensor.pv_power",
      "sensor.ups_power",
    ]);
    // Without a device of the meter, nothing counts as the same device.
    expect(el._powerOptions("sensor.server").some((o) => o.sameDevice)).toBe(false);

    await openDevice(el, "sensor.tv");
    expect(picker(el).options[1].textContent).toContain("TV power · Same device");
  });

  it("power options mark the own device of a meter added in the draft", async () => {
    const mock = powerMock();
    const snap = snapshot();
    snap.candidates[0] = { ...snap.candidates[0], device_id: "dev-plug" };
    mock.responses["energy_flow_mapper/get"] = snap;
    mock.hass.states["sensor.printer_power"] = sensor("sensor.printer_power", "Printer power");
    mock.hass.entities = {
      "sensor.printer_power": { entity_id: "sensor.printer_power", device_id: "dev-plug" },
    };
    const el = await mount(mock);
    el._change({ type: "add", stat: "sensor.printer", parent: null });
    await settle(el);
    expect(el._powerOptions("sensor.printer")[0]).toEqual({ entity_id: "sensor.printer_power", sameDevice: true });
  });

  it("a power sensor given to a source in the draft leaves the free list", async () => {
    const mock = powerMock();
    const snap = snapshot();
    snap.prefs.energy_sources.push({ type: "solar", stat_energy_from: "sensor.solar" });
    snap.stats["sensor.solar"] = info("sensor.solar", "Roof solar");
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    expect(el._freePowerSensors().map((c) => c.stat)).toEqual(["sensor.ups_power"]);
    el._change({ type: "set_source_rate", stat: "sensor.solar", role: "production", stat_rate: "sensor.ups_power" });
    await settle(el);
    expect(el._freePowerSensors()).toEqual([]);
    // A grid's power_config counts too.
    el._change({ type: "set_source_rate", stat: "sensor.solar", role: "production" });
    el._change({
      type: "set_source_rate",
      stat: "sensor.import",
      role: "import",
      power_config: { stat_rate_from: "sensor.grid_in", stat_rate_to: "sensor.ups_power" },
    });
    await settle(el);
    expect(el._freePowerSensors()).toEqual([]);
  });

  it("explains each power variant for grid and battery", async () => {
    const mock = powerMock();
    const snap = snapshot();
    snap.prefs.energy_sources.push({ type: "battery", stat_energy_from: "sensor.discharge", stat_energy_to: "sensor.charge" });
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    root(el).querySelector<HTMLButtonElement>('.block.source:not(.placeholder)[data-role="import"]')!.click();
    await settle(el);
    // The ellipsis of the menu entry comes from the translation.
    expect(buttonWith(el, "Power sensor").textContent!.trim()).toBe("Power sensor …");
    buttonWith(el, "Power sensor").click();
    await settle(el);
    const hints = () => [...root(el).querySelectorAll("dialog .power-variant-hint")].map((h) => h.textContent!.trim());
    expect(hints()).toEqual([
      "One sensor: positive while drawing from the grid, negative while returning to it.",
      "One sensor with the opposite sign: positive while returning to the grid, negative while drawing from it.",
      "One sensor for import power and one for export power, each positive.",
    ]);
    buttonWith(el, "Cancel").click();
    await settle(el);

    await openSource(el, "discharge");
    expect(hints()).toEqual([
      "One sensor: positive while discharging, negative while charging.",
      "One sensor with the opposite sign: positive while charging, negative while discharging.",
      "One sensor for discharge power and one for charge power, each positive.",
    ]);
    buttonWith(el, "Cancel").click();
    await settle(el);

    // Devices: the menu entry with its ellipsis; one picker, no variants.
    node(el, "sensor.tv").querySelector<HTMLButtonElement>('button[aria-label^="Actions"]')!.click();
    await settle(el);
    expect(buttonWith(el, "Power sensor").textContent!.trim()).toBe("Power sensor …");
  });

  it("power options read states by their key and skip broken ones", async () => {
    const mock = powerMock();
    const states = mock.hass.states as Record<string, unknown>;
    states["sensor.bare_power"] = { state: "3", attributes: { device_class: "power" } };
    states["sensor.broken"] = null;
    states["switch.power"] = { state: "on", attributes: { device_class: "power" } };
    const el = await mount(mock);
    const ids = el._powerOptions("sensor.tv").map((o) => o.entity_id);
    expect(ids).toContain("sensor.bare_power");
    expect(ids).not.toContain("sensor.broken");
    expect(ids).not.toContain("switch.power");
  });
});

describe("hints and solar setup", () => {
  function dialogEl(el: EnergyFlowMapperPanel): HTMLDialogElement {
    return root(el).querySelector("dialog")!;
  }

  function dialogButton(el: EnergyFlowMapperPanel, label: string): HTMLButtonElement | undefined {
    return [...dialogEl(el).querySelectorAll("button")].find((b) => b.textContent!.includes(label));
  }

  function details(el: EnergyFlowMapperPanel): HTMLElement {
    return root(el).querySelector<HTMLElement>(".details")!;
  }

  function detailButton(el: EnergyFlowMapperPanel, label: string): HTMLButtonElement | undefined {
    return [...details(el).querySelectorAll("button")].find((b) => b.textContent!.includes(label));
  }

  function sensor(entity_id: string, name: string, device_class = "power", unit = "W"): HassEntity {
    return { entity_id, state: "1", attributes: { friendly_name: name, device_class, unit_of_measurement: unit } };
  }

  /** The default setup plus a solar source with a power sensor. */
  function solarSnapshot(): Snapshot {
    const snap = snapshot();
    snap.prefs.energy_sources.push({ type: "solar", stat_energy_from: "sensor.solar", stat_rate: "sensor.solar_power" });
    snap.stats["sensor.solar"] = info("sensor.solar", "Roof solar");
    return snap;
  }

  function hintMock(snap: Snapshot = solarSnapshot()): Mock {
    const mock = mockHass();
    mock.responses["energy_flow_mapper/get"] = snap;
    mock.hass.states["sensor.tv_power"] = sensor("sensor.tv_power", "TV power");
    mock.hass.states["sensor.grid_power"] = sensor("sensor.grid_power", "Grid power");
    mock.hass.states["sensor.solar_power"] = sensor("sensor.solar_power", "Solar power");
    mock.hass.states["sensor.server_returned"] = sensor("sensor.server_returned", "Server returned", "energy", "kWh");
    mock.responses["energy_flow_mapper/dismiss_hint"] = (msg: Record<string, unknown>) => ({
      dismissed: [Object.fromEntries(Object.entries(msg).filter(([key]) => key !== "type"))],
    });
    mock.responses["energy_flow_mapper/clear_suggestions"] = { ignored: [] };
    return mock;
  }

  function preview(extra: Record<string, unknown> = {}): Record<string, unknown> {
    const lifetime = { periodic: false, certain: false, reason: null, drops: [], went_negative: false, series: [] };
    return {
      method: "em",
      suggested: "em",
      rule: "rule_shelly_em",
      methods: [
        { method: "em", offered: true, verified: true, reason: "rule_shelly_em" },
        { method: "plug", offered: true, verified: false, reason: "unverified_against_rule" },
        { method: "net", offered: true, verified: false, reason: "unverified_net" },
        { method: "power", offered: true, verified: false, reason: "unverified_power_unsigned" },
      ],
      drawn: "sensor.server",
      returned: "sensor.server_returned",
      invert: false,
      drawn_candidates: [{ entity: "sensor.server", disabled: false }],
      returned_candidates: [{ entity: "sensor.server_returned", disabled: false }],
      power: {
        circuit: "sensor.server_power",
        solar: "sensor.solar_power",
        signed: false,
        circuit_from: "saved",
        solar_from: "saved",
      },
      live: { circuit_w: 50, solar_w: 1, gross_w: 51 },
      evidence: { "sensor.server": lifetime, "sensor.server_returned": lifetime },
      solar_term: { kind: "integral", reuse: "sensor.solar_energy" },
      helpers: [
        { role: "power", name_default: "x" },
        { role: "energy", name_default: "x" },
      ],
      offset: 0,
      blocked: null,
      blocked_entity: null,
      ...extra,
    };
  }

  async function openSetup(el: EnergyFlowMapperPanel, stat = "sensor.server"): Promise<void> {
    node(el, stat).querySelector<HTMLButtonElement>('button[aria-label^="Actions"]')!.click();
    await settle(el);
    dialogButton(el, "Solar feeds in here…")!.click();
    await settle(el);
  }

  function methodRadio(el: EnergyFlowMapperPanel, method: string): HTMLInputElement {
    return dialogEl(el).querySelector<HTMLInputElement>(`input[type="radio"][name="solar-method"][value="${method}"]`)!;
  }

  function textInputs(el: EnergyFlowMapperPanel): HTMLInputElement[] {
    return [...dialogEl(el).querySelectorAll<HTMLInputElement>('input[type="text"]')];
  }

  function powerHints(): Snapshot["hints"] {
    return [
      { code: "power_available", stat: "sensor.tv", kind: "electricity", data: { entity_id: "sensor.tv_power" } },
      {
        code: "power_available",
        stat: "sensor.import",
        kind: "electricity",
        data: { entity_id: "sensor.grid_power", role: "import" },
      },
    ];
  }

  it("hint shows info mark and dismiss calls dismiss_hint", async () => {
    const snap = solarSnapshot();
    snap.hints = powerHints();
    snap.dismissed_hints = [];
    const mock = hintMock(snap);
    const el = await mount(mock);
    // An outline "i", not the "!" of a warning.
    const mark = node(el, "sensor.tv").querySelector(".hint-mark")!;
    expect(mark.textContent!.trim()).toBe("i");
    expect(node(el, "sensor.tv").querySelector(".badge")).toBeNull();
    expect(node(el, "sensor.server").querySelector(".hint-mark")).toBeNull();
    expect(root(el).querySelector('.block.source[data-role="import"] .hint-mark')).not.toBeNull();
    expect(root(el).querySelector('.block.source[data-role="export"] .hint-mark')).toBeNull();

    node(el, "sensor.tv").click();
    await settle(el);
    expect(details(el).textContent).toContain("Its device has a power sensor that is not set: TV power.");
    // The button opens the power dialog with that sensor preselected.
    detailButton(el, "Set power sensor")!.click();
    await settle(el);
    expect(dialogEl(el).querySelector<HTMLSelectElement>("select")!.value).toBe("sensor.tv_power");
    dialogButton(el, "OK")!.click();
    await settle(el);
    expect(el._changes).toEqual([{ type: "set_rate", stat: "sensor.tv", stat_rate: "sensor.tv_power" }]);
    // With the power sensor set in the draft, the hint is gone.
    expect(node(el, "sensor.tv").querySelector(".hint-mark")).toBeNull();
    el._undoChange();
    await settle(el);

    detailButton(el, "Dismiss")!.click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/dismiss_hint")).toEqual({
      type: "energy_flow_mapper/dismiss_hint",
      code: "power_available",
      kind: "electricity",
      stat: "sensor.tv",
    });
    expect(node(el, "sensor.tv").querySelector(".hint-mark")).toBeNull();
    expect(details(el).textContent).not.toContain("Its device has a power sensor");

    // A source's hint is in its dialog; dismissing it names its role.
    root(el).querySelector<HTMLButtonElement>('.block.source[data-role="import"]')!.click();
    await settle(el);
    expect(dialogEl(el).textContent).toContain("Its device has a power sensor that is not set: Grid power.");
    dialogButton(el, "Dismiss")!.click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/dismiss_hint")).toEqual({
      type: "energy_flow_mapper/dismiss_hint",
      code: "power_available",
      kind: "electricity",
      stat: "sensor.import",
      role: "import",
    });
  });

  it("grid and battery hints open the power dialog without a preselected sensor", async () => {
    // A grid meter's device often has "power consumed", which never goes negative,
    // so the variant and sensor are left to the admin; other hints preselect.
    const snap = solarSnapshot();
    snap.hints = powerHints();
    const el = await mount(hintMock(snap));
    root(el).querySelector<HTMLButtonElement>('.block.source[data-role="import"]')!.click();
    await settle(el);
    dialogButton(el, "Set power sensor")!.click();
    await settle(el);
    expect(el._dialog).toMatchObject({ kind: "power", target: { kind: "source", role: "import" }, first: "" });
    expect(dialogEl(el).querySelector<HTMLSelectElement>("select")!.value).toBe("");
    expect(el._hintPreselect({ code: "power_available", stat: "sensor.b", kind: "electricity", data: { entity_id: "sensor.b_power", role: "charge" } })).toBeUndefined();
    expect(el._hintPreselect({ code: "power_available", stat: "sensor.pv", kind: "electricity", data: { entity_id: "sensor.pv_power", role: "production" } })).toBe("sensor.pv_power");
    expect(el._hintPreselect({ code: "power_available", stat: "sensor.tv", kind: "electricity", data: {} })).toBeUndefined();
  });

  it("dismissed hint is hidden", async () => {
    const snap = solarSnapshot();
    snap.hints = powerHints();
    // A dismissal names the role of its hint: the home meter's does not hide the grid's.
    snap.dismissed_hints = [
      { code: "power_available", kind: "electricity", stat: "sensor.tv" },
      { code: "power_available", kind: "electricity", stat: "sensor.import", role: "home" },
    ];
    const mock = hintMock(snap);
    const el = await mount(mock);
    expect(node(el, "sensor.tv").querySelector(".hint-mark")).toBeNull();
    expect(root(el).querySelector('.block.source[data-role="import"] .hint-mark')).not.toBeNull();
    // Without a role, a dismissal does not hide a hint that has one.
    el._dismissed = [{ code: "power_available", kind: "electricity", stat: "sensor.import" }];
    await settle(el);
    expect(root(el).querySelector('.block.source[data-role="import"] .hint-mark')).not.toBeNull();
    expect(node(el, "sensor.tv").querySelector(".hint-mark")).not.toBeNull();
    el._dismissed = [{ code: "power_available", kind: "electricity", stat: "sensor.tv" }];
    await settle(el);

    // "Show ignored suggestions again" brings the dismissed hints of the tab back.
    buttonWith(el, "Show ignored suggestions again").click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/clear_suggestions")).toEqual({
      type: "energy_flow_mapper/clear_suggestions",
      kind: "electricity",
    });
    expect(node(el, "sensor.tv").querySelector(".hint-mark")).not.toBeNull();
  });

  describe("solar block", () => {
    function freeSolar(el: EnergyFlowMapperPanel): HTMLElement | null {
      return root(el).querySelector<HTMLElement>('.solar-free [data-solar="sensor.solar"]');
    }

    function placed(el: EnergyFlowMapperPanel): HTMLElement | null {
      return root(el).querySelector<HTMLElement>('.block.solar[data-solar="sensor.solar"]');
    }

    function placeMock(snap: Snapshot = solarSnapshot()): Mock {
      const mock = hintMock(snap);
      mock.responses["energy_flow_mapper/place_solar"] = (msg: { solar: string; stat: string | null }) => ({
        places: msg.stat === null ? {} : { [msg.solar]: msg.stat },
      });
      mock.responses["energy_flow_mapper/solar_setup_preview"] = preview();
      return mock;
    }

    it("shows a free block until the solar is placed, then a block below its device", async () => {
      const el = await mount(placeMock());
      expect(freeSolar(el)?.textContent).toContain("Roof solar: where does it feed in?");
      expect(placed(el)).toBeNull();

      const snap = solarSnapshot();
      snap.solar_places = { "sensor.solar": "sensor.tv" };
      const at = await mount(placeMock(snap));
      expect(freeSolar(at)).toBeNull();
      const block = placed(at)!;
      expect(block.dataset.at).toBe("sensor.tv");
      expect(block.textContent).toContain("Roof solar");
      expect(root(at).querySelector('.edge-solar[data-to="sensor.tv"]')).not.toBeNull();
    });

    it("a place at a device the draft removed frees the block again", async () => {
      const snap = solarSnapshot();
      snap.solar_places = { "sensor.solar": "sensor.gone" };
      const el = await mount(placeMock(snap));
      expect(freeSolar(el)).not.toBeNull();
      expect(placed(el)).toBeNull();
    });

    it("dropped on a meter that counts the solar, it is only placed", async () => {
      const snap = solarSnapshot();
      snap.solar_counted = { "sensor.tv": ["sensor.solar"] };
      const mock = placeMock(snap);
      const el = await mount(mock);
      drag(freeSolar(el)!, node(el, "sensor.tv"));
      await settle(el);
      expect(lastCall(mock, "energy_flow_mapper/place_solar")).toEqual({
        type: "energy_flow_mapper/place_solar",
        solar: "sensor.solar",
        stat: "sensor.tv",
      });
      expect(placed(el)?.dataset.at).toBe("sensor.tv");
      expect(lastCall(mock, "energy_flow_mapper/solar_setup_preview")).toBeUndefined();
    });

    it("dropped on another circuit, the setup opens with the solar", async () => {
      const mock = placeMock();
      const el = await mount(mock);
      drag(freeSolar(el)!, node(el, "sensor.server"));
      await settle(el);
      expect(lastCall(mock, "energy_flow_mapper/place_solar")).toBeUndefined();
      expect(lastCall(mock, "energy_flow_mapper/solar_setup_preview")).toMatchObject({
        stat: "sensor.server",
        solar: "sensor.solar",
      });
      // "Already counts": only placed, the setup closes.
      dialogButton(el, "My meter already counts the solar")!.click();
      await settle(el);
      expect(lastCall(mock, "energy_flow_mapper/place_solar")).toMatchObject({
        solar: "sensor.solar",
        stat: "sensor.server",
      });
      expect(dialogEl(el)?.open ?? false).toBe(false);
      expect(placed(el)?.dataset.at).toBe("sensor.server");
    });

    it("a circuit can be picked without dragging (phones, keyboard)", async () => {
      const snap = solarSnapshot();
      snap.prefs.device_consumption.push({ stat_consumption: "sensor.solar" });
      snap.solar_counted = { "sensor.tv": ["sensor.solar"] };
      const mock = placeMock(snap);
      const el = await mount(mock);
      const pick = freeSolar(el)!.querySelector<HTMLButtonElement>("button.solar-pick")!;
      expect(pick.textContent).toContain("Choose circuit");
      pick.click();
      await settle(el);
      const choices = [...dialogEl(el).querySelectorAll<HTMLButtonElement>("button.solar-choice")];
      // The house connection first, not the solar's own meter.
      expect(choices.map((b) => b.textContent!.trim())).toEqual([
        "At the house connection (not in a circuit)",
        "Server & co",
        "Sonos amp",
        "TV",
      ]);
      choices[3].click();
      await settle(el);
      expect(lastCall(mock, "energy_flow_mapper/place_solar")).toMatchObject({ solar: "sensor.solar", stat: "sensor.tv" });
      expect(placed(el)?.dataset.at).toBe("sensor.tv");
    });

    it("the setup offers only placing where a drop could place", async () => {
      const snap = solarSnapshot();
      snap.prefs.device_consumption.push({ stat_consumption: "sensor.solar" });
      const mock = placeMock(snap);
      const el = await mount(mock);
      el._openSolarSetup("sensor.solar");
      await settle(el);
      expect(dialogButton(el, "My meter already counts the solar")).toBeUndefined();
      el._openSolarSetup("sensor.tv");
      await settle(el);
      expect(dialogButton(el, "My meter already counts the solar")).toBeDefined();
    });

    it("keeps the returned-energy hint hidden for a solar a meter counts", async () => {
      const snap = solarSnapshot();
      snap.prefs.energy_sources.push({ type: "solar", stat_energy_from: "sensor.garage_pv" });
      snap.solar_counted = { "sensor.tv": ["sensor.garage_pv"] };
      snap.hints = [
        {
          code: "returned_energy",
          stat: "sensor.server",
          kind: "electricity",
          data: { entity_id: "sensor.server_returned", disabled: false },
        },
      ];
      const free = await mount(placeMock(structuredClone(snap)));
      expect(node(free, "sensor.server").querySelector(".hint-mark")).not.toBeNull();
      snap.solar_places = { "sensor.solar": "sensor.server" };
      const el = await mount(placeMock(snap));
      expect(node(el, "sensor.server").querySelector(".hint-mark")).toBeNull();
    });

    it("a solar at the house connection keeps the returned-energy hint", async () => {
      const snap = solarSnapshot();
      snap.solar_places = { "sensor.solar": "home" };
      snap.hints = [
        {
          code: "returned_energy",
          stat: "sensor.server",
          kind: "electricity",
          data: { entity_id: "sensor.server_returned", disabled: false },
        },
      ];
      const el = await mount(placeMock(snap));
      expect(node(el, "sensor.server").querySelector(".hint-mark")).not.toBeNull();
    });

    it("dragging a solar does not make its own meter's device look dragged", async () => {
      const snap = solarSnapshot();
      snap.prefs.device_consumption.push({ stat_consumption: "sensor.solar" });
      const el = await mount(placeMock(snap));
      freeSolar(el)!.dispatchEvent(
        Object.assign(new Event("dragstart", { bubbles: true }), { dataTransfer: { setData: vi.fn(), effectAllowed: "" } }),
      );
      await settle(el);
      expect(el._dragged).toMatchObject({ kind: "solar" });
      expect(node(el, "sensor.solar").classList.contains("dragged")).toBe(false);
    });

    it("the picker says what to do, and why when no circuit fits", async () => {
      const snap = solarSnapshot();
      snap.prefs.device_consumption = [{ stat_consumption: "sensor.solar" }];
      const el = await mount(placeMock(snap));
      freeSolar(el)!.querySelector<HTMLButtonElement>("button.solar-pick")!.click();
      await settle(el);
      expect(dialogEl(el).textContent).toContain("No circuit can take Roof solar");
      expect(dialogEl(el).textContent).not.toContain("Drag it");
      const full = await mount(placeMock());
      freeSolar(full)!.querySelector<HTMLButtonElement>("button.solar-pick")!.click();
      await settle(full);
      expect(dialogEl(full).textContent).toContain("Choose the circuit the solar feeds into.");
    });

    it("a setup opened from the block places the solar there; from the menu it does not ask to", async () => {
      const mock = placeMock();
      mock.responses["energy_flow_mapper/create_solar_setup"] = { entity_id: "sensor.server_gross", stat_rate: null };
      const el = await mount(mock);
      drag(freeSolar(el)!, node(el, "sensor.server"));
      await settle(el);
      dialogButton(el, "Set up")!.click();
      await settle(el);
      expect(lastCall(mock, "energy_flow_mapper/create_solar_setup")).toMatchObject({ solar: "sensor.solar", place: true });
      const menu = placeMock();
      menu.responses["energy_flow_mapper/create_solar_setup"] = { entity_id: "sensor.server_gross", stat_rate: null };
      const other = await mount(menu);
      other._openSolarSetup("sensor.server");
      await settle(other);
      dialogButton(other, "Set up")!.click();
      await settle(other);
      expect(lastCall(menu, "energy_flow_mapper/create_solar_setup")).not.toHaveProperty("place");
    });

    it("without a solar source it says to add the solar as a source first", async () => {
      const el = await mount(placeMock(snapshot()));
      const howto = root(el).querySelector<HTMLElement>(".solar-howto")!;
      expect(howto.textContent).toContain("add it as a source first");
      howto.querySelector<HTMLButtonElement>("button")!.click();
      await settle(el);
      expect(dialogEl(el).open).toBe(true);
      expect(el._dialog).toMatchObject({ kind: "assign", role: "production" });
      // With a solar source, its block takes the place of the hint.
      const withSolar = await mount(placeMock());
      expect(root(withSolar).querySelector(".solar-howto")).toBeNull();
    });

    it("dropped on Home, the solar feeds in at the house connection", async () => {
      const mock = placeMock();
      const el = await mount(mock);
      drag(freeSolar(el)!, root(el).querySelector<HTMLElement>(".block.home")!);
      await settle(el);
      expect(lastCall(mock, "energy_flow_mapper/place_solar")).toMatchObject({ solar: "sensor.solar", stat: "home" });
      expect(freeSolar(el)).toBeNull();
      expect(placed(el)).toBeNull();
    });

    it("the picker offers the house connection first", async () => {
      const mock = placeMock();
      const el = await mount(mock);
      freeSolar(el)!.querySelector<HTMLButtonElement>("button.solar-pick")!.click();
      await settle(el);
      const first = dialogEl(el).querySelector<HTMLButtonElement>("button.solar-choice")!;
      expect(first.textContent).toContain("At the house connection");
      first.click();
      await settle(el);
      expect(lastCall(mock, "energy_flow_mapper/place_solar")).toMatchObject({ stat: "home" });
    });

    it("the solar source says where it feeds in, and the placement can be removed there", async () => {
      const snap = solarSnapshot();
      snap.solar_places = { "sensor.solar": "home" };
      const mock = placeMock(snap);
      const el = await mount(mock);
      root(el).querySelector<HTMLElement>('.block.source[data-role="production"]')!.click();
      await settle(el);
      expect(dialogEl(el).textContent).toContain("Feeds in at the house connection");
      dialogButton(el, "Remove placement")!.click();
      await settle(el);
      expect(lastCall(mock, "energy_flow_mapper/place_solar")).toMatchObject({ solar: "sensor.solar", stat: null });
      expect(freeSolar(el)).not.toBeNull();

      const at = solarSnapshot();
      at.solar_places = { "sensor.solar": "sensor.tv" };
      const other = await mount(placeMock(at));
      root(other).querySelector<HTMLElement>('.block.source[data-role="production"]')!.click();
      await settle(other);
      expect(dialogEl(other).textContent).toContain("Feeds into TV");
    });

    it("is not dropped on the solar's own meter", async () => {
      const snap = solarSnapshot();
      snap.prefs.device_consumption.push({ stat_consumption: "sensor.solar" });
      const mock = placeMock(snap);
      const el = await mount(mock);
      drag(freeSolar(el)!, node(el, "sensor.solar"));
      await settle(el);
      expect(lastCall(mock, "energy_flow_mapper/place_solar")).toBeUndefined();
      expect(lastCall(mock, "energy_flow_mapper/solar_setup_preview")).toBeUndefined();
    });

    it("its actions remove the placement and replace a meter that counts it", async () => {
      const snap = solarSnapshot();
      snap.solar_places = { "sensor.solar": "sensor.tv" };
      snap.solar_counted = { "sensor.tv": ["sensor.solar"] };
      const mock = placeMock(snap);
      const el = await mount(mock);
      placed(el)!.click();
      await settle(el);
      expect(dialogEl(el).textContent).toContain("Roof solar feeds into TV");
      expect(dialogButton(el, "Replace with")).toBeDefined();
      dialogButton(el, "Remove placement")!.click();
      await settle(el);
      expect(lastCall(mock, "energy_flow_mapper/place_solar")).toMatchObject({ solar: "sensor.solar", stat: null });
      expect(placed(el)).toBeNull();
      expect(freeSolar(el)).not.toBeNull();
    });

    /** House > Panel > Server (with Sonos), TV in the panel; the solar at the server. */
    function levels(hint: Record<string, unknown> = {}): Snapshot {
      const snap = solarSnapshot();
      snap.stats["sensor.panel"] = info("sensor.panel", "Main Panel");
      snap.stats["sensor.house"] = info("sensor.house", "House");
      const [server, sonos, tv] = snap.prefs.device_consumption;
      snap.prefs.device_consumption = [
        { stat_consumption: "sensor.house" },
        { stat_consumption: "sensor.panel", included_in_stat: "sensor.house", name: "Panel" },
        { ...server, included_in_stat: "sensor.panel" },
        sonos,
        { ...tv, included_in_stat: "sensor.panel" },
      ];
      snap.solar_places = { "sensor.solar": "sensor.server" };
      snap.hints = ["sensor.panel", "sensor.house"].map((stat) => ({
        code: "solar_above",
        stat,
        kind: "electricity",
        data: { solar: "sensor.solar", also: [], placed_at: "sensor.server", verdict: "needs", why: "fed_in", ...hint },
      }));
      return snap;
    }

    it("hints at the meters above a placed solar and opens the setup there", async () => {
      const mock = placeMock(levels());
      const el = await mount(mock);
      expect(node(el, "sensor.house").querySelector(".hint-mark")).not.toBeNull();
      node(el, "sensor.panel").click();
      await settle(el);
      const line = details(el).querySelector<HTMLElement>('[data-code="solar_above"]')!;
      expect(line.textContent!.replace(/\s+/g, " ")).toContain(
        "Roof solar feeds in at Server & co, below this meter, but this meter does not count it.",
      );
      expect(line.querySelector<HTMLAnchorElement>("a.readme")!.href).toMatch(/#the-meters-above-the-circuit$/);
      detailButton(el, "Set up a gross meter")!.click();
      await settle(el);
      expect(lastCall(mock, "energy_flow_mapper/solar_setup_preview")).toMatchObject({
        stat: "sensor.panel",
        solar: "sensor.solar",
      });
      expect(dialogEl(el).querySelector(".solar-inner-place")!.textContent).toContain("Roof solar is placed at Server & co");
    });

    it("an unclear meter above gets a softer hint, with the other solars", async () => {
      const el = await mount(placeMock(levels({ verdict: "unclear", why: "unknown", also: ["sensor.balcony"] })));
      node(el, "sensor.panel").click();
      await settle(el);
      const text = details(el).querySelector('[data-code="solar_above"]')!.textContent!.replace(/\s+/g, " ");
      expect(text).toContain("it is not clear whether this meter counts it");
      expect(text).toContain("The same goes for:");
    });

    it("a meter whose values fit neither way says to check them first", async () => {
      const el = await mount(placeMock(levels({ verdict: "unclear", why: "mismatch" })));
      node(el, "sensor.panel").click();
      await settle(el);
      expect(details(el).querySelector('[data-code="solar_above"]')!.textContent).toContain("Check that first");
    });

    it("a dismissed meter above keeps its solars and how sure it was", async () => {
      const mock = placeMock(levels());
      const el = await mount(mock);
      await el._dismissHint(el._snapshot!.hints!.find((h) => h.stat === "sensor.panel")!);
      expect(lastCall(mock, "energy_flow_mapper/dismiss_hint")).toMatchObject({
        code: "solar_above",
        stat: "sensor.panel",
        role: "needs sensor.solar",
      });
    });

    it("a circuit that measurably misses the solar placed at it gets its own words", async () => {
      const snap = levels();
      snap.hints = [{ ...snap.hints![0], stat: "sensor.server" }];
      const el = await mount(placeMock(snap));
      node(el, "sensor.server").click();
      await settle(el);
      expect(details(el).querySelector('[data-code="solar_above"]')!.textContent).toContain("Roof solar is placed here as if");
      expect(detailButton(el, "Set up a gross meter")).toBeDefined();
    });

    it("the hint follows the draft: gone where the circuit is no longer below", async () => {
      const el = await mount(placeMock(levels()));
      el._change({ type: "move", stat: "sensor.server", parent: "sensor.house" });
      await settle(el);
      expect(node(el, "sensor.panel").querySelector(".hint-mark")).toBeNull();
      expect(node(el, "sensor.house").querySelector(".hint-mark")).not.toBeNull();
      el._change({ type: "remove", stat: "sensor.server" });
      await settle(el);
      expect(node(el, "sensor.house").querySelector(".hint-mark")).toBeNull();
    });

    it("asks for the hints again once a solar is placed, only for the same settings", async () => {
      const snap = levels();
      const { hints } = snap;
      snap.solar_places = {};
      snap.hints = [];
      snap.solar_counted = { "sensor.server": ["sensor.solar"] };
      const mock = placeMock(snap);
      const el = await mount(mock);
      mock.responses["energy_flow_mapper/get"] = { ...snap, hints };
      drag(freeSolar(el)!, node(el, "sensor.server"));
      await settle(el);
      expect(node(el, "sensor.panel").querySelector(".hint-mark")).not.toBeNull();
      // Changed elsewhere meanwhile: nothing is taken over silently.
      mock.responses["energy_flow_mapper/get"] = { ...snap, hash: "other", hints: [] };
      await el._placeSolar("sensor.solar", "sensor.server");
      await settle(el);
      expect(el._snapshot!.hash).toBe("hash-1");
      expect(node(el, "sensor.panel").querySelector(".hint-mark")).not.toBeNull();
    });

    it("replaces all meters in one step, each with its children, name and group", async () => {
      const snap = levels();
      snap.groups = {
        electricity: [{ id: "g1", name: "Media", group: null, parent: "sensor.panel", members: ["sensor.server", "sensor.tv"] }],
      };
      const mock = placeMock(snap);
      mock.responses["energy_flow_mapper/create_solar_setup"] = {
        entity_id: "sensor.server_gross",
        stat_rate: "sensor.server_gp",
        above: [
          { stat: "sensor.panel", entity_id: "sensor.panel_gross", stat_rate: "sensor.panel_gp" },
          { stat: "sensor.house", entity_id: "sensor.house_gross", stat_rate: "sensor.house_gp" },
        ],
      };
      const el = await mount(mock);
      el._openSolarSetup("sensor.server");
      await settle(el);
      dialogButton(el, "Set up")!.click();
      await settle(el);
      const parents = Object.fromEntries(
        el.draftOf("electricity").map((d) => [d.stat_consumption, [d.included_in_stat ?? null, d.stat_rate ?? null, d.name]]),
      );
      expect(parents).toEqual({
        "sensor.house_gross": [null, "sensor.house_gp", undefined],
        "sensor.panel_gross": ["sensor.house_gross", "sensor.panel_gp", "Panel"],
        "sensor.server_gross": ["sensor.panel_gross", "sensor.server_gp", undefined],
        "sensor.sonos": ["sensor.server_gross", "sensor.sonos_power", undefined],
        "sensor.tv": ["sensor.panel_gross", null, "TV"],
      });
      expect(el.groupsOf("electricity")).toEqual([
        { id: "g1", name: "Media", group: null, parent: "sensor.panel_gross", members: ["sensor.tv", "sensor.server_gross"] },
      ]);
      expect(el._toast).toContain("they take the places of Server & co, Panel, House in the draft");
      // One step back brings all of them back.
      el._undoChange();
      await settle(el);
      expect(el.draftOf("electricity").map((d) => d.stat_consumption)).toEqual(
        snap.prefs.device_consumption.map((d) => d.stat_consumption),
      );
    });

    /** Set up the server with the panel and the house; the settings read after it are `later`. */
    async function setUpAll(later: (snap: Snapshot) => void, first: (snap: Snapshot) => void = () => {}) {
      const snap = levels();
      first(snap);
      const mock = placeMock(snap);
      mock.responses["energy_flow_mapper/create_solar_setup"] = {
        entity_id: "sensor.server_gross",
        stat_rate: "sensor.server_gp",
        above: [
          { stat: "sensor.panel", entity_id: "sensor.panel_gross", stat_rate: "sensor.panel_gp" },
          { stat: "sensor.house", entity_id: "sensor.house_gross", stat_rate: "sensor.house_gp" },
        ],
      };
      const el = await mount(mock);
      el._openSolarSetup("sensor.server");
      await settle(el);
      const after = levels();
      first(after);
      later(after);
      mock.responses["energy_flow_mapper/get"] = after;
      dialogButton(el, "Set up")!.click();
      await settle(el);
      return el;
    }

    it("keeps another solar at the meter that took the place of its own, also after an undo", async () => {
      // This one feeds in at the panel itself.
      const el = await setUpAll(
        () => {},
        (snap) => {
          snap.solar_places = { "sensor.solar": "sensor.panel" };
        },
      );
      expect(placed(el)!.dataset.at).toBe("sensor.panel_gross");
      expect(freeSolar(el)).toBeNull();
      el._undoChange();
      await settle(el);
      expect(placed(el)!.dataset.at).toBe("sensor.panel");
    });

    it("says which meter could not take its place when one left the draft meanwhile", async () => {
      const el = await setUpAll((snap) => {
        snap.stats["sensor.house_gross"] = info("sensor.house_gross", "House gross");
        snap.prefs.device_consumption = snap.prefs.device_consumption
          .filter((d) => d.stat_consumption !== "sensor.house")
          .map((d) => (d.included_in_stat === "sensor.house" ? { stat_consumption: d.stat_consumption } : d));
      });
      expect(el.draftOf("electricity").map((d) => d.stat_consumption)).toContain("sensor.panel_gross");
      expect(el._toast).toBe(
        "Gross meters created; they take the places of Server & co, Panel in the draft. Check and save. " +
          "Gross meter “House gross” created. It could not take the place of House in the draft; put it there with “Replace with …”.",
      );
    });

    it("warns at a meter that still counts a solar placed elsewhere", async () => {
      const snap = solarSnapshot();
      snap.solar_places = { "sensor.solar": "sensor.server" };
      snap.solar_counted = { "sensor.server": ["sensor.solar"], "sensor.tv": ["sensor.solar"] };
      const el = await mount(placeMock(snap));
      expect(node(el, "sensor.tv").querySelector(".hint-mark")).not.toBeNull();
      node(el, "sensor.tv").click();
      await settle(el);
      expect(details(el).textContent).toContain("Roof solar is placed at Server & co, but this meter still counts it");
      expect(detailButton(el, "Replace with")).toBeDefined();
      expect(detailButton(el, "Dismiss")).toBeUndefined();
    });

    it("is in the saved image, without its name when names are hidden", async () => {
      const snap = solarSnapshot();
      snap.solar_places = { "sensor.solar": "sensor.tv" };
      const el = await mount(placeMock(snap));
      vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:image");
      vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
      vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
      const toPng = vi.fn(async (_svg: string, _w: number, _h: number) => new Blob(["png"]));
      el._toPng = toPng;
      try {
        await el._saveImage(false);
        expect(toPng.mock.calls[0][0]).toContain("Roof solar");
        await el._saveImage(true);
        const hidden = toPng.mock.calls[1][0];
        expect(hidden).not.toContain("Roof solar");
        expect(hidden.match(/Solar production/g)?.length).toBe(2);
      } finally {
        vi.restoreAllMocks();
      }
    });

    it("hides the returned-energy hint once every solar is placed", async () => {
      const snap = solarSnapshot();
      snap.hints = [
        {
          code: "returned_energy",
          stat: "sensor.server",
          kind: "electricity",
          data: { entity_id: "sensor.server_returned", disabled: false },
        },
      ];
      const free = await mount(placeMock(structuredClone(snap)));
      expect(node(free, "sensor.server").querySelector(".hint-mark")).not.toBeNull();
      snap.solar_places = { "sensor.solar": "sensor.tv" };
      const el = await mount(placeMock(snap));
      expect(node(el, "sensor.server").querySelector(".hint-mark")).toBeNull();
    });
  });

  it("hint buttons open the helper's settings and the setup", async () => {
    const snap = solarSnapshot();
    snap.hints = [
      {
        code: "daily_in_sum",
        stat: "sensor.tv",
        kind: "electricity",
        data: { entry_id: "e1", members: ["sensor.a", "sensor.solar"], daily: ["sensor.solar"] },
      },
      {
        code: "returned_energy",
        stat: "sensor.server",
        kind: "electricity",
        data: { entity_id: "sensor.server_returned", disabled: false },
      },
    ];
    const mock = hintMock(snap);
    mock.responses["energy_flow_mapper/solar_setup_preview"] = preview();
    const el = await mount(mock);
    const opened: unknown[] = [];
    el.addEventListener("hass-more-info", (e) => opened.push((e as CustomEvent).detail));
    node(el, "sensor.tv").click();
    await settle(el);
    expect(details(el).textContent).toContain("Roof solar");
    expect(details(el).textContent).toContain("start again at 0 every day");
    detailButton(el, "Open helper settings")!.click();
    expect(opened).toEqual([{ entityId: "sensor.tv", view: "settings" }]);

    node(el, "sensor.server").click();
    await settle(el);
    expect(details(el).textContent).toContain("Server returned");
    detailButton(el, "Solar feeds in here…")!.click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/solar_setup_preview")).toEqual({
      type: "energy_flow_mapper/solar_setup_preview",
      stat: "sensor.server",
      solar: "sensor.solar",
    });
  });

  it("children warning gets solar line only with a solar source", async () => {
    const energy = {
      period: "week",
      start: "2026-11-16T00:00:00+01:00",
      end: "2026-11-23T00:00:00+01:00",
      energy: { "sensor.server": 12.5, "sensor.sonos": 14 },
      water_unit: "L",
      untracked: { "sensor.server": -1.5 },
      issues: [{ code: "children_exceed_parent", severity: "warning", stat: "sensor.server", details: {} }],
    };
    const plain = mockHass();
    plain.responses["energy_flow_mapper/energy"] = energy;
    const el = await mount(plain);
    el.setPeriod("week");
    node(el, "sensor.server").click();
    await settle(el);
    expect(details(el).textContent).toContain("Its child devices use more than this device");
    expect(details(el).textContent).not.toContain("Maybe a solar feeds into this circuit");
    expect(detailButton(el, "Solar feeds in here…")).toBeUndefined();
    document.body.innerHTML = "";

    const mock = hintMock();
    mock.responses["energy_flow_mapper/energy"] = energy;
    mock.responses["energy_flow_mapper/solar_setup_preview"] = preview();
    const solar = await mount(mock);
    solar.setPeriod("week");
    node(solar, "sensor.server").click();
    await settle(solar);
    expect(details(solar).textContent).toContain("Maybe a solar feeds into this circuit");
    detailButton(solar, "Solar feeds in here…")!.click();
    await settle(solar);
    expect(lastCall(mock, "energy_flow_mapper/solar_setup_preview")).toMatchObject({ stat: "sensor.server" });
  });

  it("setup preselects the only solar and shows the suggested method", async () => {
    const mock = hintMock();
    mock.responses["energy_flow_mapper/solar_setup_preview"] = (msg: { method?: string }) =>
      preview(msg.method ? { method: msg.method } : {});
    const el = await mount(mock);
    await openSetup(el);
    // The only solar is preselected; nothing but the device and solar is sent.
    expect(lastCall(mock, "energy_flow_mapper/solar_setup_preview")).toEqual({
      type: "energy_flow_mapper/solar_setup_preview",
      stat: "sensor.server",
      solar: "sensor.solar",
    });
    expect(dialogEl(el).textContent).toContain("Roof solar");
    expect(dialogEl(el).textContent).toContain("the devices on it use its energy before it reaches the meter");
    expect(methodRadio(el, "em").checked).toBe(true);
    const content = dialogEl(el).textContent!.replace(/\s+/g, " ");
    expect(content).toContain("Suggested");
    expect(content).toContain("not verified – only pick this if your meter counts backwards");
    expect(textInputs(el).map((i) => i.value)).toEqual(["Server & co gross power", "Server & co gross"]);
    expect(content).toContain("takes the place of Server & co");
    methodRadio(el, "net").click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/solar_setup_preview")).toMatchObject({ method: "net" });
    expect(methodRadio(el, "net").checked).toBe(true);
  });

  it("setup sends the draft, and its buttons reach the power dialog and the settings", async () => {
    const snap = solarSnapshot();
    delete snap.prefs.energy_sources.at(-1)!.stat_rate;
    const mock = hintMock(snap);
    mock.responses["energy_flow_mapper/solar_setup_preview"] = preview({
      power: { circuit: "sensor.server_power", solar: null, signed: true, circuit_from: "saved", solar_from: null },
      returned_candidates: [{ entity: "sensor.server_returned", disabled: true }],
      blocked: "returned_disabled",
      blocked_entity: "sensor.server_returned",
    });
    const el = await mount(mock);
    const opened: unknown[] = [];
    el.addEventListener("hass-more-info", (e) => opened.push((e as CustomEvent).detail));
    await openSetup(el);
    const content = dialogEl(el).textContent!.replace(/\s+/g, " ");
    expect(content).toContain("The returned energy sensor Server returned is disabled.");
    expect(dialogButton(el, "Set up")!.disabled).toBe(true);
    // The solar's power sensor is set in the draft, and the setup works on it.
    dialogButton(el, "Set power sensor of the solar")!.click();
    await settle(el);
    const select = dialogEl(el).querySelector<HTMLSelectElement>("select")!;
    select.value = "sensor.solar_power";
    select.dispatchEvent(new Event("change"));
    await settle(el);
    dialogButton(el, "OK")!.click();
    await settle(el);
    const changes = [
      { type: "set_source_rate", stat: "sensor.solar", role: "production", stat_rate: "sensor.solar_power" },
    ];
    expect(el._changes).toEqual(changes);
    await openSetup(el);
    expect(lastCall(mock, "energy_flow_mapper/solar_setup_preview")).toEqual({
      type: "energy_flow_mapper/solar_setup_preview",
      stat: "sensor.server",
      solar: "sensor.solar",
      base_hash: "hash-1",
      changes,
    });
    expect(dialogEl(el).textContent).not.toContain("Save your draft first");
    // The returned sensor's settings open in HA; the panel's dialog closes.
    dialogEl(el).querySelector<HTMLButtonElement>(".solar-blocked-action")!.click();
    await settle(el);
    expect(opened).toEqual([{ entityId: "sensor.server_returned", view: "settings" }]);
    expect(el._dialog).toBeNull();
    // Nothing was created or enabled.
    expect(lastCall(mock, "energy_flow_mapper/create_solar_setup")).toBeUndefined();
  });

  it("setup works for a device only in the draft, opened from a sum", async () => {
    const mock = hintMock();
    mock.responses["energy_flow_mapper/solar_setup_preview"] = preview({ drawn: "sensor.printer" });
    mock.responses["energy_flow_mapper/create_solar_setup"] = { entity_id: "sensor.printer_gross", stat_rate: null };
    const el = await mount(mock);
    el._change({ type: "add", stat: "sensor.printer", parent: null });
    await settle(el);
    el._openSolarSetup("sensor.printer", "sensor.solar");
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/solar_setup_preview")).toMatchObject({
      stat: "sensor.printer",
      solar: "sensor.solar",
      base_hash: "hash-1",
      changes: [{ type: "add", stat: "sensor.printer", parent: null }],
    });
    expect(dialogEl(el).textContent).not.toContain("Save your draft first");
    dialogButton(el, "Set up")!.click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/create_solar_setup")).toMatchObject({
      stat: "sensor.printer",
      base_hash: "hash-1",
    });
    expect(el._changes).toContainEqual({ type: "remove", stat: "sensor.printer" });
    expect(el._changes).toContainEqual(expect.objectContaining({ type: "add", stat: "sensor.printer_gross" }));
  });

  it("setup on a stale draft loads the settings again and checks once more", async () => {
    const mock = hintMock();
    mock.responses["energy_flow_mapper/solar_setup_preview"] = (msg: { base_hash?: string }) =>
      msg.base_hash === "hash-1" ? { translation_key: "conflict" } : preview();
    const el = await mount(mock);
    el._change({ type: "rename", stat: "sensor.tv", name: "Telly" });
    await settle(el);
    const loads = mock.calls.filter((c) => c.type === "energy_flow_mapper/get").length;
    // Saved elsewhere meanwhile: the settings have a new hash.
    const newer = solarSnapshot();
    newer.hash = "hash-9";
    mock.responses["energy_flow_mapper/get"] = newer;
    await openSetup(el);
    expect(mock.calls.filter((c) => c.type === "energy_flow_mapper/get").length).toBe(loads + 1);
    expect(lastCall(mock, "energy_flow_mapper/solar_setup_preview")).toMatchObject({ base_hash: "hash-9" });
    // The draft is kept.
    expect(el._changes).toEqual([{ type: "rename", stat: "sensor.tv", name: "Telly" }]);
    expect(dialogButton(el, "Set up")!.disabled).toBe(false);
  });

  it("setup replaces the device with the created meter", async () => {
    const mock = hintMock();
    mock.responses["energy_flow_mapper/solar_setup_preview"] = preview({
      solar_term: { kind: "integral", reuse: null },
      helpers: [
        { role: "solar_power", name_default: "x" },
        { role: "solar_energy", name_default: "x" },
        { role: "power", name_default: "x" },
        { role: "energy", name_default: "x" },
      ],
    });
    mock.responses["energy_flow_mapper/create_solar_setup"] = {
      entity_id: "sensor.server_gross",
      stat_rate: "sensor.server_gross_power",
    };
    const el = await mount(mock);
    await openSetup(el);
    expect(textInputs(el).map((i) => i.value)).toEqual([
      "Solar power (0 when offline)",
      "Solar power energy",
      "Server & co gross power",
      "Server & co gross",
    ]);
    const type = async (index: number, value: string) => {
      const input = textInputs(el)[index];
      input.value = value;
      input.dispatchEvent(new Event("input"));
      await settle(el);
    };
    // Every name shown is needed: an empty one would get an untranslated default.
    for (const index of [0, 1, 2, 3]) {
      const before = textInputs(el)[index].value;
      await type(index, "  ");
      expect(dialogButton(el, "Set up")!.disabled).toBe(true);
      expect(dialogEl(el).textContent).toContain("Give every helper a name.");
      await type(index, before);
      expect(dialogButton(el, "Set up")!.disabled).toBe(false);
    }
    await type(3, "Circuit F11 gross");
    dialogButton(el, "Set up")!.click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/create_solar_setup")).toEqual({
      type: "energy_flow_mapper/create_solar_setup",
      stat: "sensor.server",
      solar: "sensor.solar",
      method: "em",
      drawn: "sensor.server",
      returned: "sensor.server_returned",
      invert: false,
      offset: 0,
      names: {
        solar_power: "Solar power (0 when offline)",
        solar_energy: "Solar power energy",
        power: "Server & co gross power",
        energy: "Circuit F11 gross",
      },
    });
    // One step: the gross meter takes the server's place and its children.
    expect(el._changes).toEqual([
      { type: "add", stat: "sensor.server_gross", parent: null, stat_rate: "sensor.server_gross_power" },
      { type: "move", stat: "sensor.sonos", parent: "sensor.server_gross" },
      { type: "remove", stat: "sensor.server" },
    ]);
    expect(el._dialog).toBeNull();
    expect(el._selected).toBe("sensor.server_gross");
    expect(el._toast).toBe("Gross meter “Circuit F11 gross” created; it takes the place of Server & co in the draft.");
    el._undoChange();
    expect(el._changes).toEqual([]);
  });

  it("setup cancelled while creating still puts the meter into the draft", async () => {
    const mock = hintMock();
    mock.responses["energy_flow_mapper/solar_setup_preview"] = preview();
    let resolve: (value: unknown) => void = () => {};
    mock.responses["energy_flow_mapper/create_solar_setup"] = () => new Promise((r) => (resolve = r));
    const el = await mount(mock);
    await openSetup(el);
    dialogButton(el, "Set up")!.click();
    await settle(el);
    // Escape (the dialog's cancel) while the helpers are being created.
    dialogEl(el).dispatchEvent(new Event("cancel", { cancelable: true }));
    await settle(el);
    expect(el._dialog).toBeNull();
    resolve({ entity_id: "sensor.server_gross", stat_rate: "sensor.server_gross_power" });
    await settle(el);
    expect(el._changes).toContainEqual({ type: "remove", stat: "sensor.server" });
    expect(el._toast).toContain("Gross meter “Server & co gross” created");
  });

  it("Open its settings comes back to the setup as the user left it", async () => {
    const mock = hintMock();
    mock.responses["energy_flow_mapper/solar_setup_preview"] = (msg: { method?: string }) =>
      preview({
        method: msg.method ?? "em",
        returned_candidates: [
          { entity: "sensor.server_returned", disabled: false },
          { entity: "sensor.server_returned_2", disabled: true },
        ],
      });
    const el = await mount(mock);
    const opened: unknown[] = [];
    el.addEventListener("hass-more-info", (e) => opened.push((e as CustomEvent).detail));
    const typeName = async (value: string) => {
      const name = textInputs(el).find((i) => i.dataset.role === "energy")!;
      name.value = value;
      name.dispatchEvent(new Event("input"));
      await settle(el);
    };
    const energyName = () => textInputs(el).find((i) => i.dataset.role === "energy")!.value;
    await openSetup(el);
    methodRadio(el, "plug").click();
    await settle(el);
    await typeName("Kept gross");
    dialogButton(el, "Open its settings")!.click();
    await settle(el);
    expect(opened).toEqual([{ entityId: "sensor.server_returned_2", view: "settings" }]);
    expect(el._dialog).toBeNull();
    // Home Assistant's more-info dialog closes: the setup is back as it was.
    window.dispatchEvent(new CustomEvent("dialog-closed", { detail: { dialog: "ha-more-info-dialog" } }));
    await settle(el);
    expect(el._dialog).toMatchObject({ kind: "solar", stat: "sensor.server" });
    expect(methodRadio(el, "plug").checked).toBe(true);
    expect(energyName()).toBe("Kept gross");
    expect(lastCall(mock, "energy_flow_mapper/solar_setup_preview")).toMatchObject({ method: "plug" });

    // Without that event, opening the setup again for the device resumes it.
    await typeName("Kept again");
    dialogButton(el, "Open its settings")!.click();
    await settle(el);
    expect(el._dialog).toBeNull();
    await openSetup(el);
    expect(methodRadio(el, "plug").checked).toBe(true);
    expect(energyName()).toBe("Kept again");
    // Only once: cancelled and opened again, it starts afresh.
    dialogButton(el, "Cancel")!.click();
    await settle(el);
    window.dispatchEvent(new CustomEvent("dialog-closed", { detail: { dialog: "ha-more-info-dialog" } }));
    await settle(el);
    expect(el._dialog).toBeNull();
    await openSetup(el);
    expect(methodRadio(el, "em").checked).toBe(true);
    expect(energyName()).not.toBe("Kept again");
  });

  it("a late setup result leaves a dialog opened since alone", async () => {
    const mock = hintMock();
    mock.responses["energy_flow_mapper/solar_setup_preview"] = preview();
    let resolve: (value: unknown) => void = () => {};
    mock.responses["energy_flow_mapper/create_solar_setup"] = () => new Promise((r) => (resolve = r));
    const el = await mount(mock);
    await openSetup(el);
    dialogButton(el, "Set up")!.click();
    await settle(el);
    dialogButton(el, "Cancel")!.click();
    await settle(el);
    // Rename another device while the helpers are still being created.
    node(el, "sensor.tv").querySelector<HTMLButtonElement>('button[aria-label^="Actions"]')!.click();
    await settle(el);
    buttonWith(el, "Rename").click();
    await settle(el);
    const input = root(el).querySelector<HTMLInputElement>('dialog input[type="text"]')!;
    input.value = "Telly";
    input.dispatchEvent(new Event("input"));
    await settle(el);
    resolve({ entity_id: "sensor.server_gross", stat_rate: "sensor.server_gross_power" });
    await settle(el);
    expect(el._changes).toContainEqual({ type: "remove", stat: "sensor.server" });
    expect(el._dialog).toMatchObject({ kind: "rename", stat: "sensor.tv" });
    expect(root(el).querySelector<HTMLInputElement>('dialog input[type="text"]')!.value).toBe("Telly");
    buttonWith(el, "OK").click();
    await settle(el);
    expect(el._changes).toContainEqual({ type: "rename", stat: "sensor.tv", name: "Telly" });
  });

  it.each(["rename", "power", "sum"])(
    "a late setup result closes a %s dialog of the device it replaces",
    async (kind) => {
      const mock = hintMock();
      mock.responses["energy_flow_mapper/solar_setup_preview"] = preview();
      let resolve: (value: unknown) => void = () => {};
      mock.responses["energy_flow_mapper/create_solar_setup"] = () => new Promise((r) => (resolve = r));
      const el = await mount(mock);
      await openSetup(el);
      dialogButton(el, "Set up")!.click();
      await settle(el);
      dialogButton(el, "Cancel")!.click();
      await settle(el);
      // A dialog of the very device the setup replaces.
      if (kind === "rename") {
        el._dialog = { kind: "rename", stat: "sensor.server" };
      } else if (kind === "power") {
        el._openPowerDialog({ kind: "device", stat: "sensor.server" });
      } else {
        el._openSum({ origin: "sensor.server" });
      }
      await settle(el);
      expect(el._dialog).toMatchObject({ kind });
      resolve({ entity_id: "sensor.server_gross", stat_rate: "sensor.server_gross_power" });
      await settle(el);
      expect(el._changes).toContainEqual({ type: "remove", stat: "sensor.server" });
      // Gone with its device: no change can be left on a removed device.
      expect(el._dialog).toBeNull();
    },
  );

  it("a late setup result keeps a dialog of another device open", async () => {
    const mock = hintMock();
    mock.responses["energy_flow_mapper/solar_setup_preview"] = preview();
    let resolve: (value: unknown) => void = () => {};
    mock.responses["energy_flow_mapper/create_solar_setup"] = () => new Promise((r) => (resolve = r));
    const el = await mount(mock);
    await openSetup(el);
    dialogButton(el, "Set up")!.click();
    await settle(el);
    dialogButton(el, "Cancel")!.click();
    await settle(el);
    el._openSum({ origin: "sensor.tv" });
    await settle(el);
    resolve({ entity_id: "sensor.server_gross", stat_rate: "sensor.server_gross_power" });
    await settle(el);
    expect(el._dialog).toMatchObject({ kind: "sum", origin: "sensor.tv" });
  });

  it.each(["gas", "water"])("a late setup result is applied to electricity while the %s tab shows", async (tab) => {
    const snap = solarSnapshot();
    snap.groups = {
      electricity: [{ id: "g1", name: "Rack", parent: null, group: null, members: ["sensor.server"] }],
    };
    const mock = hintMock(snap);
    mock.responses["energy_flow_mapper/solar_setup_preview"] = preview();
    let resolve: (value: unknown) => void = () => {};
    mock.responses["energy_flow_mapper/create_solar_setup"] = () => new Promise((r) => (resolve = r));
    const el = await mount(mock);
    // The server is in a folded group: its setup opens as from its ⋮.
    el._openSolarSetup("sensor.server");
    await settle(el);
    dialogButton(el, "Set up")!.click();
    await settle(el);
    dialogButton(el, "Cancel")!.click();
    await settle(el);
    root(el).querySelector<HTMLButtonElement>(`.tabs button[data-tab="${tab}"]`)!.click();
    await settle(el);
    resolve({ entity_id: "sensor.server_gross", stat_rate: "sensor.server_gross_power" });
    await settle(el);
    expect(el._changes).toContainEqual({ type: "remove", stat: "sensor.server" });
    expect(el._changes).toContainEqual({ type: "set_group", stat: "sensor.server_gross", group: "g1" });
    expect(el.draftOf("electricity").map((d) => d.stat_consumption)).toContain("sensor.server_gross");
    expect(el.groupsOf("electricity")[0].members).toContain("sensor.server_gross");
    expect(el._toast).toContain("it takes the place of Server & co");
    // The new meter is selected on its own tab, not on the one shown.
    expect(el._selected).toBeNull();
  });

  it("a late sum or meter result leaves a dialog opened since alone", async () => {
    const mock = hintMock();
    let resolveSum: (value: unknown) => void = () => {};
    mock.responses["energy_flow_mapper/create_sum_meter"] = () => new Promise((r) => (resolveSum = r));
    let resolveMeter: (value: unknown) => void = () => {};
    mock.responses["energy_flow_mapper/create_integral"] = () => new Promise((r) => (resolveMeter = r));
    const el = await mount(mock);
    el._openSum({ origin: "sensor.tv" });
    await settle(el);
    const sum = el._createSum(el._dialog as Parameters<typeof el._createSum>[0]);
    el._dialog = { kind: "integral", stat: "sensor.printer_power" };
    const meter = el._createMeter("sensor.printer_power");
    el._dialog = { kind: "rename", stat: "sensor.tv" };
    await settle(el);
    resolveSum({ entity_id: "sensor.tv_sum", stat_rate: null });
    resolveMeter({ entity_id: "sensor.printer_energy", stat_rate: "sensor.printer_power" });
    await sum;
    await meter;
    await settle(el);
    expect(el._dialog).toMatchObject({ kind: "rename", stat: "sensor.tv" });
    expect(el._changes.some((c) => c.type === "add" && c.stat === "sensor.tv_sum")).toBe(true);
    expect(el._changes.some((c) => c.type === "add" && c.stat === "sensor.printer_energy")).toBe(true);
  });

  it("setup that fails keeps the dialog open", async () => {
    const mock = hintMock();
    mock.responses["energy_flow_mapper/solar_setup_preview"] = preview();
    mock.responses["energy_flow_mapper/create_solar_setup"] = {
      translation_key: "template_failed",
      translation_placeholders: {},
    };
    const el = await mount(mock);
    await openSetup(el);
    dialogButton(el, "Set up")!.click();
    await settle(el);
    expect(el._dialog).toMatchObject({ kind: "solar", stat: "sensor.server" });
    expect(el._toast).toBe("The template helper for the meter could not be created.");
    expect(dialogButton(el, "Set up")!.disabled).toBe(false);
    expect(el._changes).toEqual([]);
  });

  it("setup says so when the device left the draft before the meter could take its place", async () => {
    const mock = hintMock();
    mock.responses["energy_flow_mapper/solar_setup_preview"] = preview();
    mock.responses["energy_flow_mapper/create_solar_setup"] = {
      entity_id: "sensor.server_gross",
      stat_rate: "sensor.server_gross_power",
    };
    const el = await mount(mock);
    expect(el._toast).toBeNull();
    await openSetup(el);
    // Saved meanwhile without the server (another admin): nothing to replace.
    const gone = solarSnapshot();
    gone.prefs.device_consumption = gone.prefs.device_consumption.filter((d) => d.stat_consumption !== "sensor.server");
    mock.responses["energy_flow_mapper/get"] = gone;
    dialogButton(el, "Set up")!.click();
    await settle(el);
    expect(el._changes).toEqual([]);
    expect(el._toast).toBe(
      "Gross meter “Server & co gross” created. It could not take the place of Server & co in the draft; put it there with “Replace with …”.",
    );
  });

  it("blocked setup has a disabled set up that says why", async () => {
    const mock = hintMock();
    mock.responses["energy_flow_mapper/solar_setup_preview"] = preview({
      blocked: "solar_already_in_meter",
      blocked_entity: "sensor.server",
    });
    const el = await mount(mock);
    await openSetup(el);
    const content = dialogEl(el).textContent!.replace(/\s+/g, " ");
    expect(content).toContain("Server & co already adds up the solar, so a gross meter would count the solar twice.");
    expect(content).toContain("Solve the problem above first.");
    expect(dialogButton(el, "Set up")!.disabled).toBe(true);
    expect(dialogButton(el, "Cancel")).toBeDefined();
  });

  it("setup ignores a preview that answers after the dialog was opened again", async () => {
    const snap = solarSnapshot();
    snap.prefs.energy_sources.push({ type: "solar", stat_energy_from: "sensor.balcony" });
    snap.stats["sensor.balcony"] = info("sensor.balcony", "Balcony solar");
    const mock = hintMock(snap);
    let resolve: (value: unknown) => void = () => {};
    mock.responses["energy_flow_mapper/solar_setup_preview"] = () => new Promise((r) => (resolve = r));
    const el = await mount(mock);
    await openSetup(el);
    // Two solars: nothing is asked until one is picked.
    expect(lastCall(mock, "energy_flow_mapper/solar_setup_preview")).toBeUndefined();
    expect(dialogEl(el).textContent).toContain("Choose a solar.");
    dialogEl(el).querySelector<HTMLInputElement>('input[name="solar-source"][value="sensor.solar"]')!.click();
    await settle(el);
    dialogButton(el, "Cancel")!.click();
    await settle(el);
    await openSetup(el);
    resolve(preview());
    await settle(el);
    // The dialog opened again has no solar picked and shows no preview.
    expect(el._dialog).toMatchObject({ kind: "solar" });
    const sources = [...dialogEl(el).querySelectorAll<HTMLInputElement>('input[name="solar-source"]')];
    expect(sources).toHaveLength(2);
    expect(sources.some((input) => input.checked)).toBe(false);
    expect(dialogEl(el).querySelector('input[name="solar-method"]')).toBeNull();
    expect(dialogEl(el).textContent).not.toContain("Checking");
    expect(dialogButton(el, "Set up")!.disabled).toBe(true);
  });

  it("setup ignores the preview of a solar picked before the current one", async () => {
    const snap = solarSnapshot();
    snap.prefs.energy_sources.push({ type: "solar", stat_energy_from: "sensor.balcony" });
    snap.stats["sensor.balcony"] = info("sensor.balcony", "Balcony solar");
    const mock = hintMock(snap);
    const pending: Record<string, (value: unknown) => void> = {};
    mock.responses["energy_flow_mapper/solar_setup_preview"] = (msg: { solar: string }) =>
      new Promise((r) => (pending[msg.solar] = r));
    const el = await mount(mock);
    await openSetup(el);
    const source = (solar: string) =>
      dialogEl(el).querySelector<HTMLInputElement>(`input[name="solar-source"][value="${solar}"]`)!;
    source("sensor.solar").click();
    await settle(el);
    source("sensor.balcony").click();
    await settle(el);
    // The roof's answer comes late: the balcony is still being checked.
    pending["sensor.solar"](preview({ offset: 300 }));
    await settle(el);
    expect(dialogEl(el).textContent).toContain("Checking");
    expect(dialogEl(el).querySelector('input[name="solar-method"]')).toBeNull();
    pending["sensor.balcony"](preview());
    await settle(el);
    const content = dialogEl(el).textContent!.replace(/\s+/g, " ");
    expect(content).not.toContain("300 kWh");
    expect(dialogButton(el, "Set up")!.disabled).toBe(false);
  });

  it("setup comes back after the power dialog it opened, as the user left it", async () => {
    const snap = solarSnapshot();
    delete snap.prefs.energy_sources.at(-1)!.stat_rate;
    const mock = hintMock(snap);
    mock.responses["energy_flow_mapper/solar_setup_preview"] = (msg: { method?: string }) =>
      preview({
        method: msg.method ?? "em",
        power: { circuit: "sensor.server_power", solar: null, signed: true, circuit_from: "saved", solar_from: null },
      });
    const el = await mount(mock);
    await openSetup(el);
    methodRadio(el, "net").click();
    await settle(el);
    const name = textInputs(el).find((i) => i.dataset.role === "energy")!;
    name.value = "Kept gross";
    name.dispatchEvent(new Event("input"));
    await settle(el);
    dialogButton(el, "Set power sensor of the solar")!.click();
    await settle(el);
    expect(el._dialog).toMatchObject({ kind: "power", target: { kind: "source", stat: "sensor.solar" } });
    const select = dialogEl(el).querySelector<HTMLSelectElement>("select")!;
    select.value = "sensor.solar_power";
    select.dispatchEvent(new Event("change"));
    await settle(el);
    dialogButton(el, "OK")!.click();
    await settle(el);
    // Back in the setup, on the new draft, with the method and the name kept.
    expect(el._dialog).toMatchObject({ kind: "solar", stat: "sensor.server" });
    expect(lastCall(mock, "energy_flow_mapper/solar_setup_preview")).toMatchObject({
      method: "net",
      changes: [{ type: "set_source_rate", stat: "sensor.solar", role: "production", stat_rate: "sensor.solar_power" }],
    });
    expect(methodRadio(el, "net").checked).toBe(true);
    expect(textInputs(el).find((i) => i.dataset.role === "energy")!.value).toBe("Kept gross");
    // Cancel and Escape in the power dialog also go back, with nothing changed.
    const before = el._changes.length;
    for (const leave of ["cancel", "escape"]) {
      dialogButton(el, "Set power sensor of the solar")!.click();
      await settle(el);
      expect(el._dialog).toMatchObject({ kind: "power" });
      if (leave === "cancel") {
        dialogButton(el, "Cancel")!.click();
      } else {
        const event = new Event("cancel", { cancelable: true });
        dialogEl(el).dispatchEvent(event);
        expect(event.defaultPrevented).toBe(true);
      }
      await settle(el);
      expect(el._dialog, leave).toMatchObject({ kind: "solar", stat: "sensor.server" });
      expect(methodRadio(el, "net").checked, leave).toBe(true);
      expect(textInputs(el).find((i) => i.dataset.role === "energy")!.value, leave).toBe("Kept gross");
      expect(el._changes).toHaveLength(before);
    }
    // A power dialog opened elsewhere still just closes.
    el._dialog = null;
    await settle(el);
    el._openPowerDialog({ kind: "device", stat: "sensor.tv" });
    await settle(el);
    dialogEl(el).dispatchEvent(new Event("cancel", { cancelable: true }));
    await settle(el);
    expect(el._dialog).toBeNull();
  });

  it("setup opens the circuit's power dialog for a refused draft power", async () => {
    const mock = hintMock();
    mock.responses["energy_flow_mapper/solar_setup_preview"] = {
      translation_key: "not_offered",
      translation_placeholders: { entity_id: "sensor.solar_power", power: "circuit", why: "used" },
    };
    const el = await mount(mock);
    await openSetup(el);
    expect(dialogEl(el).textContent).toContain("Solar power, the power sensor of Server & co in your draft");
    dialogButton(el, "Set power sensor of Server & co")!.click();
    await settle(el);
    expect(el._dialog).toMatchObject({ kind: "power", target: { kind: "device", stat: "sensor.server" } });
  });

  it("offers the setup only for electricity devices with a solar source", async () => {
    const el = await mount(mockHass());
    node(el, "sensor.server").querySelector<HTMLButtonElement>('button[aria-label^="Actions"]')!.click();
    await settle(el);
    expect(dialogButton(el, "Solar feeds in here…")).toBeUndefined();
    document.body.innerHTML = "";
    const snap = solarSnapshot();
    snap.hints = [{ code: "power_available", stat: "sensor.tv", kind: "electricity", data: { entity_id: "sensor.tv_power" } }];
    const solar = await mount(hintMock(snap));
    solar.setTab("water");
    await settle(solar);
    expect(root(solar).querySelector(".hint-mark")).toBeNull();
  });
});

describe("safety-net hints and list polish", () => {
  type Hint = NonNullable<Snapshot["hints"]>[number];
  const README = "https://github.com/Skylolerr/ha-energy-flow-mapper";
  /**
   * The README headings the hints link to, as GitHub turns them into anchors.
   * A change here needs the README's headings changed too.
   */
  const README_HEADINGS: Record<string, string> = {
    gross_off: "If a gross meter falls or jumps",
    gross_off_input: "If an input was reset or replaced",
    gross_unknown: "Gaps in a gross meter",
    solar_term: "Solar term differs",
    solar_above: "The meters above the circuit",
  };

  function dialogEl(el: EnergyFlowMapperPanel): HTMLDialogElement {
    return root(el).querySelector("dialog")!;
  }

  function dialogButton(el: EnergyFlowMapperPanel, label: string): HTMLButtonElement | undefined {
    return [...dialogEl(el).querySelectorAll("button")].find((b) => b.textContent!.includes(label));
  }

  function details(el: EnergyFlowMapperPanel): HTMLElement {
    return root(el).querySelector<HTMLElement>(".details")!;
  }

  function hintLine(scope: ParentNode, code: string): HTMLElement {
    return scope.querySelector<HTMLElement>(`.hint-line[data-code="${code}"]`)!;
  }

  function flat(element: Element): string {
    return element.textContent!.replace(/\s+/g, " ").trim();
  }

  function buttons(element: Element): string[] {
    return [...element.querySelectorAll("button")].map((b) => b.textContent!.trim());
  }

  function named(entity_id: string, name: string, unit = "kWh"): HassEntity {
    return { entity_id, state: "1", attributes: { friendly_name: name, unit_of_measurement: unit } };
  }

  /** Server & co is a gross meter of the setup; Roof solar has a solar source. */
  function grossMock(hints: Hint[], language = "en"): Mock {
    const mock = mockHass(language);
    const snap = snapshot();
    snap.prefs.energy_sources.push({ type: "solar", stat_energy_from: "sensor.solar", stat_rate: "sensor.solar_power" });
    snap.stats["sensor.solar"] = info("sensor.solar", "Roof solar");
    snap.hints = hints;
    snap.dismissed_hints = [];
    mock.responses["energy_flow_mapper/get"] = snap;
    mock.hass.config = { time_zone: "Europe/Zurich" };
    mock.hass.states["sensor.plug_energy"] = named("sensor.plug_energy", "Plug energy");
    mock.hass.states["sensor.net_energy"] = named("sensor.net_energy", "Net meter");
    mock.hass.states["sensor.circuit_power"] = named("sensor.circuit_power", "Circuit power", "W");
    mock.hass.states["sensor.solar_energy"] = named("sensor.solar_energy", "Roof solar energy");
    return mock;
  }

  /** 13:00 UTC is 14:00 in Zurich. */
  function grossOff(data: Record<string, unknown>): Hint {
    return {
      code: "gross_off",
      stat: "sensor.server",
      kind: "electricity",
      data: { direction: "fall", hour: "2026-11-23T13:00:00+00:00", method: "plug", change_kwh: -1.25, ...data },
    };
  }

  async function openServer(el: EnergyFlowMapperPanel): Promise<HTMLElement> {
    node(el, "sensor.server").click();
    await settle(el);
    return details(el);
  }

  function readme(scope: ParentNode, code: string): HTMLAnchorElement | null {
    return hintLine(scope, code).querySelector<HTMLAnchorElement>("a.readme");
  }

  it("links to README anchors that match their headings", async () => {
    // GitHub: lower case, punctuation dropped, spaces to hyphens.
    const slug = (heading: string) => heading.toLowerCase().replace(/[^a-z0-9 -]/g, "").replace(/ /g, "-");
    expect(Object.keys(README_ANCHORS).sort()).toEqual(Object.keys(README_HEADINGS).sort());
    for (const [key, anchor] of Object.entries(README_ANCHORS)) {
      expect(anchor).toBe(slug(README_HEADINGS[key]));
    }
  });

  it("names a reset input, the hour in Home Assistant's time zone and the README fix", async () => {
    const hint = grossOff({ power_kwh: 0.4, input: "sensor.plug_energy", cause: "input" });
    const el = await mount(grossMock([hint], "de"));
    expect(node(el, "sensor.server").querySelector(".hint-mark")).not.toBeNull();
    const line = hintLine(await openServer(el), "gross_off");
    expect(flat(line)).toContain(
      "Server & co ging in der Stunde ab 14:00 am 23.11. um 1,25 kWh zurück; seine Brutto-Leistung ergab 400 Wh.",
    );
    expect(flat(line)).toContain("Wahrscheinlich wurde der Zähler Plug energy zurückgesetzt oder ersetzt");
    expect(flat(line)).toContain("Entwicklerwerkzeuge → Statistiken");
    expect(flat(line)).not.toContain("in beide Richtungen");
    const link = readme(details(el), "gross_off")!;
    expect(link.href).toBe(`${README}#if-an-input-was-reset-or-replaced`);
    expect(link.target).toBe("_blank");
    expect(link.textContent!.trim()).toBe("Mehr dazu im README");
  });

  it("says a Net meter may also fall through export, but not for a solar's counter", async () => {
    const el = await mount(grossMock([]));
    const net = grossOff({ method: "net", input: "sensor.net_energy", cause: "input" });
    expect(el._hintText(net)).toContain(
      "The meter Net meter was probably reset or replaced: it fell to less than half in that hour",
    );
    expect(el._hintText(net)).toContain("A meter that counts both ways also goes down while the circuit exports");
    expect(el._hintText(net)).toContain("You can take the step out of the statistics in Developer tools → Statistics");
    const counter = grossOff({ method: "net", input: "sensor.solar", cause: "input" });
    expect(el._hintText(counter)).toContain("The meter Roof solar was probably reset or replaced");
    expect(el._hintText(counter)).not.toContain("counts both ways");
    // A jump: the returned sensor was reset.
    const returned = grossOff({
      direction: "jump",
      change_kwh: 2.5,
      power_kwh: 0.3,
      input: "sensor.plug_energy",
      cause: "input",
    });
    expect(el._hintText(returned)).toContain("clearly more than its gross power gave (300 Wh)");
    expect(el._hintText(returned)).toContain("The meter Plug energy was probably reset or replaced");
  });

  it("explains missed solar energy, which needs no fix", async () => {
    const hint = grossOff({ method: "em", change_kwh: 0.2, power_kwh: 1.5, cause: "solar_term" });
    const el = await mount(grossMock([hint]));
    const line = hintLine(await openServer(el), "gross_off");
    expect(flat(line)).toContain("Server & co counted 200 Wh in the hour from");
    expect(flat(line)).toContain("clearly less than its gross power gave (1.5 kWh).");
    expect(flat(line)).toContain("unavailable for more than 10 minutes");
    expect(flat(line)).toContain("there is nothing to fix");
    expect(readme(details(el), "gross_off")!.href).toBe(`${README}#if-a-gross-meter-falls-or-jumps`);
    expect(buttons(line)).toEqual(["Dismiss"]);
  });

  it("leads a wrong sign to the power dialog, and the hint leaves with the power", async () => {
    const hint = grossOff({ method: "em", direction: "jump", change_kwh: 3.5, power_kwh: 0.5, cause: "sign" });
    const el = await mount(grossMock([hint]));
    const line = hintLine(await openServer(el), "gross_off");
    const text = flat(line);
    expect(text).toContain("Server & co counted 3.5 kWh in the hour from");
    expect(text).toContain("clearly more than its gross power gave (500 Wh).");
    expect(text).toContain("the meter stood still for a while and then caught up");
    expect(text).toContain("leaves the hint by itself after 7 days");
    expect(text).toContain("set the device’s power sensor to “None”");
    expect(text).toContain("After saving, the hint goes away.");
    // Editing the template by hand would break its guard, which reads the circuit too.
    expect(text).not.toContain("template");
    expect(text).not.toContain("battery");
    expect(text).not.toContain("dismiss");
    expect(readme(details(el), "gross_off")!.href).toBe(`${README}#if-a-gross-meter-falls-or-jumps`);
    [...line.querySelectorAll("button")].find((b) => b.textContent!.includes("Power sensor …"))!.click();
    await settle(el);
    expect(el._dialog).toMatchObject({ kind: "power", target: { kind: "device", stat: "sensor.server" } });
    // With the power set to none in the draft, the hint is gone.
    el._dialog = null;
    el._change({ type: "set_rate", stat: "sensor.server", stat_rate: null });
    await settle(el);
    expect(node(el, "sensor.server").querySelector(".hint-mark")).toBeNull();
  });

  it("calls a counter-built gross meter below 0 a wrong build, with no power button", async () => {
    const el = await mount(grossMock([]));
    for (const data of [
      { method: "em", change_kwh: -2, power_kwh: -2, cause: "sign" },
      { method: "em", change_kwh: -1, power_kwh: 1 },
    ]) {
      const hint = grossOff(data);
      el._snapshot = { ...el._snapshot!, hints: [hint] };
      await openServer(el);
      const text = flat(hintLine(details(el), "gross_off"));
      expect(text).toContain("A gross consumption meter must not go below 0.");
      expect(text).toContain("a second inverter");
      expect(text).toContain("drawn and returned swapped");
      expect(text).toContain("Build the gross meter again with the right method.");
      expect(text).not.toContain("probably right");
      expect(buttons(hintLine(details(el), "gross_off"))).toEqual(["Dismiss"]);
      // It stays even without a power sensor: the fix is a new build.
      expect(el._hintApplies({ ...hint, stat: "sensor.tv" })).toBe(true);
    }
  });

  it("offers only a rebuild for a wrong sign of From power", async () => {
    // From power counts its gross power: setting the power to none would not fix the meter.
    const power = grossOff({ method: "power", change_kwh: -0.8, power_kwh: -0.9, cause: "sign" });
    const el = await mount(grossMock([power]));
    const line = hintLine(await openServer(el), "gross_off");
    const text = flat(line);
    expect(text).toContain("Server & co went down by 800 Wh in the hour from");
    expect(text).toContain("its gross power gave -900 Wh.");
    expect(text).toContain("If the circuit’s power has the wrong sign");
    expect(text).toContain("build the gross meter again with the circuit’s power turned around");
    expect(text).not.toContain("template");
    expect(text).toContain("If a battery or something else feeds into the circuit, there is no fix");
    expect(text).not.toContain("“None”");
    expect(buttons(line)).toEqual(["Dismiss"]);
  });

  it("stays neutral without a known cause", async () => {
    const el = await mount(grossMock([]));
    const text = el._hintText(grossOff({ method: "power", change_kwh: -0.6, power_kwh: 0.3 }));
    expect(text).toMatch(/^Server & co went down by 600 Wh in the hour from .*\. The statistics do not show why\.$/);
    expect(el._hintText(grossOff({ method: "power", direction: "jump", change_kwh: 0.7 }))).toMatch(
      /^Server & co counted 700 Wh in the hour from .*\. The statistics do not show why\.$/,
    );
  });

  it("names the sensor without a value for a gap, and shows it", async () => {
    const gap: Hint = {
      code: "gross_unknown",
      stat: "sensor.server",
      kind: "electricity",
      data: { hour: "2026-11-23T13:00:00+00:00", minutes: 90, method: "em", input: "sensor.circuit_power" },
    };
    const el = await mount(grossMock([gap]));
    const opened: unknown[] = [];
    el.addEventListener("hass-more-info", (e) => opened.push((e as CustomEvent).detail));
    const line = hintLine(await openServer(el), "gross_unknown");
    expect(flat(line)).toContain("Server & co had no value for 90 min from");
    expect(flat(line)).toContain("Circuit power had no value then either");
    expect(flat(line)).toContain("Check that sensor.");
    expect(readme(details(el), "gross_unknown")!.href).toBe(`${README}#gaps-in-a-gross-meter`);
    [...line.querySelectorAll("button")].find((b) => b.textContent!.includes("Show sensor"))!.click();
    expect(opened).toEqual([{ entityId: "sensor.circuit_power" }]);
    const long = el._hintText({ ...gap, data: { hour: "2026-11-23T13:00:00+00:00", minutes: 300, method: "em" } });
    expect(long).toContain("had no value for 5 h from");
    expect(long).toContain("check the ones it is made of");
    // From power keeps a value, but cannot count without its power.
    const power = el._hintText({ ...gap, data: { ...gap.data, method: "power" } });
    expect(power).toContain("Server & co could not count for 90 min from");
    expect(power).not.toContain("had no value for");
  });

  it("compares the solar's helper with the solar itself, at the solar source", async () => {
    const short: Hint = {
      code: "solar_term_short",
      stat: "sensor.solar",
      kind: "electricity",
      data: {
        role: "production",
        entity_id: "sensor.solar_energy",
        day: "2026-11-22",
        term_kwh: 3.2,
        source_kwh: 5.1,
        power: "sensor.inverter_power",
      },
    };
    const high: Hint = { ...short, code: "solar_term_high", data: { ...short.data, term_kwh: 7, source_kwh: 5.1 } };
    const el = await mount(grossMock([short, high]));
    const opened: unknown[] = [];
    el.addEventListener("hass-more-info", (e) => opened.push((e as CustomEvent).detail));
    expect(root(el).querySelector('.block.source[data-role="production"] .hint-mark')).not.toBeNull();
    root(el).querySelector<HTMLButtonElement>('.block.source[data-role="production"]')!.click();
    await settle(el);
    const shortLine = hintLine(dialogEl(el), "solar_term_short");
    expect(flat(shortLine)).toContain(
      "On 11/22, the helper Roof solar energy counted 3.2 kWh of this solar’s energy, clearly less than the solar itself (5.1 kWh).",
    );
    expect(flat(shortLine)).toContain("There is nothing to fix");
    expect(readme(dialogEl(el), "solar_term_short")!.href).toBe(`${README}#solar-term-differs`);
    const highLine = hintLine(dialogEl(el), "solar_term_high");
    const text = flat(highLine);
    expect(text).toContain("counted 7 kWh of this solar’s energy, clearly more than the solar itself (5.1 kWh).");
    expect(text).toContain("a value stuck overnight");
    expect(text).toContain("the DC or battery side");
    expect(text).toContain("across midnight");
    expect(readme(dialogEl(el), "solar_term_high")!.href).toBe(`${README}#solar-term-differs`);
    // The power the helper integrates, as the backend names it.
    [...highLine.querySelectorAll("button")].find((b) => b.textContent!.includes("Show sensor"))!.click();
    expect(opened).toEqual([{ entityId: "sensor.inverter_power" }]);
    // Without it, the solar's power sensor of the draft.
    const older = { ...high, data: { ...high.data, power: undefined } };
    expect(el._hintPower(older)).toBe("sensor.solar_power");
  });

  it("warns about a device counted twice and names the meter that holds it", async () => {
    const mock = mockHass();
    const snap = snapshot();
    snap.issues = [
      {
        code: "counted_twice",
        severity: "warning",
        stat: "sensor.tv",
        details: { meter: "sensor.server" },
        kind: "electricity",
      },
    ];
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    expect(node(el, "sensor.tv").classList.contains("has-warning")).toBe(true);
    expect(node(el, "sensor.tv").classList.contains("has-error")).toBe(false);
    expect(node(el, "sensor.tv").querySelector(".badge")!.getAttribute("title")).toContain(
      "Already counted in Server & co, but not placed below it",
    );
    node(el, "sensor.tv").click();
    await settle(el);
    expect(flat(details(el).querySelector("ul.issues li.warning")!)).toBe(
      "Already counted in Server & co, but not placed below it",
    );
    expect(el._issueText({ code: "counted_twice", severity: "warning", stat: "sensor.tv", details: {} })).toBe(
      "Also counted in the meter of another device, but not placed below it",
    );
  });

  it("keeps «Replace with …» visible but disabled without free sensors, and says why", async () => {
    const mock = mockHass();
    const snap = snapshot();
    snap.candidates = [];
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    node(el, "sensor.tv").querySelector<HTMLButtonElement>('button[aria-label^="Actions"]')!.click();
    await settle(el);
    const replace = dialogButton(el, "Replace with …")!;
    expect(replace.disabled).toBe(true);
    expect(replace.title).toBe("No free sensors");
    expect(dialogEl(el).querySelector(".replace-none")!.textContent!.trim()).toBe("No free sensors");
    document.body.innerHTML = "";
    const free = await mount(mockHass());
    node(free, "sensor.tv").querySelector<HTMLButtonElement>('button[aria-label^="Actions"]')!.click();
    await settle(free);
    expect(dialogButton(free, "Replace with …")!.disabled).toBe(false);
    expect(dialogEl(free).querySelector(".replace-none")).toBeNull();
  });

  it("names flow sensors of water and gas in the change list and the backup summary", async () => {
    const el = await mount(mockHass());
    expect(el._diffText({ type: "source_rate", stat: "sensor.attic", role: "water" })).toBe(
      "Flow sensor of Attic (Water) changed",
    );
    expect(el._diffText({ type: "rate", stat: "sensor.tap", kind: "water" })).toBe(
      "Water: Flow sensor of Garden tap changed",
    );
    expect(el._diffText({ type: "source_rate", stat: "sensor.attic", role: "gas" })).toBe(
      "Flow sensor of Attic (Gas) changed",
    );
    expect(el._diffText({ type: "rate", stat: "sensor.tap", kind: "gas" })).toBe(
      "Gas: Flow sensor of Garden tap changed",
    );
    // A backup's summary only counts its changes, of every kind.
    expect(el._summaryText({ rate: 1, source_rate: 2 })).toBe(
      "1 with new power or flow sensor, 2 source(s) with new power or flow sensor",
    );
  });

  it("draws visible info marks in the saved picture", async () => {
    const mock = mockHass();
    const snap = snapshot();
    snap.hints = [
      { code: "power_available", stat: "sensor.tv", kind: "electricity", data: { entity_id: "sensor.tv_power" } },
      { code: "power_available", stat: "sensor.sonos", kind: "electricity", data: { entity_id: "sensor.sonos_power2" } },
    ];
    // A dismissed hint shows no mark, in the diagram and in the picture.
    snap.dismissed_hints = [{ code: "power_available", kind: "electricity", stat: "sensor.sonos" }];
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:image");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    const toPng = vi.fn(async (_svg: string, _w: number, _h: number) => new Blob(["png"], { type: "image/png" }));
    el._toPng = toPng;
    try {
      await el._saveImage(false);
      const svg = toPng.mock.calls[0][0];
      expect(svg.split('class="info"').length - 1).toBe(1);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("folds free sensors that a meter already holds, and names the meter", async () => {
    const mock = mockHass();
    const snap = snapshot();
    snap.candidates[1] = { ...snap.candidates[1], contained_in: "sensor.server" };
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    const free = root(el).querySelector<HTMLElement>(".column.free")!;
    const top = [...free.querySelectorAll("ul.candidates:not(.contained-list) > li.candidate")].map((li) =>
      li.getAttribute("data-stat"),
    );
    expect(top).toEqual(["sensor.printer", "portal:import"]);
    const fold = free.querySelector<HTMLDetailsElement>("details.contained")!;
    expect(fold.open).toBe(false);
    expect(flat(fold.querySelector("summary")!)).toBe("Contained in meters 1");
    // Neutral: a subtracted input is no double count.
    expect(flat(fold)).toContain("already part of a meter in your energy settings");
    expect(flat(fold)).not.toContain("twice");
    const attic = fold.querySelector<HTMLElement>('li.candidate[data-stat="sensor.attic"]')!;
    expect(flat(attic.querySelector(".sub")!)).toBe("Part of Server & co");
    // It can still be added.
    expect(attic.querySelector("button")!.textContent!.trim()).toBe("Add");
    // The folded strip counts only the sensors that are not folded.
    el.setFreeCollapsed(true);
    await settle(el);
    expect(root(el).querySelector(".free-strip-count")!.textContent!.trim()).toBe("2");
    el.setFreeCollapsed(false);
    await settle(el);
    // Once the meter that holds it is gone from the draft, it is free like any other.
    el._change({ type: "remove", stat: "sensor.server" });
    await settle(el);
    const column = root(el).querySelector<HTMLElement>(".column.free")!;
    expect(column.querySelector("details.contained")).toBeNull();
    expect(column.querySelector('ul.candidates > li.candidate[data-stat="sensor.attic"]')).not.toBeNull();
  });

  it("names the holding meter in the assign, source and replace lists, last", async () => {
    const mock = mockHass();
    const snap = snapshot();
    snap.candidates[0] = { ...snap.candidates[0], contained_in: "sensor.server" };
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    const targets = () =>
      [...dialogEl(el).querySelectorAll<HTMLButtonElement>("button.target")].map((b) => [
        b.dataset.target,
        b.querySelector(".sub")?.textContent?.trim() ?? "",
      ]);
    // Assign: the printer is last, with its meter named, and can still be picked.
    el._dialog = { kind: "assign", role: "production" };
    await settle(el);
    expect(targets().map(([stat]) => stat)).toEqual(["sensor.attic", "portal:import", "sensor.printer"]);
    expect(targets().at(-1)![1]).toBe("Part of Server & co");
    expect(targets()[0][1]).toBe("");
    dialogEl(el).querySelector<HTMLButtonElement>('button.target[data-target="sensor.printer"]')!.click();
    await settle(el);
    expect(el._changes.at(-1)).toMatchObject({ type: "assign_source", role: "production", stat: "sensor.printer" });
    el._undoChange();
    await settle(el);
    // Replace another device: named and last.
    el._dialog = { kind: "replace", stat: "sensor.tv" };
    await settle(el);
    expect(targets().map(([stat]) => stat)).toEqual(["sensor.attic", "portal:import", "sensor.printer"]);
    expect(targets().at(-1)![1]).toContain("Part of Server & co");
    // Replace the meter that holds it: the documented rebuild, no note.
    el._dialog = { kind: "replace", stat: "sensor.server" };
    await settle(el);
    expect(targets().map(([stat]) => stat)).toEqual(["sensor.printer", "sensor.attic", "portal:import"]);
    expect(targets()[0][1]).not.toContain("Part of");
  });

  it("dismisses a safety-net hint for its hour or day only", async () => {
    const at = (hour: string) => grossOff({ hour, cause: "input", input: "sensor.plug_energy" });
    const h = at("2026-11-23T13:00:00+00:00");
    const day = (d: string): Hint => ({
      code: "solar_term_short",
      stat: "sensor.solar",
      kind: "electricity",
      data: { role: "production", entity_id: "sensor.solar_energy", day: d, term_kwh: 3, source_kwh: 5 },
    });
    const mock = grossMock([h, day("2026-11-22")]);
    mock.responses["energy_flow_mapper/dismiss_hint"] = (msg: Record<string, unknown>) => ({
      dismissed: [Object.fromEntries(Object.entries(msg).filter(([key]) => key !== "type"))],
    });
    mock.responses["energy_flow_mapper/clear_suggestions"] = { ignored: [] };
    const el = await mount(mock);
    const line = hintLine(await openServer(el), "gross_off");
    // Its button says it hides this event only.
    const dismiss = [...line.querySelectorAll("button")].find((b) => b.textContent!.includes("Dismiss"))!;
    expect(dismiss.title).toBe("Hide this hint for this event only. A new one shows again.");
    dismiss.click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/dismiss_hint")).toEqual({
      type: "energy_flow_mapper/dismiss_hint",
      code: "gross_off",
      kind: "electricity",
      stat: "sensor.server",
      hour: "2026-11-23T13:00:00+00:00",
    });
    expect(node(el, "sensor.server").querySelector(".hint-mark")).toBeNull();
    // A new step three hours later shows again.
    const h3 = at("2026-11-23T16:00:00+00:00");
    expect(el._isDismissed(h)).toBe(true);
    expect(el._isDismissed(h3)).toBe(false);
    el._snapshot = { ...el._snapshot!, hints: [h3, day("2026-11-22")] };
    await settle(el);
    expect(node(el, "sensor.server").querySelector(".hint-mark")).not.toBeNull();

    // A day of the solar term: D is hidden, D+1 shows.
    el._dismissed = [
      { code: "solar_term_short", kind: "electricity", stat: "sensor.solar", role: "production", day: "2026-11-22" },
    ];
    expect(el._isDismissed(day("2026-11-22"))).toBe(true);
    expect(el._isDismissed(day("2026-11-23"))).toBe(false);
    // Other hints keep their dismissal for good.
    expect(
      el._isDismissed({ code: "power_available", stat: "sensor.tv", kind: "electricity", data: { entity_id: "x" } }),
    ).toBe(false);
    el._dismissed = [];
    await settle(el);
    root(el).querySelector<HTMLButtonElement>('.block.source[data-role="production"]')!.click();
    await settle(el);
    dialogButton(el, "Dismiss")!.click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/dismiss_hint")).toEqual({
      type: "energy_flow_mapper/dismiss_hint",
      code: "solar_term_short",
      kind: "electricity",
      stat: "sensor.solar",
      role: "production",
      day: "2026-11-22",
    });
    // "Show ignored suggestions again" still brings them back.
    el._dialog = null;
    await settle(el);
    buttonWith(el, "Show ignored suggestions again").click();
    await settle(el);
    expect(root(el).querySelector('.block.source[data-role="production"] .hint-mark')).not.toBeNull();
  });

  it("offers no dismiss for a safety-net hint without its event, and sends none", async () => {
    // Without its hour the backend would not keep the dismissal: the click would do nothing.
    const hint = grossOff({ cause: "input", input: "sensor.plug_energy" });
    delete hint.data.hour;
    const mock = grossMock([hint]);
    const el = await mount(mock);
    const line = hintLine(await openServer(el), "gross_off");
    expect(buttons(line)).not.toContain("Dismiss");
    await el._dismissHint(hint);
    expect(lastCall(mock, "energy_flow_mapper/dismiss_hint")).toBeUndefined();
  });

  it("gives a battery's way forward when a counter-built gross meter goes below 0", async () => {
    const el = await mount(grossMock([]));
    const text = el._hintText(grossOff({ method: "em", change_kwh: -1, power_kwh: 1 }));
    expect(text).toContain("A gross meter cannot count a battery that feeds in");
    expect(text).toContain("put the circuit’s own meter back with ⋮ → “Replace with …”");
  });
});

describe("rest devices", () => {
  const REST = "sensor.server_untracked";

  function dialogEl(el: EnergyFlowMapperPanel): HTMLDialogElement {
    return root(el).querySelector("dialog")!;
  }

  function dialogButton(el: EnergyFlowMapperPanel, label: string): HTMLButtonElement {
    const button = [...dialogEl(el).querySelectorAll("button")].find((b) => b.textContent!.includes(label));
    if (!button) {
      throw new Error(`No dialog button "${label}"`);
    }
    return button;
  }

  function dialogText(el: EnergyFlowMapperPanel): string {
    return dialogEl(el).textContent!.replace(/\s+/g, " ");
  }

  function untrackedBlock(el: EnergyFlowMapperPanel, parent: string): HTMLElement | null {
    return root(el).querySelector<HTMLElement>(`.block.untracked[data-parent="${parent}"]`);
  }

  /** The server's rest device, saved: in the settings and recorded. */
  function savedRest(rate: string | null = null): Mock {
    const mock = mockHass();
    const snap = snapshot();
    snap.prefs.device_consumption.push({
      stat_consumption: REST,
      ...(rate ? { stat_rate: rate } : {}),
      included_in_stat: "sensor.server",
    });
    snap.stats[REST] = info(REST, "Server untracked", { stat_type: "template", created_helper: true });
    snap.rest = { [REST]: { parent: "sensor.server", power: rate, problem: null }, removed_outside: [] };
    mock.responses["energy_flow_mapper/get"] = snap;
    return mock;
  }

  it("untracked block menu offers creating a device", async () => {
    const el = await mount(mockHass());
    const block = untrackedBlock(el, "sensor.server")!;
    expect(block.getAttribute("role")).toBe("button");
    expect(block.getAttribute("tabindex")).toBe("0");
    block.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await settle(el);
    expect(el._dialog).toEqual({ kind: "untracked", parent: "sensor.server" });
    const create = dialogButton(el, "Create as a device");
    expect(create.disabled).toBe(false);
    create.click();
    await settle(el);
    expect(el._dialog).toMatchObject({ kind: "rest", parent: "sensor.server" });
    expect(dialogEl(el).querySelector<HTMLInputElement>('input[type="text"]')!.value).toBe("Server & co untracked");
    // A click opens it too; so does Space.
    el._dialog = null;
    await settle(el);
    untrackedBlock(el, "sensor.server")!.click();
    await settle(el);
    expect(el._dialog).toEqual({ kind: "untracked", parent: "sensor.server" });
    el._dialog = null;
    await settle(el);
    untrackedBlock(el, "sensor.server")!.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    await settle(el);
    expect(el._dialog).toEqual({ kind: "untracked", parent: "sensor.server" });
    // The device's own menu has the entry as well; a device without children has none.
    el._dialog = { kind: "actions", stat: "sensor.server" };
    await settle(el);
    expect(dialogButton(el, "Track as a device").disabled).toBe(false);
    el._dialog = { kind: "actions", stat: "sensor.tv" };
    await settle(el);
    expect(dialogText(el)).not.toContain("Track as a device");
  });

  it("a rest device names the devices without a value beside it", async () => {
    const mock = savedRest("sensor.server_untracked_power");
    mock.hass.states["sensor.server_untracked_power"] = entity("sensor.server_untracked_power", "40");
    const el = await mount(mock);
    const sub = () => node(el, REST).querySelector(".sub")!;
    expect(sub().textContent).toContain("40 W");
    expect(sub().textContent).not.toContain("without");
    mock.hass.states["sensor.sonos_power"] = entity("sensor.sonos_power", "unavailable");
    el.hass = { ...mock.hass, states: { ...mock.hass.states } };
    await settle(el);
    expect(sub().textContent).toContain("40 W · without Sonos amp");
    expect(sub().getAttribute("title")).toBe("No value: Sonos amp");
    // Another device's block names nobody.
    expect(node(el, "sensor.server").querySelector(".sub")!.textContent).not.toContain("without");
  });

  it("the create dialog names children without a value and still creates", async () => {
    const mock = mockHass();
    mock.hass.states["sensor.sonos"] = entity("sensor.sonos", "unavailable");
    const el = await mount(mock);
    el._dialog = { kind: "rest", parent: "sensor.server" };
    el._renameValue = "Rest";
    await settle(el);
    expect(dialogEl(el).querySelector(".rest-missing")!.textContent).toContain("No value right now: Sonos amp.");
    expect(dialogButton(el, "Create").disabled).toBe(false);
    mock.hass.states["sensor.sonos"] = entity("sensor.sonos", "4.2");
    el.hass = { ...mock.hass, states: { ...mock.hass.states } };
    await settle(el);
    expect(dialogEl(el).querySelector(".rest-missing")).toBeNull();
  });

  it("creates a rest device into the draft", async () => {
    const mock = mockHass();
    mock.responses["energy_flow_mapper/create_rest_device"] = () => {
      // The backend records it right away; the settings get it only on save.
      const snap = snapshot();
      snap.rest = { removed_outside: [REST] };
      mock.responses["energy_flow_mapper/get"] = snap;
      return { entity_id: REST, stat_rate: "sensor.server_untracked_power" };
    };
    const el = await mount(mock);
    el._dialog = { kind: "actions", stat: "sensor.server" };
    await settle(el);
    dialogButton(el, "Track as a device").click();
    await settle(el);
    // Every meter it counts is checked for daily resets, as for a sum: the parent too.
    expect(lastCall(mock, "energy_flow_mapper/daily_check")).toMatchObject({
      stats: ["sensor.server", "sensor.sonos"],
      power: { "sensor.server": "sensor.server_power", "sensor.sonos": "sensor.sonos_power" },
    });
    expect(dialogText(el)).toContain("Sonos amp");
    expect(dialogText(el)).toContain("Server & co untracked power");
    dialogButton(el, "Create").click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/create_rest_device")).toEqual({
      type: "energy_flow_mapper/create_rest_device",
      parent: "sensor.server",
      name: "Server & co untracked",
      power_name: "Server & co untracked power",
    });
    expect(el._dialog).toBeNull();
    expect(el._changes).toEqual([
      { type: "add", stat: REST, parent: "sensor.server", stat_rate: "sensor.server_untracked_power" },
    ]);
    expect(el._selected).toBe(REST);
    expect(text(el)).toContain("“Server & co untracked” created");
    // The rest device is marked; its parent's untracked block is gone.
    expect(node(el, REST).querySelector(".rest-mark")).not.toBeNull();
    expect(untrackedBlock(el, "sensor.server")).toBeNull();
    // One rest per parent: the entry now says why not.
    el._dialog = { kind: "actions", stat: "sensor.server" };
    await settle(el);
    expect(dialogButton(el, "Track as a device").disabled).toBe(true);
    expect(dialogText(el)).toContain("already has a device for its untracked consumption");
    el._dialog = null;
    // One undo takes it back; the untracked block returns.
    el._undoChange();
    await settle(el);
    expect(el._changes).toEqual([]);
    expect(untrackedBlock(el, "sensor.server")).not.toBeNull();
  });

  it("creates the rest device of Home at the top level", async () => {
    const mock = mockHass();
    mock.responses["energy_flow_mapper/create_rest_device"] = () => {
      const snap = snapshot();
      snap.rest = { removed_outside: ["sensor.home_untracked"] };
      mock.responses["energy_flow_mapper/get"] = snap;
      return { entity_id: "sensor.home_untracked", stat_rate: null };
    };
    const el = await mount(mock);
    // Home has no untracked block without a home value; its own block opens the menu.
    expect(untrackedBlock(el, "home")).toBeNull();
    const home = root(el).querySelector<HTMLElement>(".block.home")!;
    expect(home.getAttribute("role")).toBe("button");
    home.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await settle(el);
    expect(el._dialog).toEqual({ kind: "untracked", parent: "home" });
    dialogButton(el, "Create as a device").click();
    await settle(el);
    expect(dialogEl(el).querySelector<HTMLInputElement>('input[type="text"]')!.value).toBe("Home untracked");
    // Home has power only from a home meter.
    expect(dialogText(el)).toContain("No power");
    dialogButton(el, "Create").click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/create_rest_device")).toMatchObject({
      parent: "home",
      name: "Home untracked",
      power_name: "Home untracked power",
    });
    expect(el._changes).toEqual([{ type: "add", stat: "sensor.home_untracked", parent: null }]);
    expect(node(el, "sensor.home_untracked").querySelector(".rest-mark")).not.toBeNull();
    // Home's menu now says why not a second one.
    home.click();
    await settle(el);
    expect(dialogButton(el, "Create as a device").disabled).toBe(true);
  });

  it("names what the rest subtracts in one sentence", async () => {
    const el = await mount(mockHass());
    el._dialog = { kind: "rest", parent: "sensor.server" };
    el._renameValue = "Server & co untracked";
    await settle(el);
    // No list of its own (it looked like a heading): the names end the sentence.
    expect(dialogEl(el).querySelector(".rest-children")).toBeNull();
    const sentence = dialogEl(el).querySelector<HTMLElement>(".rest-text")!;
    expect(sentence.textContent!.replace(/\s+/g, " ")).toContain(": Server & co minus Sonos amp.");
    el._dialog = { kind: "rest", parent: "home" };
    await settle(el);
    expect(dialogEl(el).querySelector(".rest-text")!.textContent).toContain(
      "the home consumption minus Server & co, TV.",
    );
    // The same sentence in every language.
    for (const [language, minus] of [["de", "minus"], ["fr", "moins"], ["it", "meno"]]) {
      const other = await mount(mockHass(language));
      other._dialog = { kind: "rest", parent: "sensor.server" };
      other._renameValue = "x";
      await settle(other);
      expect(dialogEl(other).querySelector(".rest-text")!.textContent).toContain(`Server & co ${minus} Sonos amp.`);
    }
  });

  it("refuses with the reason", async () => {
    // A child that resets daily (known from the last load): the entry says so.
    const mock = mockHass();
    const snap = snapshot();
    snap.stats["sensor.sonos"] = info("sensor.sonos", "Sonos amp", { daily_reset: true });
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    el._dialog = { kind: "actions", stat: "sensor.server" };
    await settle(el);
    expect(dialogButton(el, "Track as a device").disabled).toBe(true);
    expect(dialogText(el)).toContain("resets its counter every day");
    untrackedBlock(el, "sensor.server")!.click();
    await settle(el);
    expect(dialogButton(el, "Create as a device").disabled).toBe(true);
    expect(dialogText(el)).toContain("every day: Sonos amp (sensor.sonos).");
    // Also what to do when the device has no total.
    expect(dialogText(el)).toContain("create a “Utility Meter” helper for it with “No cycle”");

    // The parent's own meter resetting every day is refused as well.
    const parentDaily = mockHass();
    const parentSnap = snapshot();
    parentSnap.stats["sensor.server"] = info("sensor.server", "Server & co", { daily_reset: true });
    parentDaily.responses["energy_flow_mapper/get"] = parentSnap;
    localStorage.clear();
    const elParent = await mount(parentDaily);
    elParent._dialog = { kind: "actions", stat: "sensor.server" };
    await settle(elParent);
    expect(dialogButton(elParent, "Track as a device").disabled).toBe(true);
    expect(dialogText(elParent)).toContain("every day: Server & co (sensor.server).");

    // Found by the check in the dialog: Create is disabled with the reason.
    const checked = mockHass();
    checked.responses["energy_flow_mapper/daily_check"] = (msg: { stats: string[] }) => ({
      unknown: false,
      evidence: Object.fromEntries(
        msg.stats.map((stat) => [
          stat,
          { periodic: true, certain: true, reason: "drops", drops: [], went_negative: false, series: [] },
        ]),
      ),
    });
    // A new panel, without the draft the last one kept.
    localStorage.clear();
    const el2 = await mount(checked);
    el2._dialog = { kind: "actions", stat: "sensor.server" };
    await settle(el2);
    dialogButton(el2, "Track as a device").click();
    await settle(el2);
    expect(dialogButton(el2, "Create").disabled).toBe(true);
    expect(dialogText(el2)).toContain("resets its counter every day");
    expect(dialogText(el2)).toContain("Sonos amp:");

    // The backend refuses: the dialog stays with its reason.
    const refused = mockHass();
    refused.responses["energy_flow_mapper/create_rest_device"] = {
      translation_key: "rest_inputs_unavailable",
      translation_placeholders: { meters: "Server & co" },
      message: "no value",
    };
    // A new panel, without the draft the last one kept.
    localStorage.clear();
    const el3 = await mount(refused);
    el3._dialog = { kind: "actions", stat: "sensor.server" };
    await settle(el3);
    dialogButton(el3, "Track as a device").click();
    await settle(el3);
    dialogButton(el3, "Create").click();
    await settle(el3);
    expect(el3._dialog).toMatchObject({ kind: "rest", parent: "sensor.server" });
    expect(dialogText(el3)).toContain("No value of Server & co, now or from before");
    expect(el3._changes).toEqual([]);
  });

  it("rest block is marked and cannot take drops", async () => {
    const mock = savedRest();
    const el = await mount(mock);
    const rest = node(el, REST);
    // Marked also while "mark helpers" is off, and not draggable.
    expect(el._typeMarks).toBe(false);
    expect(rest.querySelector(".rest-mark")).not.toBeNull();
    expect(rest.getAttribute("draggable")).not.toBe("true");
    expect(untrackedBlock(el, "sensor.server")).toBeNull();
    // Nothing can be dropped on it: a device, or a free sensor.
    drag(node(el, "sensor.tv"), rest);
    await settle(el);
    expect(el._changes).toEqual([]);
    // While something is dragged: a device, a free sensor or a solar.
    el._dragged = { kind: "device", stat: "sensor.tv" };
    expect(el._canDrop(REST)).toBe(false);
    expect(el._canDrop("sensor.sonos")).toBe(true);
    el._dragged = { kind: "candidate", stat: "sensor.printer" };
    expect(el._canDrop(REST)).toBe(false);
    expect(el._canDrop("sensor.sonos")).toBe(true);
    el._dragged = null;
    // Nor is it a target of "Move".
    el._dialog = { kind: "move", stat: "sensor.tv" };
    await settle(el);
    expect(dialogEl(el).querySelector(`button.target[data-target="${REST}"]`)).toBeNull();
    // Its menu: show the sensor, remove; no move, rename or sum.
    el._dialog = { kind: "actions", stat: REST };
    await settle(el);
    const labels = [...dialogEl(el).querySelectorAll("button")].map((b) => b.textContent!.trim());
    expect(labels).toContain("Show sensor");
    expect(labels).not.toContain("Move");
    expect(labels).not.toContain("Create sum meter");
    const shown = vi.fn();
    el.addEventListener("hass-more-info", shown);
    dialogButton(el, "Show sensor").click();
    await settle(el);
    expect((shown.mock.calls[0][0] as CustomEvent).detail).toEqual({ entityId: REST });
    el._dialog = { kind: "actions", stat: REST };
    await settle(el);
    dialogButton(el, "Remove").click();
    await settle(el);
    expect(el._changes).toEqual([{ type: "remove", stat: REST }]);
    // Removed in the draft: the untracked block is back.
    expect(untrackedBlock(el, "sensor.server")).not.toBeNull();
  });

  it("offers adding power", async () => {
    const mock = savedRest();
    mock.responses["energy_flow_mapper/add_rest_power"] = { stat_rate: "sensor.server_untracked_power" };
    const el = await mount(mock);
    el._dialog = { kind: "actions", stat: REST };
    await settle(el);
    dialogButton(el, "Add power").click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/add_rest_power")).toEqual({
      type: "energy_flow_mapper/add_rest_power",
      stat: REST,
      name: "Server untracked power",
    });
    expect(el._changes).toEqual([{ type: "set_rate", stat: REST, stat_rate: "sensor.server_untracked_power" }]);
    // With power, no second offer.
    el._dialog = { kind: "actions", stat: REST };
    await settle(el);
    expect(dialogText(el)).not.toContain("Add power");

    // Not while a child has no power sensor.
    const without = savedRest();
    const snap = without.responses["energy_flow_mapper/get"] as Snapshot;
    delete snap.prefs.device_consumption[1].stat_rate;
    // A new panel, without the draft the last one kept.
    localStorage.clear();
    const el2 = await mount(without);
    el2._dialog = { kind: "actions", stat: REST };
    await settle(el2);
    expect(dialogText(el2)).not.toContain("Add power");

    // A refusal is shown, nothing changes.
    const refused = savedRest();
    refused.responses["energy_flow_mapper/add_rest_power"] = { translation_key: "rest_unknown", message: "no" };
    // A new panel, without the draft the last one kept.
    localStorage.clear();
    const el3 = await mount(refused);
    el3._dialog = { kind: "actions", stat: REST };
    await settle(el3);
    dialogButton(el3, "Add power").click();
    await settle(el3);
    expect(el3._changes).toEqual([]);
    expect(text(el3)).toContain("This is not a rest device made by Energy Flow Mapper");
  });

  it("keeps rest devices out of sums", async () => {
    const mock = savedRest();
    const snap = mock.responses["energy_flow_mapper/get"] as Snapshot;
    snap.groups = {
      electricity: [{ id: "g1", name: "Media", parent: "sensor.server", group: null, members: ["sensor.sonos", REST] }],
    };
    const el = await mount(mock);
    // A group's sum leaves its rest device out.
    el._openSum({ group: "g1" });
    await settle(el);
    const members = () => [...dialogEl(el).querySelectorAll<HTMLElement>(".sum-member")].map((m) => m.dataset.stat);
    expect(members()).toEqual(["sensor.sonos"]);
    // A free sum does not offer it.
    el._openSum({ origin: "sensor.tv" });
    await settle(el);
    dialogButton(el, "Add sensor").click();
    await settle(el);
    const offered = [...dialogEl(el).querySelectorAll<HTMLElement>("button.target")].map((b) => b.dataset.target);
    expect(offered).toContain("sensor.sonos");
    expect(offered).not.toContain(REST);
  });

  it("does not move a rest device with a group or put a solar on it", async () => {
    const mock = savedRest();
    const snap = mock.responses["energy_flow_mapper/get"] as Snapshot;
    snap.prefs.energy_sources.push({ type: "solar", stat_energy_from: "sensor.solar" });
    snap.stats["sensor.solar"] = info("sensor.solar", "Roof solar");
    snap.groups = {
      electricity: [
        { id: "g1", name: "Media", parent: "sensor.server", group: null, members: ["sensor.sonos", REST] },
        { id: "g2", name: "Audio", parent: "sensor.server", group: null, members: ["sensor.sonos"] },
      ],
    };
    // Only one group may hold the Sonos; g2 stands for a group without a rest.
    snap.groups.electricity![0].members = [REST];
    const el = await mount(mock);
    // A group with a rest device stays at the rest's parent.
    el._dragged = { kind: "group", stat: "group:g1" };
    expect(el._canDrop("sensor.tv")).toBe(false);
    expect(el._canDrop("__home__")).toBe(false);
    el._dragged = { kind: "group", stat: "group:g2" };
    expect(el._canDrop("sensor.tv")).toBe(true);
    // A rest device joins no group.
    el._toggleMulti(REST);
    expect(el._multi.size).toBe(0);
    // No solar feeds into a rest device: not by drag, the picker or the setup.
    el._dragged = { kind: "solar", stat: "sensor.solar" };
    expect(el._canDrop(REST)).toBe(false);
    expect(el._canDrop("sensor.tv")).toBe(true);
    el._dragged = null;
    expect(el._solarDrop("sensor.solar", REST)).toBeNull();
    el._dialog = { kind: "solar_pick", solar: "sensor.solar" };
    await settle(el);
    const choices = [...dialogEl(el).querySelectorAll("button.solar-choice")].map((b) => b.textContent!.trim());
    expect(choices).toContain("TV");
    expect(choices).not.toContain("Server untracked");
    const offers = (stat: string) =>
      (el as unknown as { _offersSolarSetup(stat: string): boolean })._offersSolarSetup(stat);
    expect(offers(REST)).toBe(false);
    expect(offers("sensor.tv")).toBe(true);
  });

  it("no rest entries on water", async () => {
    const mock = mockHass();
    const snap = snapshot();
    snap.prefs.energy_sources.push({ type: "water", stat_energy_from: "sensor.water_main" });
    snap.prefs.device_consumption_water = [
      { stat_consumption: "sensor.house_water", stat_rate: "sensor.house_flow" },
      { stat_consumption: "sensor.shower", stat_rate: "sensor.shower_flow", included_in_stat: "sensor.house_water" },
    ];
    const water = { unit: "m³", device_class: "water" };
    snap.stats["sensor.water_main"] = info("sensor.water_main", "Water main", water);
    snap.stats["sensor.house_water"] = info("sensor.house_water", "House water", water);
    snap.stats["sensor.shower"] = info("sensor.shower", "Shower", water);
    mock.responses["energy_flow_mapper/get"] = snap;
    mock.hass.states["sensor.house_flow"] = entity("sensor.house_flow", "0.5", "m³/h");
    mock.hass.states["sensor.shower_flow"] = entity("sensor.shower_flow", "6", "L/min");
    const el = await mount(mock);
    el.setTab("water");
    await settle(el);
    const block = untrackedBlock(el, "sensor.house_water")!;
    expect(block).not.toBeNull();
    expect(block.getAttribute("role")).toBeNull();
    block.click();
    await settle(el);
    expect(el._dialog).toBeNull();
    el._dialog = { kind: "actions", stat: "sensor.house_water" };
    await settle(el);
    expect(dialogText(el)).not.toContain("Track as a device");
  });

  it("stale rest is removed in the draft and named on save", async () => {
    const mock = savedRest();
    const el = await mount(mock);
    // The parent keeps no other child: the rest device has nothing left to count.
    el._change({ type: "remove", stat: "sensor.sonos" });
    await settle(el);
    await el._openConfirm();
    await settle(el);
    const removed: Change[] = [
      { type: "remove", stat: "sensor.sonos" },
      { type: "remove", stat: REST },
    ];
    // Checked together with the draft and named in the confirmation.
    expect(lastCall(mock, "energy_flow_mapper/validate")!.changes).toEqual(removed);
    expect(dialogText(el)).toContain("“Server untracked” is no longer needed: it is removed and its helpers are deleted.");
    // Not a step of the draft: cancelled, nothing changed.
    dialogButton(el, "Cancel").click();
    await settle(el);
    expect(el._changes).toEqual([{ type: "remove", stat: "sensor.sonos" }]);
    expect(node(el, REST)).not.toBeNull();
    // Saved with the user's change.
    await el._openConfirm();
    await settle(el);
    dialogButton(el, "Save").click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/save")!.changes).toEqual(removed);

    // The parent removed: in the draft the rest device moves up with the other
    // children, but it was the parent's rest, so it goes as well.
    localStorage.clear();
    const parentGone = savedRest();
    const el2 = await mount(parentGone);
    el2._change({ type: "remove", stat: "sensor.server" });
    await settle(el2);
    await el2._openConfirm();
    await settle(el2);
    expect(lastCall(parentGone, "energy_flow_mapper/validate")!.changes).toEqual([
      { type: "remove", stat: "sensor.server" },
      { type: "remove", stat: REST },
    ]);

    // A rest device that still has something to count stays.
    localStorage.clear();
    const kept = savedRest();
    const el3 = await mount(kept);
    el3._change({ type: "rename", stat: "sensor.tv", name: "Telly" });
    await settle(el3);
    await el3._openConfirm();
    await settle(el3);
    expect(lastCall(kept, "energy_flow_mapper/validate")!.changes).toEqual([
      { type: "rename", stat: "sensor.tv", name: "Telly" },
    ]);
    expect(dialogText(el3)).not.toContain("no longer needed");
  });

  it("power removed when a child without power is added", async () => {
    const POWER = "sensor.server_untracked_power";
    const mock = savedRest(POWER);
    const el = await mount(mock);
    el._change({ type: "add", stat: "sensor.attic", parent: "sensor.server" });
    await settle(el);
    await el._openConfirm();
    await settle(el);
    const changes: Change[] = [
      { type: "add", stat: "sensor.attic", parent: "sensor.server" },
      { type: "set_rate", stat: REST, stat_rate: null },
    ];
    expect(lastCall(mock, "energy_flow_mapper/validate")!.changes).toEqual(changes);
    expect(dialogText(el)).toContain(
      "“Server untracked” can no longer calculate its power, because Server & co or a device below it has no power sensor: its power sensor is removed and the power helper deleted.",
    );
    dialogButton(el, "Save").click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/save")!.changes).toEqual(changes);

    // A child with a power sensor keeps the rest device's power.
    localStorage.clear();
    const kept = savedRest(POWER);
    const el2 = await mount(kept);
    el2._change({ type: "add", stat: "sensor.printer", parent: "sensor.server", stat_rate: "sensor.printer_power" });
    await settle(el2);
    await el2._openConfirm();
    await settle(el2);
    expect(lastCall(kept, "energy_flow_mapper/validate")!.changes).toHaveLength(1);
    expect(dialogText(el2)).not.toContain("can no longer calculate its power");
  });

  it("hint for a rest removed outside deletes its helpers", async () => {
    const OLD = "sensor.kitchen_untracked";
    const removedOutside = (): Snapshot => {
      const snap = snapshot();
      snap.stats[OLD] = info(OLD, "Kitchen untracked", { stat_type: "template", created_helper: true });
      snap.rest = { removed_outside: [OLD] };
      return snap;
    };
    const mock = mockHass();
    mock.responses["energy_flow_mapper/get"] = removedOutside();
    mock.responses["energy_flow_mapper/delete_rest_helpers"] = () => {
      mock.responses["energy_flow_mapper/get"] = snapshot();
      return null;
    };
    const el = await mount(mock);
    const home = () => root(el).querySelector<HTMLElement>(".block.home")!;
    expect(home().querySelector(".hint-mark")).not.toBeNull();
    home().click();
    await settle(el);
    expect(dialogText(el)).toContain("“Kitchen untracked” is no longer in the energy settings. Delete its helpers?");
    dialogButton(el, "Delete helpers").click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/delete_rest_helpers")).toEqual({
      type: "energy_flow_mapper/delete_rest_helpers",
      stat: OLD,
    });
    expect(text(el)).toContain("The helpers of “Kitchen untracked” are deleted.");
    expect(el._dialog).toBeNull();
    expect(home().querySelector(".hint-mark")).toBeNull();

    // A rest device this draft adds is recorded but not saved yet: no hint (R7).
    localStorage.clear();
    const drafted = mockHass();
    drafted.responses["energy_flow_mapper/get"] = removedOutside();
    const el2 = await mount(drafted);
    el2._change({ type: "add", stat: OLD, parent: "sensor.server" });
    await settle(el2);
    expect(el2._hintsFor("home")).toEqual([]);
    expect(node(el2, OLD).querySelector(".rest-mark")).not.toBeNull();

    // Never saved (another browser's draft may hold it): no hint either.
    localStorage.clear();
    const other = mockHass();
    const otherSnap = removedOutside();
    otherSnap.rest = { removed_outside: [OLD], unsaved: [OLD] };
    other.responses["energy_flow_mapper/get"] = otherSnap;
    const elOther = await mount(other);
    expect(elOther._hintsFor("home")).toEqual([]);

    // Refused: the reason is shown, the hint stays.
    localStorage.clear();
    const refused = mockHass();
    refused.responses["energy_flow_mapper/get"] = removedOutside();
    refused.responses["energy_flow_mapper/delete_rest_helpers"] = { translation_key: "rest_not_removed", message: "no" };
    const el3 = await mount(refused);
    root(el3).querySelector<HTMLElement>(".block.home")!.click();
    await settle(el3);
    dialogButton(el3, "Delete helpers").click();
    await settle(el3);
    expect(text(el3)).toContain("This rest device is still in the energy settings");
    expect(el3._hintsFor("home").map((h) => h.code)).toEqual(["rest_removed_outside"]);
  });

  it("shows the problems of a rest device and retries a failed update", async () => {
    const mock = savedRest();
    const snap = mock.responses["energy_flow_mapper/get"] as Snapshot;
    snap.rest![REST] = { parent: "sensor.server", power: null, problem: "pending" };
    mock.responses["energy_flow_mapper/save"] = { hash: "hash-2", backup_id: "b2", rest_failed: [REST] };
    mock.responses["energy_flow_mapper/retry_rest_sync"] = { rest_failed: [] };
    const el = await mount(mock);
    expect(node(el, REST).querySelector(".hint-mark")).not.toBeNull();
    node(el, REST).click();
    await settle(el);
    expect(text(el)).toContain("“Server untracked” waits for a value of a meter it cannot do without before it counts again.");
    // Every problem has its text.
    for (const [problem, words] of [
      ["not_counting", "Server & co already has another device for its untracked consumption"],
      ["no_parent", "is no longer in the energy settings"],
      ["no_children", "Nothing is included below Server & co any more"],
      ["no_home", "home consumption is not known"],
      ["external", "external statistic"],
      ["daily", "resets its counter every day"],
      ["id_taken", "another entity has its entity ID now"],
    ]) {
      snap.rest![REST] = { parent: "sensor.server", power: null, problem };
      el._snapshot = structuredClone(snap);
      await settle(el);
      expect(el._hintText(el._hintsFor(REST)[0])).toContain(words);
    }
    // A save whose rest update failed: a toast, and a hint with Retry.
    el._change({ type: "rename", stat: "sensor.tv", name: "Telly" });
    await settle(el);
    await el._openConfirm();
    await settle(el);
    dialogButton(el, "Save").click();
    await settle(el);
    expect(text(el)).toContain("“Server untracked” could not be updated");
    const failed = el._hintsFor(REST).find((h) => h.code === "rest_sync_failed")!;
    expect(el._hintText(failed)).toContain("“Server untracked” could not be updated");
    node(el, REST).click();
    await settle(el);
    buttonWith(el, "Retry").click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/retry_rest_sync")).toEqual({ type: "energy_flow_mapper/retry_rest_sync" });
    expect(el._hintsFor(REST).some((h) => h.code === "rest_sync_failed")).toBe(false);
    expect(text(el)).toContain("Rest devices updated.");
    // A restore reports it the same way; a missing list is no failure.
    mock.responses["energy_flow_mapper/restore"] = { hash: "hash-3", backup_id: "b3", rest_failed: [REST] };
    await el._restore({ id: "b1", created: "2026-12-01T10:00:00+00:00", summary: {} } as BackupEntry);
    await settle(el);
    expect(el._hintsFor(REST).some((h) => h.code === "rest_sync_failed")).toBe(true);
    mock.responses["energy_flow_mapper/restore"] = { hash: "hash-4", backup_id: "b4" };
    await el._restore({ id: "b1", created: "2026-12-01T10:00:00+00:00", summary: {} } as BackupEntry);
    await settle(el);
    expect(el._hintsFor(REST).some((h) => h.code === "rest_sync_failed")).toBe(false);
  });

  it("keeps the rest device of a replaced meter", async () => {
    const mock = savedRest();
    const el = await mount(mock);
    // The new meter takes the old one's children, the rest device included.
    el._replace("sensor.server", "sensor.printer", "sensor.printer_power");
    await settle(el);
    expect(el.draft.find((d) => d.stat_consumption === REST)!.included_in_stat).toBe("sensor.printer");
    await el._openConfirm();
    await settle(el);
    const sent = lastCall(mock, "energy_flow_mapper/validate")!.changes as Change[];
    expect(sent).toEqual(el._changes);
    expect(sent).not.toContainEqual({ type: "remove", stat: REST });
    expect(dialogText(el)).not.toContain("no longer needed");

    // A rest device added in this draft, then its parent replaced.
    localStorage.clear();
    const fresh = mockHass();
    const snap = snapshot();
    snap.stats[REST] = info(REST, "Server untracked", { stat_type: "template", created_helper: true });
    snap.rest = { removed_outside: [REST] };
    fresh.responses["energy_flow_mapper/get"] = snap;
    const el2 = await mount(fresh);
    el2._change({ type: "add", stat: REST, parent: "sensor.server" });
    await settle(el2);
    el2._replace("sensor.server", "sensor.printer", "sensor.printer_power");
    await settle(el2);
    await el2._openConfirm();
    await settle(el2);
    expect(lastCall(fresh, "energy_flow_mapper/validate")!.changes).not.toContainEqual({ type: "remove", stat: REST });
  });

  it("names why the rest device of Home loses its power", async () => {
    const HOME_REST = "sensor.home_untracked";
    const mock = mockHass();
    const snap = snapshot();
    snap.prefs.energy_sources.push({ type: "home", stat_energy_to: "sensor.main", stat_rate: "sensor.main_power" });
    snap.prefs.device_consumption[2].stat_rate = "sensor.tv_power";
    snap.prefs.device_consumption.push({ stat_consumption: HOME_REST, stat_rate: "sensor.home_untracked_power" });
    snap.stats["sensor.main"] = info("sensor.main", "Main meter");
    snap.stats[HOME_REST] = info(HOME_REST, "Home untracked", { stat_type: "template", created_helper: true });
    snap.rest = { [HOME_REST]: { parent: "home", power: "sensor.home_untracked_power", problem: null }, removed_outside: [] };
    mock.responses["energy_flow_mapper/get"] = snap;
    const el = await mount(mock);
    // A new top-level device without a power sensor.
    el._change({ type: "add", stat: "sensor.attic" });
    await settle(el);
    await el._openConfirm();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/validate")!.changes).toContainEqual({
      type: "set_rate",
      stat: HOME_REST,
      stat_rate: null,
    });
    expect(dialogText(el)).toContain(
      "“Home untracked” can no longer calculate its power, because that needs a home meter with a power sensor and a power sensor on every top-level device: its power sensor is removed and the power helper deleted.",
    );
  });

  it("hints at a power the saved settings can no longer calculate", async () => {
    // Changed outside the panel: the Sonos lost its power sensor, the rest kept its power.
    const mock = savedRest("sensor.server_untracked_power");
    const snap = mock.responses["energy_flow_mapper/get"] as Snapshot;
    delete snap.prefs.device_consumption[1].stat_rate;
    const el = await mount(mock);
    const power = () => el._hintsFor(REST).filter((h) => h.code === "rest_power_lost");
    expect(power()).toHaveLength(1);
    expect(el._hintText(power()[0])).toBe(
      "“Server untracked” cannot calculate its power any more, because Server & co or a device below it has no power sensor. The next save in the panel removes its power sensor and deletes the power helper.",
    );
    expect(node(el, REST).querySelector(".hint-mark")).not.toBeNull();
    // Fixed in the draft (the Sonos gets its power back): the hint goes.
    el._change({ type: "set_rate", stat: "sensor.sonos", stat_rate: "sensor.sonos_power" });
    await settle(el);
    expect(power()).toEqual([]);
    // Settings that can calculate it have no hint.
    localStorage.clear();
    const fine = await mount(savedRest("sensor.server_untracked_power"));
    expect(fine._hintsFor(REST).filter((h) => h.code === "rest_power_lost")).toEqual([]);
  });

  it("gives no power hint for a rest device that lost its purpose", async () => {
    // Changed outside the panel: the Sonos left, the rest has nothing to count; it goes as a whole.
    localStorage.clear();
    const mock = savedRest("sensor.server_untracked_power");
    const snap = mock.responses["energy_flow_mapper/get"] as Snapshot;
    snap.prefs.device_consumption = snap.prefs.device_consumption.filter((d) => d.stat_consumption !== "sensor.sonos");
    snap.rest![REST] = { parent: "sensor.server", power: "sensor.server_untracked_power", problem: "no_children" };
    const el = await mount(mock);
    expect(el._hintsFor(REST).map((h) => h.code)).toEqual(["rest_problem"]);
  });

  it("hints at a power helper that is no longer the power sensor and deletes it", async () => {
    // `stat_rate` cleared on Home Assistant's energy page: the helper is switched off.
    localStorage.clear();
    const POWER = "sensor.server_untracked_power";
    const mock = savedRest();
    const snap = mock.responses["energy_flow_mapper/get"] as Snapshot;
    snap.stats[POWER] = info(POWER, "Server untracked power", { stat_type: "template", created_helper: true });
    snap.rest![REST] = { parent: "sensor.server", power: POWER, power_unused: true, problem: null };
    mock.responses["energy_flow_mapper/delete_rest_helpers"] = () => {
      const fixed = structuredClone(snap);
      fixed.rest![REST] = { parent: "sensor.server", power: null, power_unused: false, problem: null };
      mock.responses["energy_flow_mapper/get"] = fixed;
      return null;
    };
    const el = await mount(mock);
    const unused = () => el._hintsFor(REST).filter((h) => h.code === "rest_power_unused");
    expect(unused()).toHaveLength(1);
    expect(el._hintText(unused()[0])).toBe(
      "“Server untracked power” is no longer the power sensor of “Server untracked”, so it counts nothing. Set it as its power sensor again, or delete the helper?",
    );
    // The draft makes it the power sensor again: no hint.
    el._change({ type: "set_rate", stat: REST, stat_rate: POWER });
    await settle(el);
    expect(unused()).toEqual([]);
    el._undoChange();
    await settle(el);
    node(el, REST).click();
    await settle(el);
    buttonWith(el, "Delete power helper").click();
    await settle(el);
    expect(lastCall(mock, "energy_flow_mapper/delete_rest_helpers")).toEqual({
      type: "energy_flow_mapper/delete_rest_helpers",
      stat: REST,
      power: true,
    });
    expect(text(el)).toContain("The power helper of “Server untracked” is deleted.");
    expect(unused()).toEqual([]);
  });
});

describe("the line about an update", () => {
  const line = (el: EnergyFlowMapperPanel) => root(el).querySelector<HTMLElement>(".news");
  async function open(used: boolean | undefined, language = "en"): Promise<EnergyFlowMapperPanel> {
    const mock = mockHass(language);
    (mock.responses["energy_flow_mapper/get"] as Snapshot).used = used;
    return mount(mock);
  }

  it("tells what is new until it is closed, once in this browser", async () => {
    const el = await open(true);
    expect(line(el)!.textContent).toContain(`New in ${NEWS_VERSION}:`);
    line(el)!.querySelector("button")!.click();
    await settle(el);
    expect(line(el)).toBeNull();
    expect(localStorage.getItem(NEWS_KEY)).toBe(NEWS_VERSION);
    el.remove();
    expect(line(await open(true))).toBeNull();
  });

  it("is done with once the release notes were opened", async () => {
    const el = await open(true, "de");
    const link = line(el)!.querySelector("a")!;
    expect(link.href).toBe(`https://github.com/Skylolerr/ha-energy-flow-mapper/releases/tag/v${NEWS_VERSION}`);
    expect(link.rel).toBe("noreferrer");
    link.addEventListener("click", (ev) => ev.preventDefault());
    link.click();
    await settle(el);
    expect(line(el)).toBeNull();
    expect(localStorage.getItem(NEWS_KEY)).toBe(NEWS_VERSION);
  });

  it("is not for a fresh installation, also not after its first save", async () => {
    const el = await open(false);
    expect(line(el)).toBeNull();
    el.remove();
    expect(line(await open(true))).toBeNull();
  });

  it("shows again for a later version", () => {
    expect(showNews(null, true)).toBe(true);
    expect(showNews("0.0.1", true)).toBe(true);
    expect(showNews(NEWS_VERSION, true)).toBe(false);
    expect(showNews(null, false)).toBe(false);
  });

  it("stays short in every language", () => {
    for (const language of ["en", "de", "fr", "it"]) {
      const text = localize({ locale: { language } } as HomeAssistant, "news_text");
      expect(text.length, `${language}: ${text}`).toBeLessThanOrEqual(80);
    }
  });
});
