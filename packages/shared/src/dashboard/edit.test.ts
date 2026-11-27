import { describe, expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { applyEdit, type DashboardEdit, parseDashboardEdit } from "./edit.js";
import { dashboardWidgetLimit, type StoredDashboard } from "./layout.js";

const ids = {
  a: "0190a1b2-0000-7000-8000-00000000000a",
  b: "0190a1b2-0000-7000-8000-00000000000b",
  c: "0190a1b2-0000-7000-8000-00000000000c",
  made: "0190a1b2-0000-7000-8000-0000000000ff",
};
const widget = (id: string, span = 1, options: Record<string, unknown> = {}) => ({ id, kind: "quiet", span, options });
const broken = { id: "not-a-uuid", kind: "quiet", span: 1, options: {} };
const layout: StoredDashboard = { preset: "threeEven", widgets: [widget(ids.a), broken, widget(ids.b, 2, { show: 5 }), widget(ids.c)] };
const made = () => ids.made;

const apply = (edit: DashboardEdit, from: StoredDashboard = layout) => {
  const result = applyEdit(from, edit, made);
  if (!result.ok) throw new Error(result.message);
  return result.value;
};
const order = (stored: StoredDashboard) => stored.widgets.map((entry) => (entry as { id: string }).id);

describe("applying an edit", () => {
  test("add puts the Widget at the end with a new id, keeping unreadable ones", () => {
    const next = apply({ add: { kind: "quiet", span: 1, options: { show: 10 } } });
    expect(next.widgets).toEqual([...layout.widgets, widget(ids.made, 1, { show: 10 })]);
    expect(layout.widgets).toHaveLength(4);
  });

  test("add keeps the span asked for, even past the preset's columns", () => {
    expect(apply({ add: { kind: "quiet", span: 3, options: {} } }, { ...layout, preset: "twoEven" }).widgets.at(-1)).toEqual(widget(ids.made, 3));
  });

  test("add is refused once the dashboard is full, unreadable Widgets counted", () => {
    const full = { preset: "threeEven", widgets: [...Array.from({ length: dashboardWidgetLimit - 1 }, () => broken), widget(ids.a)] };
    const result = applyEdit(full, { add: { kind: "quiet", span: 1, options: {} } }, made);
    expect(result).toEqual({ ok: false, refusal: "full", message: copy.dashboard.errors.full(dashboardWidgetLimit) });
  });

  test("remove takes out only that Widget", () => {
    expect(apply({ remove: ids.b }).widgets).toEqual([widget(ids.a), broken, widget(ids.c)]);
  });

  test("move takes the place of the Widget it names, either way, unreadable ones riding along", () => {
    expect(order(apply({ move: { id: ids.a, to: ids.c } }))).toEqual(["not-a-uuid", ids.b, ids.c, ids.a]);
    expect(order(apply({ move: { id: ids.c, to: ids.b } }))).toEqual([ids.a, "not-a-uuid", ids.c, ids.b]);
    expect(order(apply({ move: { id: ids.b, to: ids.a } }))).toEqual([ids.b, ids.a, "not-a-uuid", ids.c]);
  });

  test("resize sets the span asked for, even past the preset's columns", () => {
    expect(apply({ resize: { id: ids.a, span: 3 } }).widgets[0]).toEqual(widget(ids.a, 3));
    expect(apply({ resize: { id: ids.a, span: 3 } }, { ...layout, preset: "wideLeft" }).widgets[0]).toEqual(widget(ids.a, 3));
    expect(apply({ resize: { id: ids.b, span: 3 } }, { ...layout, preset: "twoEven" }).widgets[2]).toEqual(widget(ids.b, 3, { show: 5 }));
  });

  test("options merge into the Widget's own, keeping the others", () => {
    expect(apply({ options: { id: ids.b, options: { kinds: "quiet" } } }).widgets[2]).toEqual(widget(ids.b, 2, { show: 5, kinds: "quiet" }));
  });

  test("preset changes the columns and keeps every span", () => {
    const next = apply({ preset: "twoEven" });
    expect(next).toEqual({ ...layout, preset: "twoEven" });
    expect(apply({ preset: "threeEven" }, next).widgets).toEqual(layout.widgets);
  });

  test("an edit naming a Widget that is not there, or is unreadable, is refused as gone", () => {
    const gone = { ok: false, refusal: "gone", message: copy.dashboard.errors.gone };
    expect(applyEdit(layout, { remove: ids.made }, made)).toEqual(gone);
    expect(applyEdit(layout, { remove: "not-a-uuid" }, made)).toEqual(gone);
    expect(applyEdit(layout, { move: { id: ids.a, to: ids.made } }, made)).toEqual(gone);
    expect(applyEdit(layout, { resize: { id: ids.made, span: 2 } }, made)).toEqual(gone);
    expect(applyEdit(layout, { options: { id: ids.made, options: {} } }, made)).toEqual(gone);
  });
});

describe("an edit that changes nothing answers the same layout", () => {
  test.each<[string, DashboardEdit]>([
    ["a move onto itself", { move: { id: ids.a, to: ids.a } }],
    ["the same span", { resize: { id: ids.b, span: 2 } }],
    ["the same options", { options: { id: ids.b, options: { show: 5 } } }],
    ["no options", { options: { id: ids.b, options: {} } }],
    ["the same preset", { preset: "threeEven" }],
  ])("%s", (_, edit) => {
    expect(apply(edit)).toBe(layout);
  });
});

describe("a kind's stored options", () => {
  const note = { id: ids.a, kind: "stickyNote", span: 1, options: { text: null, color: null } };
  const notes: StoredDashboard = { preset: "threeEven", widgets: [note] };
  const doc = (value: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: value }] }] });
  const sent = (value: string) => ({ type: "doc", content: [{ type: "paragraph", attrs: { stray: 1 }, content: [{ type: "text", text: value }] }] });
  const invalid = (message: string) => ({ ok: false, refusal: "invalid", message });

  test("are stored as their readers return them, on add and on an options edit", () => {
    expect(apply({ add: { kind: "stickyNote", span: 1, options: { text: sent("Hi"), title: " Pad " } } }, notes).widgets.at(-1)).toEqual({
      id: ids.made,
      kind: "stickyNote",
      span: 1,
      options: { text: doc("Hi"), title: "Pad" },
    });
    expect(apply({ options: { id: ids.a, options: { text: sent("Hi") } } }, notes).widgets[0]).toEqual({ ...note, options: { text: doc("Hi"), color: null } });
  });

  test("a refused option refuses the edit as invalid", () => {
    const { errors } = copy.dashboard.kinds.stickyNote;
    expect(applyEdit(notes, { add: { kind: "stickyNote", span: 1, options: { color: "red" } } }, made)).toEqual(invalid(errors.color));
    expect(applyEdit(notes, { options: { id: ids.a, options: { color: "red" } } }, made)).toEqual(invalid(errors.color));
  });

  test("a value that reads the same as the stored one changes nothing", () => {
    const written = apply({ options: { id: ids.a, options: { text: sent("Hi") } } }, notes);
    expect(apply({ options: { id: ids.a, options: { text: sent("Hi") } } }, written)).toBe(written);
    expect(apply({ options: { id: ids.a, options: { text: { type: "doc", content: [{ type: "paragraph" }] } } } }, notes)).toBe(notes);
  });

  test("another kind's options are stored as sent", () => {
    expect(apply({ options: { id: ids.a, options: { text: 4 } } }).widgets[0]).toEqual(widget(ids.a, 1, { text: 4 }));
  });
});

