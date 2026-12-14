import { dashboard } from "../copy/dashboard.js";
import { isUuid } from "../ids.js";
import { fail, ok, own, type ParseResult } from "../parse.js";
import { noteHeights, showChoices } from "./show.js";

type OptionReader = (value: unknown) => ParseResult<unknown>;

const { stickyNote, savedView } = dashboard.kinds;

const idOrNull =
  (message: string): OptionReader =>
  (value) =>
    value === null || isUuid(value) ? ok(value) : fail(message);

const showOf = (value: unknown): ParseResult<unknown> => (showChoices.includes(value as never) ? ok(value) : fail(savedView.errors.show));

const heightOf = (value: unknown): ParseResult<unknown> => (noteHeights.includes(value as never) ? ok(value) : fail(stickyNote.errors.height));

const widgetOptionReaders: Readonly<Record<string, Readonly<Record<string, OptionReader>>>> = {
  stickyNote: { note: idOrNull(stickyNote.errors.note), height: heightOf },
  savedView: { view: idOrNull(savedView.errors.view), show: showOf },
};

export type NameSource = "views" | "notes";

const nameOptions: Readonly<Record<string, { key: string; source: NameSource }>> = {
  savedView: { key: "view", source: "views" },
  stickyNote: { key: "note", source: "notes" },
};

export function widgetNamedBy(widget: { kind: string; options: Readonly<Record<string, unknown>> }): { source: NameSource; id: string } | null {
  const named = own(nameOptions, widget.kind);
  const id = named === undefined ? undefined : widget.options[named.key];
  return named && isUuid(id) ? { source: named.source, id } : null;
}

export function parseWidgetOptions(kind: string, options: Record<string, unknown>): ParseResult<Record<string, unknown>> {
  const readers = own(widgetOptionReaders, kind);
  if (!readers) return ok(options);
  const read: [string, unknown][] = [];
  for (const [key, value] of Object.entries(options)) {
    const reader = own(readers, key);
    if (!reader) continue;
    const parsed = reader(value);
    if (!parsed.ok) return parsed;
    read.push([key, parsed.value]);
  }
  return ok(Object.fromEntries(read));
}
