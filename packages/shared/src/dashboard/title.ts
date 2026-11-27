import { dashboard } from "../copy/dashboard.js";

export interface WidgetTitleWords {
  readonly title: string;
  readonly titleBy?: { readonly option: string; readonly titles: Readonly<Record<string, string>> };
}

export function widgetTitle({ title, titleBy }: WidgetTitleWords, options: Readonly<Record<string, unknown>>): string {
  if (!titleBy) return title;
  const value = options[titleBy.option];
  return typeof value === "string" && Object.hasOwn(titleBy.titles, value) ? (titleBy.titles[value] ?? title) : title;
}

export function storedWidgetTitle(kind: string, options: Readonly<Record<string, unknown>>): string {
  const { kinds, unknownKind } = dashboard;
  return Object.hasOwn(kinds, kind) ? widgetTitle(kinds[kind as keyof typeof kinds], options) : unknownKind;
}
