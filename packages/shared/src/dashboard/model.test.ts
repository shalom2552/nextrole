import { describe, expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { type Dashboard, dashboardWidgetLimit, defaultDashboard, parseDashboard, parseOptionsEdit, readDashboard, sameDashboard, setWidgetOptions, type Widget } from "./model.js";

const id = (n: number) => `0190a1b2-0000-7000-8000-${String(n).padStart(12, "0")}`;
const widget = (n: number, more: Partial<Widget> = {}): Widget => ({ id: id(n), kind: "quiet", options: {}, width: 1, home: "main", stack: 0, ...more });
const layout = (widgets: unknown[]): Dashboard => ({ ...defaultDashboard, widgets: widgets as Widget[] });
const { errors } = copy.dashboard;
const { layout: layoutErrors } = errors;

describe("reading a stored dashboard", () => {
  test("nothing stored reads as the default", () => {
    expect(readDashboard(null)).toBe(defaultDashboard);
    expect(readDashboard("junk")).toBe(defaultDashboard);
  });

  test("each unreadable field falls back to its default on its own", () => {
    const read = readDashboard({ sides: "top", columns: 3, heights: "tall", band: { show: "numbers", look: "glass" }, widgets: [] });
    expect(read).toEqual({ ...defaultDashboard, columns: 3, band: { ...defaultDashboard.band, show: "numbers" }, widgets: [] });
  });

  test("no widgets list reads as the default Widgets", () => {
    expect(readDashboard({ sides: "both" }).widgets).toBe(defaultDashboard.widgets);
  });

  test("bad and repeated Widgets are dropped, the rest keep their order", () => {
    const good = [widget(1), widget(2, { home: "left", width: 3 }), widget(3, { stack: 2, width: 2 })];
    const bad = [
      null,
      { ...widget(4), id: "nope" },
      { ...widget(5), kind: "" },
      { ...widget(6), width: 4 },
      { ...widget(7), home: "top" },
      { ...widget(8), stack: 3 },
      { ...widget(10), options: [] },
      { ...widget(1), kind: "other" },
      { ...widget(1), id: id(1).toUpperCase() },
    ];
    expect(readDashboard({ widgets: [good[0], ...bad, good[1], good[2]] }).widgets).toEqual(good);
  });

  test("a Widget of a kind no code knows is kept, so the web decides", () => {
    expect(readDashboard({ widgets: [widget(1, { kind: "goneKind" })] }).widgets).toHaveLength(1);
  });
});

describe("parsing a dashboard to save", () => {
  const choice = (name: keyof typeof layoutErrors.names, choices: (string | number)[]) => layoutErrors.choice(layoutErrors.names[name], choices);
  const base = { ...defaultDashboard, widgets: [widget(1)] };

  test.each<[string, unknown, string]>([
    ["not a set of values", [], layoutErrors.layout],
    ["sides", { ...base, sides: "top" }, choice("sides", ["none", "left", "right", "both"])],
    ["columns", { ...base, columns: 4 }, choice("columns", [1, 2, 3])],
    ["heights", { ...base, heights: "tall" }, choice("heights", ["even", "masonry", "stacks"])],
    ["band", { ...base, band: null }, layoutErrors.band],
    ["band show", { ...base, band: { ...base.band, show: "all" } }, choice("show", ["hidden", "greeting", "numbers", "buttons"])],
    ["band look", { ...base, band: { ...base.band, look: "glass" } }, choice("look", ["card", "page"])],
    ["band buttons", { ...base, band: { ...base.band, buttons: 4 } }, choice("buttons", [1, 2, 3])],
    ["widgets list", { ...base, widgets: {} }, layoutErrors.widgets],
    ["too many", { ...base, widgets: Array.from({ length: dashboardWidgetLimit + 1 }, (_, n) => widget(n)) }, errors.full(dashboardWidgetLimit)],
    ["widget shape", { ...base, widgets: ["x"] }, layoutErrors.widget],
    ["id", { ...base, widgets: [{ ...widget(1), id: "nope" }] }, errors.id],
    ["kind", { ...base, widgets: [{ ...widget(1), kind: "Not A Kind" }] }, layoutErrors.kind],
    ["options shape", { ...base, widgets: [{ ...widget(1), options: [] }] }, errors.options],
    ["width", { ...base, widgets: [{ ...widget(1), width: 4 }] }, choice("width", [1, 2, 3])],
    ["home", { ...base, widgets: [{ ...widget(1), home: "top" }] }, choice("home", ["left", "main", "right"])],
    ["stack", { ...base, widgets: [{ ...widget(1), stack: 3 }] }, choice("stack", [0, 1, 2])],
    ["repeated id", { ...base, widgets: [widget(1), widget(1)] }, layoutErrors.repeated],
    ["repeated id in other case", { ...base, widgets: [widget(10), { ...widget(10), id: id(10).replace("a", "A") }] }, layoutErrors.repeated],
    ["options of the kind", { ...base, widgets: [widget(1, { kind: "stickyNote", options: { note: "x" } })] }, copy.dashboard.kinds.stickyNote.errors.note],
  ])("refuses a bad %s", (_, input, message) => {
    expect(parseDashboard(input)).toEqual({ ok: false, message });
  });

  test("a good layout reads back clean, unknown keys left out", () => {
    const input = { ...base, extra: 1, band: { ...base.band, extra: 1 }, widgets: [{ ...widget(1), extra: 1 }] };
    expect(parseDashboard(input)).toEqual({ ok: true, value: base });
    expect(parseDashboard(defaultDashboard)).toEqual({ ok: true, value: defaultDashboard });
  });

  test("a Widget of a kind no code knows is kept with its options", () => {
    const kept = { ...base, widgets: [widget(1, { kind: "goneKind", options: { any: 1 } })] };
    expect(parseDashboard(kept)).toEqual({ ok: true, value: kept });
  });

  test("a Widget keeps its stack in any heights and any home", () => {
    const kept = { ...base, heights: "even", widgets: [widget(1, { stack: 2 }), widget(2, { home: "left", stack: 1 })] };
    expect(parseDashboard(kept)).toEqual({ ok: true, value: kept });
  });
});

describe("comparing dashboards", () => {
  test("option key order does not count, Widget order does", () => {
    const a = layout([widget(1, { options: { view: null, show: 5 } }), widget(2)]);
    expect(sameDashboard(a, layout([widget(1, { options: { show: 5, view: null } }), widget(2)]))).toBe(true);
    expect(sameDashboard(a, layout([widget(2), widget(1, { options: { view: null, show: 5 } })]))).toBe(false);
  });

  test("order between homes does not count, a stack outside Stacks does not count", () => {
    const a = layout([widget(1), widget(2, { home: "right" }), widget(3)]);
    expect(sameDashboard(a, layout([widget(1), widget(3), widget(2, { home: "right" })]))).toBe(true);
    expect(sameDashboard(a, layout([widget(1, { stack: 2 }), widget(2, { home: "right" }), widget(3)]))).toBe(true);
  });

  test("in Stacks, an off side's card counts in its stack, a shown side's card does not", () => {
    const stacks = (widgets: Widget[]): Dashboard => ({ ...layout(widgets), heights: "stacks" });
    const a = stacks([widget(1), widget(2, { home: "left", stack: 1 }), widget(3, { home: "right", stack: 1 })]);
    expect(sameDashboard(a, stacks([widget(1), widget(2, { home: "left", stack: 2 }), widget(3, { home: "right", stack: 1 })]))).toBe(false);
    expect(sameDashboard(a, stacks([widget(1), widget(2, { home: "left", stack: 1 }), widget(3, { home: "right", stack: 0 })]))).toBe(true);
  });

  test("in Stacks, order within a stack counts, order between stacks does not", () => {
    const stacks = (widgets: Widget[]): Dashboard => ({ ...layout(widgets), heights: "stacks" });
    const a = stacks([widget(1), widget(2, { stack: 1 }), widget(3)]);
    expect(sameDashboard(a, stacks([widget(1), widget(3), widget(2, { stack: 1 })]))).toBe(true);
    expect(sameDashboard(a, stacks([widget(3), widget(1), widget(2, { stack: 1 })]))).toBe(false);
    expect(sameDashboard(a, stacks([widget(1), widget(2, { stack: 2 }), widget(3)]))).toBe(false);
  });
});

describe("one Widget's options", () => {
  test("the edit names one Widget by id and its options", () => {
    expect(parseOptionsEdit({ options: { id: id(1), options: { show: 5 } } })).toEqual({ ok: true, value: { id: id(1), options: { show: 5 } } });
    expect(parseOptionsEdit({ options: { id: id(1), options: {} }, other: 1 })).toEqual({ ok: false, message: errors.oneChange });
    expect(parseOptionsEdit({ remove: id(1) })).toEqual({ ok: false, message: errors.unknownChange("remove") });
    expect(parseOptionsEdit({ options: { id: "nope", options: {} } })).toEqual({ ok: false, message: errors.id });
    expect(parseOptionsEdit({ options: { id: id(1), options: [] } })).toEqual({ ok: false, message: errors.options });
  });

  const view = widget(1, { kind: "savedView", options: { view: null, show: 5 } });
  const dashboard = layout([widget(2), view]);

  test("options merge into the Widget's own, others untouched", () => {
    const result = setWidgetOptions(dashboard, view.id, { show: 10 });
    expect(result).toEqual({ ok: true, value: layout([widget(2), { ...view, options: { view: null, show: 10 } }]) });
    expect(result.ok && result.value.widgets[0]).toBe(dashboard.widgets[0]);
  });

  test("options it already has give back the same object", () => {
    const result = setWidgetOptions(dashboard, view.id, { show: 5, view: null });
    expect(result.ok && result.value).toBe(dashboard);
  });

  test("a missing Widget or bad options are refused", () => {
    expect(setWidgetOptions(dashboard, id(9), {})).toEqual({ ok: false, refusal: "gone", message: errors.gone });
    expect(setWidgetOptions(dashboard, view.id, { show: 7 })).toEqual({ ok: false, refusal: "invalid", message: copy.dashboard.kinds.savedView.errors.show });
  });

  test("Hide When Empty is kept on every kind and must be on or off", () => {
    expect(setWidgetOptions(dashboard, view.id, { hideEmpty: true })).toEqual({ ok: true, value: layout([widget(2), { ...view, options: { view: null, show: 5, hideEmpty: true } }]) });
    expect(setWidgetOptions(dashboard, id(2), { hideEmpty: false })).toEqual({ ok: true, value: layout([{ ...widget(2), options: { hideEmpty: false } }, view]) });
    expect(setWidgetOptions(dashboard, id(2), { hideEmpty: "yes" })).toEqual({ ok: false, refusal: "invalid", message: errors.hideEmpty });
  });
});
