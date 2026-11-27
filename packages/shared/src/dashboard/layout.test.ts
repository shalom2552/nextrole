import { describe, expect, test } from "vitest";
import { defaultDashboard } from "./default.js";
import { readDashboard, readWidget, shownSpan } from "./layout.js";
import { dashboardPresets, presetOf } from "./presets.js";

const a = { id: "0190a1b2-0000-7000-8000-00000000000a", kind: "needsYou", span: 1, options: { show: 10 } };
const b = { id: "0190a1b2-0000-7000-8000-00000000000b", kind: "needsYou", span: 2, options: {} };

describe("reading a stored dashboard", () => {
  test("no row reads as the default layout, not custom", () => {
    expect(readDashboard(null)).toEqual({ ...defaultDashboard, custom: false });
  });

  test("a row reads as custom with its preset and Widgets in order", () => {
    expect(readDashboard({ preset: "wideCenter", widgets: [b, a] })).toEqual({ preset: "wideCenter", widgets: [b, a], custom: true });
  });

  test("an unreadable Widget is skipped, the rest keep their order", () => {
    const widgets = [a, { ...b, span: 4 }, { ...b, id: "nope" }, { ...b, kind: "" }, { ...b, options: [] }, null, "x", b];
    expect(readDashboard({ preset: "threeEven", widgets }).widgets).toEqual([a, b]);
  });

  test("a second Widget with the same id is skipped", () => {
    expect(readDashboard({ preset: "threeEven", widgets: [a, { ...a, kind: "other" }] }).widgets).toEqual([a]);
  });

  test("a Widget of a kind no code knows is still read, so the web decides", () => {
    expect(readDashboard({ preset: "threeEven", widgets: [{ ...a, kind: "goneKind" }] }).widgets).toHaveLength(1);
  });

  test("an unknown preset reads as the default one, and widgets that are not a list read as none", () => {
    expect(readDashboard({ preset: "huge", widgets: "x" })).toEqual({ preset: defaultDashboard.preset, widgets: [], custom: true });
  });

  test("a Widget's extra keys are dropped on read", () => {
    expect(readWidget({ ...a, extra: true })).toEqual(a);
  });
});

describe("presets", () => {
  test("the five presets, each with one to three columns", () => {
    expect(dashboardPresets.map((preset) => preset.key)).toEqual(["threeEven", "wideCenter", "wideLeft", "wideRight", "twoEven"]);
    for (const preset of dashboardPresets) expect(preset.columns.length).toBeLessThanOrEqual(3);
  });

  test("a span shows clamped to the preset's columns", () => {
    expect(shownSpan(3, presetOf("threeEven"))).toBe(3);
    expect(shownSpan(3, presetOf("twoEven"))).toBe(2);
    expect(shownSpan(1, presetOf("wideLeft"))).toBe(1);
  });

  test("the default layout is Three Even: the three waiting lists side by side, then Pipeline and Recent Interactions full width", () => {
    expect(defaultDashboard.preset).toBe("threeEven");
    expect(defaultDashboard.widgets.map(({ kind, span, options }) => ({ kind, span, options }))).toEqual([
      { kind: "followUpsDue", span: 1, options: {} },
      { kind: "waitingOnMe", span: 1, options: {} },
      { kind: "quiet", span: 1, options: {} },
      { kind: "pipeline", span: 3, options: {} },
      { kind: "recentInteractions", span: 3, options: {} },
    ]);
  });

  test("the default layout's Widget ids are fixed uuids, so an edit can name them", () => {
    expect(readDashboard({ preset: defaultDashboard.preset, widgets: defaultDashboard.widgets }).widgets).toEqual(defaultDashboard.widgets);
    expect(defaultDashboard.widgets.length).toBeGreaterThan(0);
  });
});
