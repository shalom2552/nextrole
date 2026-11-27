import { type ViewNames, type Widget, widgetNames } from "@nextrole/shared";
import type { WidgetKind } from "./kind";

const files = import.meta.glob<WidgetKind>(["./kinds/*.tsx", "!./kinds/*.test.tsx"], { eager: true, import: "default" });

export const widgetKinds: readonly WidgetKind[] = Object.values(files);

export interface ShownWidget {
  widget: Widget;
  kind: WidgetKind;
  title: string;
}

const noViewNames: ViewNames = new Map();

export const opensOnAdd = (slug: string) => widgetKinds.some((kind) => kind.slug === slug && kind.opensOnAdd === true);

export function shownWidgets(widgets: readonly Widget[], kinds: readonly WidgetKind[] = widgetKinds, views: ViewNames = noViewNames): ShownWidget[] {
  const bySlug = new Map(kinds.map((kind) => [kind.slug, kind]));
  const known = widgets.flatMap((widget) => {
    const kind = bySlug.get(widget.kind);
    return kind ? [{ widget, kind }] : [];
  });
  const names = widgetNames(
    known.map(({ widget }) => widget),
    views,
    (widget) => bySlug.get(widget.kind)?.words.title,
  );
  return known.map((shown, at) => ({ ...shown, title: names[at]?.text ?? shown.kind.words.title }));
}
