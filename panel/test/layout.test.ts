import { describe, expect, it } from "vitest";

import { buildTree, sourceRows } from "../src/draft";
import { displayTree, groupBlockId } from "../src/groups";
import {
  arrowHead,
  arrowSize,
  dashPattern,
  BOX_H,
  BOX_W,
  COLUMN_GAP,
  edgePath,
  FRAME_PAD,
  type Frame,
  H_GAP,
  HOME_ID,
  HOME_PLACEHOLDER_ROLES,
  layout,
  MARGIN,
  ROW_GAP,
  SOURCE_COLORS,
  SOURCE_W,
  strokeWidth,
  untrackedId,
  V_GAP,
  WATER_PLACEHOLDER_ROLES,
  GAS_PLACEHOLDER_ROLES,
} from "../src/layout";
import type { Device } from "../src/types";

function device(stat: string, parent?: string): Device {
  return parent ? { stat_consumption: stat, included_in_stat: parent } : { stat_consumption: stat };
}

const DEVICES = [device("server"), device("sonos", "server"), device("tv")];

function byId(result: ReturnType<typeof layout>) {
  return Object.fromEntries(result.blocks.map((b) => [b.id, b]));
}

describe("layout", () => {
  it("places sources, Home and the device tree top-down", () => {
    const result = layout(
      buildTree(DEVICES),
      [],
      new Map([
        ["server", 160],
        ["sonos", 0],
        ["tv", 3],
      ]),
      new Map([["server", 160]]),
    );
    const blocks = byId(result);
    // Without sources there are four placeholders.
    expect(result.blocks.filter((b) => b.kind === "placeholder").map((b) => b.role)).toEqual([
      "import",
      "production",
      "battery",
      "export",
    ]);
    const home = blocks[HOME_ID];
    expect(home.y).toBe(MARGIN + BOX_H + V_GAP);
    const level1 = home.y + BOX_H + V_GAP;
    expect(blocks.server.y).toBe(level1);
    expect(blocks.tv.y).toBe(level1);
    expect(blocks.sonos.y).toBe(level1 + BOX_H + V_GAP);
    expect(blocks[untrackedId("server")].y).toBe(blocks.sonos.y);
    // A parent is centred above its children; siblings do not overlap.
    const children = [blocks.sonos, blocks[untrackedId("server")]];
    const childCenter = (children[0].x + children[1].x + BOX_W) / 2;
    expect(blocks.server.x + BOX_W / 2).toBeCloseTo(childCenter);
    expect(children[1].x - children[0].x).toBe(BOX_W + H_GAP);
    expect(blocks.tv.x).toBeGreaterThanOrEqual(children[1].x + BOX_W + H_GAP);
    // Everything fits inside the reported size.
    for (const block of result.blocks) {
      expect(block.x).toBeGreaterThanOrEqual(MARGIN - 0.001);
      expect(block.x + block.w).toBeLessThanOrEqual(result.width - MARGIN + 0.001);
      expect(block.y + block.h).toBeLessThanOrEqual(result.height);
    }
    expect(result.edges).toEqual([
      { from: HOME_ID, to: "server", kind: "device", power: 160 },
      { from: "server", to: "sonos", kind: "device", power: 0 },
      { from: "server", to: untrackedId("server"), kind: "untracked", power: 160 },
      { from: HOME_ID, to: "tv", kind: "device", power: 3 },
    ]);
  });

  it("connects sources in the direction energy flows", () => {
    const sources = sourceRows([
      { type: "grid", stat_energy_from: "imp", stat_energy_to: "exp" },
      { type: "battery", stat_energy_from: "out", stat_energy_to: "in" },
    ]);
    const result = layout([], sources, new Map(), new Map());
    expect(result.blocks.filter((b) => b.kind === "placeholder").map((b) => b.role)).toEqual([
      "production",
    ]);
    expect(result.edges).toEqual([
      { from: "source:0", to: HOME_ID, kind: "source", power: null },
      { from: HOME_ID, to: "source:1", kind: "source", power: null },
      { from: "source:2", to: HOME_ID, kind: "source", power: null },
      { from: HOME_ID, to: "source:3", kind: "source", power: null },
    ]);
    // Home is centred below the source row.
    const blocks = byId(result);
    const row = result.blocks.filter((b) => b.kind !== "home");
    const rowCenter = (row[0].x + row.at(-1)!.x + row.at(-1)!.w) / 2;
    expect(blocks[HOME_ID].x + BOX_W / 2).toBeCloseTo(rowCenter);
  });

  it("hides the children of collapsed devices", () => {
    const result = layout(buildTree(DEVICES), [], new Map(), new Map(), new Set(["server"]));
    expect(result.blocks.map((b) => b.id)).not.toContain("sonos");
    expect(result.blocks.map((b) => b.id)).not.toContain(untrackedId("server"));
  });

  it("is wide enough for deep and wide trees", () => {
    const devices = [
      device("a"),
      ...["b", "c", "d", "e"].map((s) => device(s, "a")),
      device("f", "b"),
      device("g", "f"),
    ];
    const result = layout(buildTree(devices), [], new Map(), new Map());
    const devicesOnly = result.blocks.filter((b) => b.kind === "device" || b.kind === "untracked");
    for (const a of devicesOnly) {
      for (const b of devicesOnly) {
        if (a !== b && a.y === b.y) {
          expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(BOX_W + H_GAP - 0.001);
        }
      }
    }
    expect(Math.max(...result.blocks.map((b) => b.y))).toBe(
      MARGIN + 5 * (BOX_H + V_GAP), // sources, Home, a, b, f, g
    );
  });
});

