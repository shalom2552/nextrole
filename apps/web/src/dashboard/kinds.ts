import { copy, ownWidgetTitle, type Widget } from "@nextrole/shared";
import type { WidgetKind, WidgetOptionValues } from "./kind";

const files = import.meta.glob<WidgetKind>(["./kinds/*.tsx", "!./kinds/*.test.tsx"], { eager: true, import: "default" });

export const widgetKinds: readonly WidgetKind[] = Object.values(files);

export interface ShownWidget {
  widget: Widget;
  kind: WidgetKind;
  nth?: number;
}

export const opensOnAdd = (slug: string) => widgetKinds.some((kind) => kind.slug === slug && kind.opensOnAdd === true);

const storedTitle = ({ widget, kind }: ShownWidget) => ownWidgetTitle(kind.slug, widget.options) ?? kind.words.title;

export function shownTitle(shown: ShownWidget): string {
  const title = storedTitle(shown);
  return shown.nth && shown.nth > 1 ? copy.dashboard.nth(title, shown.nth) : title;
}

const noTitle = () => undefined;

export function useWidgetTitle(shown: ShownWidget, options: WidgetOptionValues): string {
  const useTitle = shown.kind.useTitle ?? noTitle;
  return useTitle(options) ?? shownTitle(shown);
}

export function shownWidgets(widgets: readonly Widget[], kinds: readonly WidgetKind[] = widgetKinds): ShownWidget[] {
  const bySlug = new Map(kinds.map((kind) => [kind.slug, kind]));
  const seen = new Map<string, number>();
  return widgets.flatMap((widget) => {
    const kind = bySlug.get(widget.kind);
    if (!kind) return [];
    const title = storedTitle({ widget, kind });
    const nth = (seen.get(title) ?? 0) + 1;
    seen.set(title, nth);
    return [{ widget, kind, nth }];
  });
}
