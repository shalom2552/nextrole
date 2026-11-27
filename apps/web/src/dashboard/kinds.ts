import { type Widget, widgetNames } from "@nextrole/shared";
import { createContext, useContext, useLayoutEffect } from "react";
import type { WidgetKind } from "./kind";

const files = import.meta.glob<WidgetKind>(["./kinds/*.tsx", "!./kinds/*.test.tsx"], { eager: true, import: "default" });

export const widgetKinds: readonly WidgetKind[] = Object.values(files);

export interface ShownWidget {
  widget: Widget;
  kind: WidgetKind;
  title: string;
}

export type LiveTitles = ReadonlyMap<string, string>;

const noLiveTitles: LiveTitles = new Map();

export const opensOnAdd = (slug: string) => widgetKinds.some((kind) => kind.slug === slug && kind.opensOnAdd === true);

export function shownWidgets(widgets: readonly Widget[], kinds: readonly WidgetKind[] = widgetKinds, live: LiveTitles = noLiveTitles): ShownWidget[] {
  const bySlug = new Map(kinds.map((kind) => [kind.slug, kind]));
  const known = widgets.flatMap((widget) => {
    const kind = bySlug.get(widget.kind);
    return kind ? [{ widget, kind }] : [];
  });
  const names = widgetNames(
    known.map(({ widget }) => widget),
    (widget) => live.get(widget.id) ?? bySlug.get(widget.kind)?.words.title,
  );
  return known.map((shown, at) => ({ ...shown, title: names[at]?.text ?? shown.kind.words.title }));
}

export const LiveTitle = createContext<(id: string, title: string | undefined) => void>(() => {});

export function useLiveTitle(id: string, title: string | undefined) {
  const tell = useContext(LiveTitle);
  useLayoutEffect(() => tell(id, title), [tell, id, title]);
}
