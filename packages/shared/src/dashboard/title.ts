import { dashboard } from "../copy/dashboard.js";
import { widgetTitleOptions } from "./options.js";

function kindTitle(kind: string): string {
  const { kinds, unknownKind } = dashboard;
  return Object.hasOwn(kinds, kind) ? kinds[kind as keyof typeof kinds].title : unknownKind;
}

export function ownWidgetTitle(kind: string, options: Record<string, unknown>): string | null {
  const key = Object.hasOwn(widgetTitleOptions, kind) ? widgetTitleOptions[kind] : undefined;
  const title = key === undefined ? undefined : options[key];
  return typeof title === "string" && title.trim() !== "" ? title.trim() : null;
}

export function storedWidgetTitle(kind: string, options: Record<string, unknown> = {}): string {
  return ownWidgetTitle(kind, options) ?? kindTitle(kind);
}

export function storedWidgetName(kind: string, options: Record<string, unknown> = {}): string {
  const own = ownWidgetTitle(kind, options);
  return own === null ? kindTitle(kind) : dashboard.changes.named(kindTitle(kind), own);
}
