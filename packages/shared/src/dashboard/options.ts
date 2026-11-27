import { dashboard } from "../copy/dashboard.js";
import { isUuid } from "../ids.js";
import { cleanText, fail, ok, type ParseResult, tooLong } from "../parse.js";
import { parseRichText } from "../rich-text/rich-text.js";

type OptionReader = (value: unknown) => ParseResult<unknown>;

export const stickyNoteLimits = { text: 2_000, bytes: 32 * 1024, title: 60 } as const;

const note = dashboard.kinds.stickyNote;

const encoder = new TextEncoder();

function noteText(value: unknown): ParseResult<unknown> {
  const parsed = parseRichText(note.options.text, value);
  if (!parsed.ok || parsed.value === null) return parsed;
  const { doc, text } = parsed.value;
  if (text.length > stickyNoteLimits.text) return fail(tooLong(note.options.text, stickyNoteLimits.text));
  if (encoder.encode(JSON.stringify(doc)).length > stickyNoteLimits.bytes) return fail(note.errors.tooBig);
  return ok(doc);
}

function noteColor(value: unknown): ParseResult<unknown> {
  return value === null || isUuid(value) ? ok(value) : fail(note.errors.color);
}

function noteTitle(value: unknown): ParseResult<unknown> {
  if (value === null) return ok(null);
  if (typeof value !== "string") return fail(note.errors.title);
  const title = cleanText(value.replace(/\s*[\r\n]+\s*/g, " "));
  if (title.length > stickyNoteLimits.title) return fail(tooLong(note.options.title, stickyNoteLimits.title));
  return ok(title === "" ? null : title);
}

export const widgetOptionReaders: Readonly<Record<string, Readonly<Record<string, OptionReader>>>> = {
  stickyNote: { text: noteText, color: noteColor, title: noteTitle },
};

export const widgetTitleOptions: Readonly<Record<string, string>> = { stickyNote: "title" };

export function parseWidgetOptions(kind: string, options: Record<string, unknown>): ParseResult<Record<string, unknown>> {
  const readers = Object.hasOwn(widgetOptionReaders, kind) ? widgetOptionReaders[kind] : undefined;
  if (!readers) return ok(options);
  const read: [string, unknown][] = [];
  for (const [key, value] of Object.entries(options)) {
    const reader = Object.hasOwn(readers, key) ? readers[key] : undefined;
    const parsed = reader ? reader(value) : ok(value);
    if (!parsed.ok) return parsed;
    read.push([key, parsed.value]);
  }
  return ok(Object.fromEntries(read));
}
