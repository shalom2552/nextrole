import { type Widget, widgetTitle } from "@nextrole/shared";
import type { WidgetKind } from "./kind";

const files = import.meta.glob<WidgetKind>(["./kinds/*.tsx", "!./kinds/*.test.tsx"], { eager: true, import: "default" });

export const widgetKinds: readonly WidgetKind[] = Object.values(files);

export interface ShownWidget {
  widget: Widget;
  kind: WidgetKind;
}

export const shownTitle = ({ widget, kind }: ShownWidget) => widgetTitle(kind.words, widget.options);

export function shownWidgets(widgets: readonly Widget[], kinds: readonly WidgetKind[] = widgetKinds): ShownWidget[] {
  const bySlug = new Map(kinds.map((kind) => [kind.slug, kind]));
  return widgets.flatMap((widget) => {
    const kind = bySlug.get(widget.kind);
    return kind ? [{ widget, kind }] : [];
  });
}
