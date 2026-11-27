import { describe, expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { tooLong } from "../parse.js";
import { parseWidgetOptions, stickyNoteLimits } from "./options.js";
import { showChoices } from "./show.js";

const words = copy.dashboard.kinds.stickyNote;
const paragraph = (...content: object[]) => ({ type: "paragraph", content });
const text = (value: string, marks?: object[]) => ({ type: "text", text: value, ...(marks ? { marks } : {}) });
const doc = (...content: object[]) => ({ type: "doc", content });
const note = (options: Record<string, unknown>) => parseWidgetOptions("stickyNote", options);
const refused = (message: string) => ({ ok: false, message });
const color = "0190a1b2-0000-7000-8000-0000000000c1";

describe("a Sticky Note's text", () => {
  test("is stored as the normalized document", () => {
    const sent = { type: "doc", content: [{ type: "paragraph", attrs: { stray: 1 }, content: [text("Call Dana")] }] };
    expect(note({ text: sent })).toEqual({ ok: true, value: { text: doc(paragraph(text("Call Dana"))) } });
  });

  test("an empty document or null is stored as null", () => {
    expect(note({ text: doc(paragraph()) })).toEqual({ ok: true, value: { text: null } });
    expect(note({ text: null })).toEqual({ ok: true, value: { text: null } });
  });

  test("drops empty lines at the end, which then do not count, and keeps the rest", () => {
    expect(note({ text: doc(paragraph(), paragraph(text("Call Dana")), paragraph(), paragraph()) })).toEqual({ ok: true, value: { text: doc({ type: "paragraph" }, paragraph(text("Call Dana"))) } });
    expect(note({ text: doc(paragraph(text("a".repeat(stickyNoteLimits.text))), paragraph(), paragraph()) }).ok).toBe(true);
  });

  test("may hold exactly the plain text limit", () => {
    expect(note({ text: doc(paragraph(text("a".repeat(stickyNoteLimits.text)))) }).ok).toBe(true);
  });

  test.each<[string, unknown, string]>([
    ["a link that runs script", doc(paragraph(text("Dana", [{ type: "link", attrs: { href: "javascript:alert(1)" } }]))), copy.server.richTextError(words.options.text)],
    ["not a document", "Call Dana", copy.server.richTextError(words.options.text)],
    ["a node the editor does not know", doc({ type: "table" }), copy.server.richTextError(words.options.text)],
    ["over the plain text limit", doc(paragraph(text("a".repeat(stickyNoteLimits.text + 1)))), tooLong(words.options.text, stickyNoteLimits.text)],
    [
      "a short text bloated past the stored size",
      doc(paragraph(...Array.from({ length: 800 }, (_, n) => text("ab", n % 2 ? [{ type: "bold" }] : [{ type: "italic" }, { type: "strike" }])))),
      words.errors.tooBig,
    ],
  ])("is refused when %s", (_, value, message) => {
    expect(note({ text: value })).toEqual(refused(message));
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

describe("a Sticky Note's title", () => {
  test("is one trimmed line, null when blank", () => {
    expect(note({ title: "  Scratch\n pad " })).toEqual({ ok: true, value: { title: "Scratch pad" } });
    expect(note({ title: "   " })).toEqual({ ok: true, value: { title: null } });
    expect(note({ title: null })).toEqual({ ok: true, value: { title: null } });
    expect(note({ title: "a".repeat(stickyNoteLimits.title) }).ok).toBe(true);
  });

  test("is refused when not text or too long", () => {
    expect(note({ title: 4 })).toEqual(refused(words.errors.title));
    expect(note({ title: "a".repeat(stickyNoteLimits.title + 1) })).toEqual(refused(tooLong(words.options.title, stickyNoteLimits.title)));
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

test("keys and kinds with no reader pass as sent", () => {
  expect(note({ text: null, other: "x" })).toEqual({ ok: true, value: { text: null, other: "x" } });
  expect(parseWidgetOptions("quiet", { show: "lots", text: 4 })).toEqual({ ok: true, value: { show: "lots", text: 4 } });
  expect(parseWidgetOptions("constructor", { text: 4 })).toEqual({ ok: true, value: { text: 4 } });
});

test("every refusal has its own text", () => {
  const texts = [copy.server.richTextError(words.options.text), tooLong(words.options.text, 1), words.errors.tooBig, words.errors.color, words.errors.title, tooLong(words.options.title, 1)];
  expect(new Set(texts).size).toBe(texts.length);
});
