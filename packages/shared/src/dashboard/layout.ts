import { isUuid } from "../ids.js";
import { isRecord } from "../parse.js";
import { defaultDashboard } from "./default.js";
import { type DashboardPreset, type PresetKey, presetOf } from "./presets.js";

export const widgetSpans = [1, 2, 3] as const;

export type WidgetSpan = (typeof widgetSpans)[number];

export interface Widget {
  id: string;
  kind: string;
  span: WidgetSpan;
  options: Record<string, unknown>;
}

export interface DashboardLayout {
  preset: PresetKey;
  widgets: Widget[];
}

export interface Dashboard extends DashboardLayout {
  custom: boolean;
}

export interface StoredDashboard {
  preset: string;
  widgets: readonly unknown[];
}

export const dashboardWidgetLimit = 40;

const kindPattern = /^[a-z][a-zA-Z0-9]{0,39}$/;

export function isWidgetKind(value: unknown): value is string {
  return typeof value === "string" && kindPattern.test(value);
}

export function isWidgetSpan(value: unknown): value is WidgetSpan {
  return widgetSpans.includes(value as WidgetSpan);
}

export function readWidget(value: unknown): Widget | null {
  if (!isRecord(value)) return null;
  const { id, kind, span, options } = value;
  if (!isUuid(id) || !isWidgetKind(kind) || !isWidgetSpan(span) || !isRecord(options)) return null;
  return { id, kind, span, options };
}

export function storedWidgets(stored: { widgets: unknown }): readonly unknown[] {
  return Array.isArray(stored.widgets) ? stored.widgets : [];
}

export function readDashboard(stored: { preset: unknown; widgets: unknown } | null): Dashboard {
  if (stored === null) return { ...defaultDashboard, custom: false };
  const seen = new Set<string>();
  const widgets: Widget[] = [];
  for (const entry of storedWidgets(stored)) {
    const widget = readWidget(entry);
    if (!widget || seen.has(widget.id)) continue;
    seen.add(widget.id);
    widgets.push(widget);
  }
  return { preset: presetOf(stored.preset).key, widgets, custom: true };
}

export function shownSpan(span: WidgetSpan, preset: DashboardPreset): WidgetSpan {
  return Math.min(span, preset.columns.length) as WidgetSpan;
}