describe("vertical layout", () => {
  const vertical = (roots = buildTree(DEVICES), sources = sourceRows([{ type: "grid", stat_energy_from: "imp" }])) =>
    layout(roots, sources, new Map(), new Map(), new Set(), [], true, "vertical");

  it("flows to the right, with each level as a column", () => {
    const result = vertical();
    const blocks = byId(result);
    const home = blocks[HOME_ID];
    expect(blocks["source:0"].x).toBe(MARGIN);
    expect(home.x).toBe(MARGIN + SOURCE_W + COLUMN_GAP);
    const level1 = home.x + BOX_W + COLUMN_GAP;
    expect(blocks.server.x).toBe(level1);
    expect(blocks.tv.x).toBe(level1);
    expect(blocks.sonos.x).toBe(level1 + BOX_W + COLUMN_GAP);
    expect(blocks[untrackedId("server")].x).toBe(blocks.sonos.x);
    // Blocks keep their size; siblings are stacked and a parent is centred on them.
    expect(blocks.server).toMatchObject({ w: BOX_W, h: BOX_H });
    expect(blocks["source:0"]).toMatchObject({ w: SOURCE_W, h: BOX_H });
    const children = [blocks.sonos, blocks[untrackedId("server")]];
    expect(children[1].y - children[0].y).toBe(BOX_H + ROW_GAP);
    expect(blocks.server.y + BOX_H / 2).toBeCloseTo((children[0].y + children[1].y + BOX_H) / 2);
    expect(blocks.tv.y).toBeGreaterThanOrEqual(children[1].y + BOX_H + ROW_GAP);
    expect(home.y + BOX_H / 2).toBeCloseTo(result.height / 2);
    // Everything fits inside the reported size.
    for (const block of result.blocks) {
      expect(block.x).toBeGreaterThanOrEqual(MARGIN - 0.001);
      expect(block.x + block.w).toBeLessThanOrEqual(result.width - MARGIN + 0.001);
      expect(block.y).toBeGreaterThanOrEqual(MARGIN - 0.001);
      expect(block.y + block.h).toBeLessThanOrEqual(result.height - MARGIN + 0.001);
    }
  });

  it("has the same blocks and edges as the horizontal layout", () => {
    const roots = buildTree(DEVICES);
    const sources = sourceRows([{ type: "grid", stat_energy_from: "imp", stat_energy_to: "exp" }]);
    const wide = layout(roots, sources, new Map(), new Map(), new Set(), []);
    const tall = vertical(roots, sources);
    expect(tall.blocks.map((b) => b.id)).toEqual(wide.blocks.map((b) => b.id));
    expect(tall.edges).toEqual(wide.edges);
  });

  it("keeps a wide tree narrow", () => {
    const devices = [device("a"), ...Array.from({ length: 20 }, (_, i) => device(`d${i}`, "a"))];
    const roots = buildTree(devices);
    const wide = layout(roots, [], new Map(), new Map());
    const tall = layout(roots, [], new Map(), new Map(), new Set(), undefined, true, "vertical");
    expect(tall.width).toBeLessThan(wide.width / 2);
    expect(tall.height).toBeGreaterThan(wide.height);
  });

  it("connects the right side to the left side, and back for grid export", () => {
    const left = { id: "a", kind: "home" as const, x: 0, y: 0, w: 100, h: 60 };
    const right = { id: "b", kind: "device" as const, x: 200, y: 200, w: 100, h: 60 };
    expect(edgePath(left, right, 0, "vertical")).toBe("M 100 30 C 150 30, 150 230, 200 230");
    expect(edgePath(right, left, 0, "vertical")).toBe("M 200 230 C 150 230, 150 30, 100 30");
    expect(edgePath(left, right, 10, "vertical")).toBe("M 100 30 C 145 30, 145 230, 190 230");
    expect(edgePath(right, left, 10, "vertical")).toBe("M 200 230 C 155 230, 155 30, 110 30");
    expect(arrowHead(left, right, 5, 6.5, "vertical")).toBe("193.5,225 193.5,235 200,230");
    expect(arrowHead(right, left, 5, 6.5, "vertical")).toBe("106.5,25 106.5,35 100,30");
  });
});

