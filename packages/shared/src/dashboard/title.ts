import { dashboard } from "../copy/dashboard.js";
import { own } from "../parse.js";
import { widgetNamedBy } from "./options.js";

interface WidgetName {
  text: string;
  own: boolean;
}

export interface NamedWidget {
  kind: string;
  options: Readonly<Record<string, unknown>>;
}

type BaseTitle<Widget extends NamedWidget> = (widget: Widget) => string | undefined;

export type SourceNames = ReadonlyMap<string, string>;

const noNames: SourceNames = new Map();

const copyTitle = (kind: string) => own<{ title: string }>(dashboard.kinds, kind)?.title;

const kindTitle = (widget: NamedWidget) => copyTitle(widget.kind);

function baseName(widget: NamedWidget, fallback: string, names: SourceNames): WidgetName {
  const named = widgetNamedBy(widget);
  const name = named === null ? undefined : names.get(named.id);
  return name === undefined || name === "" ? { text: fallback, own: false } : { text: name, own: true };
}

export function widgetNames<Widget extends NamedWidget>(widgets: readonly Widget[], names: SourceNames = noNames, baseTitle: BaseTitle<Widget> = kindTitle): WidgetName[] {
  const bases = widgets.map((widget) => {
    const title = baseTitle(widget);
    return title === undefined ? null : baseName(widget, title, names);
  });
  const key = (text: string) => text.toLocaleLowerCase("en-US");
  const taken = new Set(bases.flatMap((base) => (base ? [key(base.text)] : [])));
  const used = new Set<string>();
  const free = (text: string) => !taken.has(key(text)) && !used.has(key(text));
  return bases.map((base) => {
    if (!base) return { text: dashboard.unknownKind, own: false };
    let text = base.text;
    if (used.has(key(text))) {
      let n = 2;
      while (!free(dashboard.nth(base.text, n))) n++;
      text = dashboard.nth(base.text, n);
    }
    used.add(key(text));
    return { ...base, text };
  });
}

export function widgetLabelName(kind: string, name: WidgetName): string {
  const title = copyTitle(kind);
  return name.own && title ? dashboard.changes.named(title, name.text) : name.text;
}
