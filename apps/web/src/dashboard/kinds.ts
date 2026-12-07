import { type Dashboard, type SourceNames, type Widget, widgetNames } from "@nextrole/shared";
import type { WidgetKind } from "./kind";

const files = import.meta.glob<WidgetKind>(["./kinds/*.tsx", "!./kinds/*.test.tsx"], { eager: true, import: "default" });

export const widgetKinds: readonly WidgetKind[] = Object.values(files);

const knownSlugs = new Set(widgetKinds.map((kind) => kind.slug));

export const withKnownWidgets = (dashboard: Dashboard): Dashboard =>
  dashboard.widgets.every((widget) => knownSlugs.has(widget.kind)) ? dashboard : { ...dashboard, widgets: dashboard.widgets.filter((widget) => knownSlugs.has(widget.kind)) };

export interface ShownWidget {
  widget: Widget;
  kind: WidgetKind;
  title: string;
}

const noNames: SourceNames = new Map();

export function shownWidgets(widgets: readonly Widget[], kinds: readonly WidgetKind[] = widgetKinds, names: SourceNames = noNames): ShownWidget[] {
  const bySlug = new Map(kinds.map((kind) => [kind.slug, kind]));
  const known = widgets.flatMap((widget) => {
    const kind = bySlug.get(widget.kind);
    return kind ? [{ widget, kind }] : [];
  });
  const titles = widgetNames(
    known.map(({ widget }) => widget),
    names,
    (widget) => bySlug.get(widget.kind)?.words.title,
  );
  return known.map((shown, at) => ({ ...shown, title: titles[at]?.text ?? shown.kind.words.title }));
}