describe("water layout", () => {
  it("offers a water meter as placeholder and lets water flow into Home", () => {
    const empty = layout(buildTree(DEVICES), [], new Map(), new Map(), new Set(), WATER_PLACEHOLDER_ROLES);
    expect(empty.blocks.filter((b) => b.kind === "placeholder").map((b) => b.role)).toEqual(["water"]);
    const rows = sourceRows([{ type: "water", stat_energy_from: "meter" }]);
    const result = layout(buildTree(DEVICES), rows, new Map(), new Map(), new Set(), WATER_PLACEHOLDER_ROLES);
    expect(result.blocks.some((b) => b.kind === "placeholder")).toBe(false);
    expect(result.edges).toContainEqual({ from: "source:0", to: HOME_ID, kind: "source", power: null });
  });
});

describe("gas layout", () => {
  it("offers a gas meter as placeholder and lets gas flow into Home", () => {
    const empty = layout(buildTree(DEVICES), [], new Map(), new Map(), new Set(), GAS_PLACEHOLDER_ROLES);
    expect(empty.blocks.filter((b) => b.kind === "placeholder").map((b) => b.role)).toEqual(["gas"]);
    const rows = sourceRows([{ type: "gas", stat_energy_from: "meter" }]);
    const result = layout(buildTree(DEVICES), rows, new Map(), new Map(), new Set(), GAS_PLACEHOLDER_ROLES);
    expect(result.blocks.some((b) => b.kind === "placeholder")).toBe(false);
    expect(result.edges).toContainEqual({ from: "source:0", to: HOME_ID, kind: "source", power: null });
  });
});

describe("drawing helpers", () => {
  it("scales strokes by power", () => {
    expect(strokeWidth(null, 100)).toBe(2);
    expect(strokeWidth(50, 0)).toBe(2);
    expect(strokeWidth(0, 100)).toBe(2);
    expect(strokeWidth(100, 100)).toBe(8);
    expect(strokeWidth(-5, 100)).toBe(2);
    expect(strokeWidth(200, 100)).toBe(8);
  });

  it("connects facing edges", () => {
    const top = { id: "a", kind: "home" as const, x: 0, y: 0, w: 100, h: 60 };
    const bottom = { id: "b", kind: "device" as const, x: 200, y: 200, w: 100, h: 60 };
    expect(edgePath(top, bottom)).toBe("M 50 60 C 50 130, 250 130, 250 200");
    expect(edgePath(bottom, top)).toBe("M 250 200 C 250 130, 50 130, 50 60");
  });
});

describe("arrowHead", () => {
  it("points at the target block", () => {
    const top = { id: "a", kind: "home" as const, x: 0, y: 0, w: 100, h: 60 };
    const bottom = { id: "b", kind: "device" as const, x: 200, y: 200, w: 100, h: 60 };
    expect(arrowHead(top, bottom)).toBe("244,191.6 256,191.6 250,200");
    expect(arrowHead(bottom, top)).toBe("44,68.4 56,68.4 50,60");
  });
});

