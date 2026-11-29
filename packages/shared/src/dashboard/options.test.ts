import { describe, expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { parseWidgetOptions, widgetNamedBy } from "./options.js";
import { showChoices } from "./show.js";

const words = copy.dashboard.kinds.stickyNote;
const note = (options: Record<string, unknown>) => parseWidgetOptions("stickyNote", options);
const refused = (message: string) => ({ ok: false, message });
const color = "0190a1b2-0000-7000-8000-0000000000c1";
const noteId = "0190a1b2-0000-7000-8000-0000000000d1";

describe("a Sticky Note's note", () => {
  test("is a Note's id or null", () => {
    expect(note({ note: noteId })).toEqual({ ok: true, value: { note: noteId } });
    expect(note({ note: null })).toEqual({ ok: true, value: { note: null } });
  });

  test.each([["Call Dana"], [3], [{ type: "doc" }]])("%j is refused", (value) => {
    expect(note({ note: value })).toEqual(refused(words.errors.note));
  });
});

describe("a Sticky Note's color", () => {
  test("is a color's id or null", () => {
    expect(note({ color })).toEqual({ ok: true, value: { color } });
    expect(note({ color: null })).toEqual({ ok: true, value: { color: null } });
  });

  test.each([["red"], [3], [{}]])("%j is refused", (value) => {
    expect(note({ color: value })).toEqual(refused(words.errors.color));
  });
});

describe("a Saved View Widget's options", () => {
  const viewWords = copy.dashboard.kinds.savedView;
  const view = (options: Record<string, unknown>) => parseWidgetOptions("savedView", options);

  test("name a view by its id, or none, and show one of the Show choices", () => {
    expect(view({ view: color, show: 10 })).toEqual({ ok: true, value: { view: color, show: 10 } });
    expect(view({ view: null })).toEqual({ ok: true, value: { view: null } });
    for (const show of showChoices) expect(view({ show }).ok).toBe(true);
  });

  test.each([["pipeline"], [3], [{}]])("a view of %j is refused", (value) => {
    expect(view({ view: value })).toEqual(refused(viewWords.errors.view));
  });

  test.each([[7], ["10"], [null]])("a Show of %j is refused", (value) => {
    expect(view({ show: value })).toEqual(refused(viewWords.errors.show));
  });
});

test("a kind with readers keeps only the keys it reads, so a Sticky Note's old text and title go", () => {
  expect(note({ note: null, other: "x" })).toEqual({ ok: true, value: { note: null } });
  expect(note({ text: { type: "doc" }, title: "Call Dana", color })).toEqual({ ok: true, value: { color } });
});

test("kinds with no reader pass as sent", () => {
  expect(parseWidgetOptions("quiet", { show: "lots", text: 4 })).toEqual({ ok: true, value: { show: "lots", text: 4 } });
  expect(parseWidgetOptions("constructor", { text: 4 })).toEqual({ ok: true, value: { text: 4 } });
});

test("every refusal has its own text", () => {
  const texts = [words.errors.note, words.errors.color, copy.dashboard.kinds.savedView.errors.view];
  expect(new Set(texts).size).toBe(texts.length);
});

test("a Saved View is named by its view and a Sticky Note by its Note; other kinds and unset ones by nothing", () => {
  const widget = (kind: string, options: Record<string, unknown>) => ({ kind, options });
  expect(widgetNamedBy(widget("savedView", { view: color }))).toEqual({ source: "views", id: color });
  expect(widgetNamedBy(widget("stickyNote", { note: noteId, color }))).toEqual({ source: "notes", id: noteId });
  expect(widgetNamedBy(widget("stickyNote", { note: null }))).toBeNull();
  expect(widgetNamedBy(widget("stickyNote", { text: noteId }))).toBeNull();
  expect(widgetNamedBy(widget("quiet", { view: color }))).toBeNull();
});
