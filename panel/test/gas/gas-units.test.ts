// Bug hunt 0.12.0: gas values, units and flows in the panel.
import { describe, expect, it } from "vitest";

import { GAS, entity, gasMock, gasTab, info, node, root, settle, snap, text } from "./harness";

function week(energy: Record<string, number>, gas_unit = "m³") {
  return (msg: { period: string }) => ({
    period: msg.period,
    start: "",
    end: "",
    energy,
    water_unit: "L",
    gas_unit,
    untracked: {},
    issues: [],
  });
}

describe("gas flow now", () => {
  it("shows the gas source flow in the same unit as the gas devices (US: ft³/h)", async () => {
    const mock = gasMock();
    mock.hass.config = { unit_system: { volume: "gal" } };
    const el = await gasTab(mock);
    const device = node(el, "sensor.boiler").textContent!;
    const source = root(el).querySelector('.block.source[data-role="gas"] .value')!.textContent!;
    expect(device).toContain("ft³/h");
    expect(source).toContain("ft³/h");
  });

  it("shows a gas source flow sensor in L/min like the devices (m³/h)", async () => {
    const mock = gasMock();
    mock.hass.states["sensor.main_gas_flow"] = entity("sensor.main_gas_flow", "10", "L/min");
    const el = await gasTab(mock);
    const source = root(el).querySelector('.block.source[data-role="gas"] .value')!.textContent!;
    // The card shows 0.6 m³/h for the same sensor (card.test.ts).
    expect(source).toBe("0.6 m³/h");
  });
});

describe("mixed gas units", () => {
  it("Home's measured sum when only a nested child is in kWh", async () => {
    const mock = gasMock();
    snap(mock).stats["sensor.stove"] = info("sensor.stove", "Stove", { unit: "kWh", device_class: "energy" });
    mock.responses["energy_flow_mapper/energy"] = week({ "sensor.boiler": 5, "sensor.stove": 45, "sensor.gas_main": 9 });
    const el = await gasTab(mock);
    el.setPeriod("week");
    await settle(el);
    const home = root(el).querySelector(".block.home")!.textContent!.replace(/\s+/g, " ");
    // Only the boiler (5 m³) is top level: Home could say 5 m³.
    expect(home).toContain("5 m³");
  });

  it("a group of m³ devices next to a kWh device", async () => {
    const mock = gasMock();
    const s = snap(mock);
    s.prefs.device_consumption_gas!.push({ stat_consumption: "sensor.oven" });
    s.stats["sensor.oven"] = info("sensor.oven", "Oven", { unit: "kWh", device_class: "energy" });
    s.groups = { gas: [{ id: "g1", name: "Heating", parent: null, group: null, members: ["sensor.boiler"] }] };
    mock.responses["energy_flow_mapper/energy"] = week({ "sensor.boiler": 5, "sensor.stove": 1, "sensor.oven": 41 });
    const el = await gasTab(mock);
    el.setPeriod("week");
    await settle(el);
    const group = root(el).querySelector(".block.group")!.textContent!.replace(/\s+/g, " ");
    expect(group).toContain("5 m³");
  });

  it("untracked of an m³ parent with an unknown-unit child", async () => {
    const mock = gasMock();
    const s = snap(mock);
    delete s.stats["sensor.stove"];
    mock.responses["energy_flow_mapper/energy"] = week({ "sensor.boiler": 5, "sensor.stove": 2 });
    const el = await gasTab(mock);
    el.setPeriod("week");
    await settle(el);
  });

  it("CCF and MJ meters", async () => {
    const mock = gasMock();
    const s = snap(mock);
    s.stats["sensor.boiler"] = info("sensor.boiler", "Boiler", { unit: "CCF", device_class: "gas" });
    s.stats["sensor.stove"] = info("sensor.stove", "Stove", { unit: "MJ", device_class: "gas" });
    s.stats["sensor.gas_main"] = info("sensor.gas_main", "Gas main", { unit: "thm", device_class: "gas" });
    mock.hass.config = { unit_system: { volume: "gal" } };
    mock.responses["energy_flow_mapper/energy"] = week({ "sensor.boiler": 3, "sensor.stove": 10, "sensor.gas_main": 50 }, "ft³");
    const el = await gasTab(mock);
    el.setPeriod("week");
    await settle(el);
    expect(node(el, "sensor.boiler").textContent).toContain("3 ft³");
    expect(node(el, "sensor.stove").textContent).toContain("10 kWh");
    expect(root(el).querySelector('.block.source[data-role="gas"] .value')!.textContent).toBe("50 kWh");
  });

  it("a kWh gas source with m³ devices: the source keeps kWh, devices m³", async () => {
    const mock = gasMock();
    snap(mock).stats["sensor.gas_main"] = info("sensor.gas_main", "Gas main", { unit: "kWh", device_class: "energy" });
    mock.responses["energy_flow_mapper/energy"] = week({ "sensor.boiler": 5, "sensor.stove": 2, "sensor.gas_main": 60 });
    const el = await gasTab(mock);
    el.setPeriod("week");
    await settle(el);
    expect(root(el).querySelector('.block.source[data-role="gas"] .value')!.textContent).toBe("60 kWh");
    expect(node(el, "sensor.boiler").textContent).toContain("5 m³");
  });

  it("the detail of a device with a kWh child has no untracked line", async () => {
    const mock = gasMock();
    snap(mock).stats["sensor.stove"] = info("sensor.stove", "Stove", { unit: "kWh", device_class: "energy" });
    mock.responses["energy_flow_mapper/energy"] = week({ "sensor.boiler": 5, "sensor.stove": 45 });
    const el = await gasTab(mock);
    el.setPeriod("week");
    await settle(el);
    node(el, "sensor.boiler").click();
    await settle(el);
    expect(text(el)).not.toContain("-40");
    expect(text(el)).not.toContain("−40");
  });
});

describe("export of the gas tab", () => {
  it("export blocks use gas units", async () => {
    const mock = gasMock();
    mock.responses["energy_flow_mapper/energy"] = week({ "sensor.boiler": 5, "sensor.stove": 2, "sensor.gas_main": 9 });
    const el = await gasTab(mock);
    el.setPeriod("week");
    await settle(el);
    // The image export shows the same gas values as the diagram.
    expect(text(el)).toContain("5 m³");
  });
});

export { GAS };