describe("arrow sizes", () => {
  it("grow with the line and stay wider than it", () => {
    expect(arrowSize(2)).toEqual({ half: 5, length: 6.5 });
    const thick = arrowSize(8);
    expect(thick.half).toBeCloseTo(9.7);
    expect(thick.half * 2).toBeGreaterThan(8 * 2);
    expect(thick.length).toBeCloseTo(12.61);
  });

  it("stops the line before the target", () => {
    const top = { id: "a", kind: "home" as const, x: 0, y: 0, w: 100, h: 60 };
    const bottom = { id: "b", kind: "device" as const, x: 200, y: 200, w: 100, h: 60 };
    expect(edgePath(top, bottom, 10)).toBe("M 50 60 C 50 125, 250 125, 250 190");
    expect(edgePath(bottom, top, 10)).toBe("M 250 200 C 250 135, 50 135, 50 70");
    expect(arrowHead(top, bottom, 5, 6.5)).toBe("245,193.5 255,193.5 250,200");
  });
});

describe("dashPattern", () => {
  it("keeps thin dashes and lengthens thick ones", () => {
    expect(dashPattern(2)).toBe("4 4");
    expect(dashPattern(8)).toBe("16 10");
  });
});

describe("home meter and Home", () => {
  it("offers a home meter placeholder and measures Home with the meter", () => {
    const empty = layout(buildTree(DEVICES), [], new Map(), new Map(), new Set(), HOME_PLACEHOLDER_ROLES);
    expect(empty.blocks.filter((b) => b.kind === "placeholder").map((b) => b.role)).toEqual([
      "import",
      "production",
      "battery",
      "export",
      "home",
    ]);
    const rows = sourceRows([{ type: "home", stat_energy_to: "main" }]);
    const result = layout(buildTree(DEVICES), rows, new Map(), new Map(), new Set(), HOME_PLACEHOLDER_ROLES);
    expect(result.blocks.some((b) => b.kind === "placeholder" && b.role === "home")).toBe(false);
    expect(result.edges).toContainEqual({ from: "source:0", to: HOME_ID, kind: "source", power: null });
    expect(SOURCE_COLORS.home).toBe("var(--secondary-text-color)");
  });

  for (const orientation of ["horizontal", "vertical"] as const) {
    it(`adds what no device covers below Home (${orientation})`, () => {
      const rest = new Map([[HOME_ID, 2.5]]);
      const without = layout(buildTree(DEVICES), [], new Map(), rest, new Set(), [], true, orientation);
      expect(without.blocks.some((b) => b.id === untrackedId(HOME_ID))).toBe(false);
      const result = layout(buildTree(DEVICES), [], new Map(), rest, new Set(), [], true, orientation, true);
      const blocks = byId(result);
      const block = blocks[untrackedId(HOME_ID)];
      expect(block).toMatchObject({ kind: "untracked", stat: HOME_ID });
      expect(result.edges.at(-1)).toEqual({ from: HOME_ID, to: untrackedId(HOME_ID), kind: "untracked", power: 2.5 });
      // It is the last block of the first level, after the top-level devices.
      const across = (b: (typeof result.blocks)[number]) => (orientation === "vertical" ? b.y : b.x);
      const along = (b: (typeof result.blocks)[number]) => (orientation === "vertical" ? b.x : b.y);
      expect(along(block)).toBe(along(blocks.tv));
      expect(across(block)).toBeGreaterThan(across(blocks.tv));
      // Hidden together with the other untracked blocks.
      const hidden = layout(buildTree(DEVICES), [], new Map(), rest, new Set(), [], false, orientation, true);
      expect(hidden.blocks.some((b) => b.kind === "untracked")).toBe(false);
    });
  }
});

