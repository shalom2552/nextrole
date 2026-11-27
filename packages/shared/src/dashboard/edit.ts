import { dashboard as words } from "../copy/dashboard.js";
import { isUuid } from "../ids.js";
import { fail, isRecord, ok, type ParseResult } from "../parse.js";
import {
  dashboardWidgetLimit,
  isWidgetKind,
  isWidgetSpan,
  readWidget,
  type StoredDashboard,
  storedWidgets,
  type Widget,
  type WidgetSpan,
  widgetSpans,
} from "./layout.js";
import { parseWidgetOptions } from "./options.js";
import { isPresetKey, type PresetKey } from "./presets.js";

export interface WidgetDraft {
  kind: string;
  span: WidgetSpan;
  options: Record<string, unknown>;
}

export type DashboardEdit =
  | { add: WidgetDraft }
  | { remove: string }
  | { move: { id: string; to: string } }
  | { resize: { id: string; span: WidgetSpan } }
  | { options: { id: string; options: Record<string, unknown> } }
  | { preset: PresetKey };

type KeysOf<T> = T extends unknown ? keyof T : never;
type EditKey = KeysOf<DashboardEdit>;
type EditValue<Key extends EditKey> = Extract<DashboardEdit, Record<Key, unknown>>[Key];

export type WidgetEdit = Exclude<DashboardEdit, { add: WidgetDraft } | { preset: PresetKey }>;

export const refusalStatus = { gone: 404, full: 400, invalid: 400 } as const;

export type EditResult = { ok: true; value: StoredDashboard } | { ok: false; refusal: keyof typeof refusalStatus; message: string };

const { errors } = words;

const spanError = errors.span(Math.max(...widgetSpans));

function readId(value: unknown): ParseResult<string> {
  return isUuid(value) ? ok(value) : fail(errors.id);
}

function readTarget(value: unknown): ParseResult<string> {
  if (!isRecord(value)) return fail(errors.id);
  return readId(value.id);
}

const readers: { [Key in EditKey]: (value: unknown) => ParseResult<EditValue<Key>> } = {
  add: (value) => {
    if (!isRecord(value)) return fail(errors.add);
    const { kind, span, options } = value;
    if (!isWidgetKind(kind)) return fail(errors.kind);
    if (!isWidgetSpan(span)) return fail(spanError);
    if (!isRecord(options)) return fail(errors.options);
    return ok({ kind, span, options });
  },
  remove: readId,
  move: (value) => {
    const id = readTarget(value);
    if (!id.ok) return id;
    const { to } = value as Record<string, unknown>;
    return isUuid(to) ? ok({ id: id.value, to }) : fail(errors.moveTo);
  },
  resize: (value) => {
    const id = readTarget(value);
    if (!id.ok) return id;
    const { span } = value as Record<string, unknown>;
    return isWidgetSpan(span) ? ok({ id: id.value, span }) : fail(spanError);
  },
  options: (value) => {
    const id = readTarget(value);
    if (!id.ok) return id;
    const { options } = value as Record<string, unknown>;
    return isRecord(options) ? ok({ id: id.value, options }) : fail(errors.options);
  },
  preset: (value) => (isPresetKey(value) ? ok(value) : fail(errors.preset(String(value)))),
};

export function parseDashboardEdit(input: unknown): ParseResult<DashboardEdit> {
  if (!isRecord(input)) return fail(errors.oneChange);
  const keys = Object.keys(input);
  const [key] = keys;
  if (key === undefined || keys.length > 1) return fail(errors.oneChange);
  if (!Object.hasOwn(readers, key)) return fail(errors.unknownChange(key));
  const read = readers[key as EditKey](input[key]);
  return read.ok ? ok({ [key]: read.value } as DashboardEdit) : read;
}

function editedWidgetId(edit: WidgetEdit): string {
  if ("remove" in edit) return edit.remove;
  if ("move" in edit) return edit.move.id;
  if ("resize" in edit) return edit.resize.id;
  return edit.options.id;
}

export function widgetIndex(widgets: readonly unknown[], id: string): number {
  return widgets.findIndex((entry) => readWidget(entry)?.id === id);
}

export function widgetOf(stored: StoredDashboard, edit: WidgetEdit): { at: number; entry: Record<string, unknown>; widget: Widget } | null {
  const widgets = storedWidgets(stored);
  const at = widgetIndex(widgets, editedWidgetId(edit));
  const entry = widgets[at];
  const widget = readWidget(entry);
  return widget ? { at, entry: entry as Record<string, unknown>, widget } : null;
}

const gone: EditResult = { ok: false, refusal: "gone", message: errors.gone };

const invalid = (message: string): EditResult => ({ ok: false, refusal: "invalid", message });

const same = (stored: StoredDashboard): EditResult => ({ ok: true, value: stored });

export function applyEdit(stored: StoredDashboard, edit: DashboardEdit, newId: () => string = () => crypto.randomUUID()): EditResult {
  const widgets = storedWidgets(stored);
  const written = (next: Partial<StoredDashboard>): EditResult => ({ ok: true, value: { ...stored, ...next } });

  if ("add" in edit) {
    if (widgets.length >= dashboardWidgetLimit) return { ok: false, refusal: "full", message: errors.full(dashboardWidgetLimit) };
    const { kind, span } = edit.add;
    const options = parseWidgetOptions(kind, edit.add.options);
    if (!options.ok) return invalid(options.message);
    return written({ widgets: [...widgets, { id: newId(), kind, span, options: options.value }] });
  }
  if ("preset" in edit) return edit.preset === stored.preset ? same(stored) : written({ preset: edit.preset });

  const found = widgetOf(stored, edit);
  if (!found) return gone;
  const { at, entry, widget } = found;

  if ("remove" in edit) return written({ widgets: widgets.toSpliced(at, 1) });
  if ("move" in edit) {
    const to = widgetIndex(widgets, edit.move.to);
    if (to < 0) return gone;
    if (to === at) return same(stored);
    return written({ widgets: widgets.toSpliced(at, 1).toSpliced(to, 0, entry) });
  }
  if ("resize" in edit) {
    const { span } = edit.resize;
    if (span === widget.span) return same(stored);
    return written({ widgets: widgets.with(at, { ...entry, span }) });
  }
  const options = parseWidgetOptions(widget.kind, edit.options.options);
  if (!options.ok) return invalid(options.message);
  const given = Object.entries(options.value);
  if (given.every(([key, value]) => Object.hasOwn(widget.options, key) && JSON.stringify(widget.options[key]) === JSON.stringify(value))) return same(stored);
  return written({ widgets: widgets.with(at, { ...entry, options: { ...widget.options, ...options.value } }) });
}
