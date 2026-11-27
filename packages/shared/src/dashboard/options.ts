import { dashboard } from "../copy/dashboard.js";
import { isUuid } from "../ids.js";
import { cleanText, fail, isRecord, ok, own, type ParseResult, tooLong } from "../parse.js";
import { parseRichText, type RichText } from "../rich-text/rich-text.js";
import { showChoices } from "./show.js";

type OptionReader = (value: unknown) => ParseResult<unknown>;

export const stickyNoteLimits = { text: 2_000, bytes: 32 * 1024, title: 60 } as const;

const note = dashboard.kinds.stickyNote;

const encoder = new TextEncoder();

const emptyParagraph = (node: unknown) => isRecord(node) && node.type === "paragraph" && node.content === undefined;

export function stickyNoteText(value: unknown): ParseResult<RichText | null> {
  const parsed = parseRichText(note.options.text, value);
  if (!parsed.ok || parsed.value === null) return parsed;
  const { doc, text } = parsed.value;
  const content = doc.content ?? [];
  let end = content.length;
  while (end > 1 && emptyParagraph(content[end - 1])) end--;
  const dropped = content.length - end;
  return ok({ doc: dropped === 0 ? doc : { ...doc, content: content.slice(0, end) }, text: text.slice(0, text.length - dropped) });
}

function noteText(value: unknown): ParseResult<unknown> {
  const parsed = stickyNoteText(value);
  if (!parsed.ok || parsed.value === null) return parsed;
  const { doc, text } = parsed.value;
  if (text.length > stickyNoteLimits.text) return fail(tooLong(note.options.text, stickyNoteLimits.text));
  if (encoder.encode(JSON.stringify(doc)).length > stickyNoteLimits.bytes) return fail(note.errors.tooBig);
  return ok(doc);
}

function noteColor(value: unknown): ParseResult<unknown> {
  return value === null || isUuid(value) ? ok(value) : fail(note.errors.color);
}

export const cleanTitle = (title: string) => cleanText(title.replace(/\s*[\r\n]+\s*/g, " "));

function noteTitle(value: unknown): ParseResult<unknown> {
  if (value === null) return ok(null);
  if (typeof value !== "string") return fail(note.errors.title);
  const title = cleanTitle(value);
  if (title.length > stickyNoteLimits.title) return fail(tooLong(note.options.title, stickyNoteLimits.title));
  return ok(title === "" ? null : title);
}

const savedView = dashboard.kinds.savedView;

const viewOf = (value: unknown): ParseResult<unknown> => (value === null || isUuid(value) ? ok(value) : fail(savedView.errors.view));

const showOf = (value: unknown): ParseResult<unknown> => (showChoices.includes(value as never) ? ok(value) : fail(savedView.errors.show));

export const widgetOptionReaders: Readonly<Record<string, Readonly<Record<string, OptionReader>>>> = {
  stickyNote: { text: noteText, color: noteColor, title: noteTitle },
  savedView: { view: viewOf, show: showOf },
};

interface NameOptions {
  title?: string;
  firstLine?: string;
  view?: string;
}

export const widgetNameOptions: Readonly<Record<string, NameOptions>> = { stickyNote: { title: "title", firstLine: "text" }, savedView: { view: "view" } };

export function widgetViewId(widget: { kind: string; options: Readonly<Record<string, unknown>> }): string | null {
  const key = own(widgetNameOptions, widget.kind)?.view;
  const id = key === undefined ? undefined : widget.options[key];
  return isUuid(id) ? id : null;
}

export function parseWidgetOptions(kind: string, options: Record<string, unknown>): ParseResult<Record<string, unknown>> {
  const readers = own(widgetOptionReaders, kind);
  if (!readers) return ok(options);
  const read: [string, unknown][] = [];
  for (const [key, value] of Object.entries(options)) {
    const reader = own(readers, key);
    const parsed = reader ? reader(value) : ok(value);
    if (!parsed.ok) return parsed;
    read.push([key, parsed.value]);
  }
  return ok(Object.fromEntries(read));
}