describe("parsing an edit", () => {
  const { errors } = copy.dashboard;
  const parsed = (input: unknown) => parseDashboardEdit(input);

  test("each kind of edit reads as sent", () => {
    const edits: DashboardEdit[] = [
      { add: { kind: "quiet", span: 2, options: { show: 10 } } },
      { remove: ids.a },
      { move: { id: ids.a, to: ids.b } },
      { resize: { id: ids.a, span: 3 } },
      { options: { id: ids.a, options: { show: 20 } } },
      { preset: "wideRight" },
    ];
    for (const edit of edits) expect(parsed(edit)).toEqual({ ok: true, value: edit });
  });

  test("extra keys inside an edit are dropped", () => {
    expect(parsed({ remove: ids.a.toUpperCase() })).toEqual({ ok: true, value: { remove: ids.a.toUpperCase() } });
    expect(parsed({ move: { id: ids.a, to: ids.b, extra: 1 } })).toEqual({ ok: true, value: { move: { id: ids.a, to: ids.b } } });
  });

  test.each<[string, unknown, string]>([
    ["not an object", [], errors.oneChange],
    ["no change", {}, errors.oneChange],
    ["two changes", { remove: ids.a, preset: "twoEven" }, errors.oneChange],
    ["an unknown change", { swap: ids.a }, errors.unknownChange("swap")],
    ["add without a kind", { add: { span: 1, options: {} } }, errors.kind],
    ["add with a kind that is not a slug", { add: { kind: "quiet threads", span: 1, options: {} } }, errors.kind],
    ["a span of 0", { add: { kind: "quiet", span: 0, options: {} } }, errors.span(3)],
    ["a span of 1.5", { resize: { id: ids.a, span: 1.5 } }, errors.span(3)],
    ["options that are a list", { add: { kind: "quiet", span: 1, options: [] } }, errors.options],
    ["options missing", { options: { id: ids.a } }, errors.options],
    ["a remove that is not an id", { remove: "a" }, errors.id],
    ["a move with no id", { move: { to: ids.b } }, errors.id],
    ["a move with no target", { move: { id: ids.a } }, errors.moveTo],
    ["an add that is not an object", { add: "quiet" }, errors.add],
    ["an unknown preset", { preset: "huge" }, errors.preset("huge")],
  ])("%s is refused", (_, input, message) => {
    expect(parsed(input)).toEqual({ ok: false, message });
  });

  test("every refusal has its own text", () => {
    const texts = [errors.oneChange, errors.unknownChange("x"), errors.kind, errors.span(3), errors.options, errors.id, errors.moveTo, errors.add, errors.preset("x"), errors.gone, errors.full(1)];
    expect(new Set(texts).size).toBe(texts.length);
  });
});