describe("group layout", () => {
  const GDEVICES = [device("a"), device("b"), device("c"), device("d"), device("e")];
  const group = (id: string, members: string[], enclosing: string | null = null) => ({
    id,
    name: id,
    parent: null,
    group: enclosing,
    members,
  });
  const empty = new Map<string, number | null>();
  const values = new Map<string, number | null>([
    ["a", 10],
    ["b", 5],
  ]);

  it("draws a collapsed group as one block with one edge to its parent", () => {
    const tree = displayTree(buildTree(GDEVICES), [group("g1", ["a", "b"])]);
    const result = layout(tree, [], values, empty, new Set([groupBlockId("g1")]));
    const blocks = byId(result);
    expect(blocks["group:g1"].kind).toBe("group");
    expect(blocks["group:g1"].group?.id).toBe("g1");
    expect(blocks.a).toBeUndefined();
    expect(result.frames).toEqual([]);
    expect(result.edges.filter((e) => e.to === "group:g1")).toEqual([
      { from: HOME_ID, to: "group:g1", kind: "group", power: 15 },
    ]);
  });

  it("draws an expanded group as a frame around its sub-tree", () => {
    const tree = displayTree(buildTree(GDEVICES), [group("g1", ["a", "b"])]);
    const result = layout(tree, [], values, empty);
    const blocks = byId(result);
    expect(result.frames).toHaveLength(1);
    const frame = result.frames[0];
    expect(frame.id).toBe("group:g1");
    for (const id of ["group:g1", "a", "b"]) {
      const b = blocks[id];
      expect(b.x).toBeGreaterThanOrEqual(frame.x + FRAME_PAD);
      expect(b.y).toBeGreaterThanOrEqual(frame.y + FRAME_PAD);
      expect(b.x + b.w).toBeLessThanOrEqual(frame.x + frame.w - FRAME_PAD);
      expect(b.y + b.h).toBeLessThanOrEqual(frame.y + frame.h - FRAME_PAD);
    }
    expect(result.edges.some((e) => e.from === "group:g1" && e.to === "a")).toBe(true);
    // c, d and e are outside the frame.
    expect(blocks.c.x >= frame.x + frame.w || blocks.c.x + blocks.c.w <= frame.x).toBe(true);
  });

  for (const orientation of ["horizontal", "vertical"] as const) {
    it(`keeps sibling frames apart and nested frames inside (${orientation})`, () => {
      const groups = [group("g1", ["a"]), group("g2", ["b"]), group("g3", ["c"], "g1"), group("g4", ["d"], "g1")];
      const tree = displayTree(buildTree(GDEVICES), groups);
      const result = layout(tree, [], empty, empty, new Set(), undefined, false, orientation);
      const frames = Object.fromEntries(result.frames.map((f) => [f.id, f]));
      const disjoint = (p: Frame, q: Frame) =>
        p.x + p.w <= q.x || q.x + q.w <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y;
      const inside = (inner: Frame, outer: Frame) =>
        inner.x > outer.x &&
        inner.y > outer.y &&
        inner.x + inner.w < outer.x + outer.w &&
        inner.y + inner.h < outer.y + outer.h;
      expect(Object.keys(frames).sort()).toEqual(["group:g1", "group:g2", "group:g3", "group:g4"]);
      expect(disjoint(frames["group:g1"], frames["group:g2"])).toBe(true);
      expect(disjoint(frames["group:g3"], frames["group:g4"])).toBe(true);
      expect(inside(frames["group:g3"], frames["group:g1"])).toBe(true);
      expect(inside(frames["group:g4"], frames["group:g1"])).toBe(true);
      expect(result.width).toBeGreaterThanOrEqual(frames["group:g2"].x + frames["group:g2"].w);
      expect(result.height).toBeGreaterThanOrEqual(frames["group:g1"].y + frames["group:g1"].h);
    });
  }

  it("keeps the old output for trees without groups", () => {
    const tree = buildTree(DEVICES);
    const plain = layout(tree, [], new Map(), new Map());
    const wrapped = layout(displayTree(tree, []), [], new Map(), new Map());
    expect(plain.frames).toEqual([]);
    expect(wrapped).toEqual(plain);
  });
});

describe("layout with rest devices", () => {
  const tree = () => buildTree([device("server"), device("sonos", "server"), device("tv"), device("box", "tv")]);
  const build = (withRest?: Set<string>) =>
    layout(tree(), [], new Map(), new Map(), new Set(), undefined, true, "horizontal", true, new Map(), withRest);
  const untrackedOf = (result: ReturnType<typeof layout>) =>
    result.blocks.filter((b) => b.kind === "untracked").map((b) => b.stat);

  it("keeps the untracked blocks without rest devices", () => {
    expect(untrackedOf(build())).toEqual(["server", "tv", HOME_ID]);
    expect(build(new Set())).toEqual(build());
  });

  it("leaves out the untracked block of a parent with a rest device", () => {
    const result = build(new Set(["server"]));
    expect(untrackedOf(result)).toEqual(["tv", HOME_ID]);
    expect(result.edges.filter((e) => e.kind === "untracked").map((e) => e.to)).toEqual([
      untrackedId("tv"),
      untrackedId(HOME_ID),
    ]);
  });

  it("leaves out the untracked block of Home", () => {
    const result = build(new Set([HOME_ID]));
    expect(untrackedOf(result)).toEqual(["server", "tv"]);
    expect(result.edges.some((e) => e.to === untrackedId(HOME_ID))).toBe(false);
  });
});
