import { dashboard } from "../copy/dashboard.js";
import { shortened } from "../copy/format.js";
import { own } from "../parse.js";
import { richTextFirstLine } from "../rich-text/rich-text.js";
import { cleanTitle, widgetNameOptions } from "./options.js";

export interface WidgetName {
  text: string;
  own: boolean;
}

const firstLineLength = 32;

interface NamedWidget {
  kind: string;
  options: Readonly<Record<string, unknown>>;
}

type BaseTitle<Widget extends NamedWidget> = (widget: Widget) => string | undefined;

const copyTitle = (kind: string) => own<{ title: string }>(dashboard.kinds, kind)?.title;

const kindTitle = (widget: NamedWidget) => copyTitle(widget.kind);

function baseName(kind: string, fallback: string, options: Readonly<Record<string, unknown>>): WidgetName {
  const keys = own(widgetNameOptions, kind);
  const title = keys ? options[keys.title] : undefined;
  const cleaned = typeof title === "string" ? cleanTitle(title) : "";
  if (cleaned !== "") return { text: cleaned, own: true };
  const line = keys ? shortened(richTextFirstLine(options[keys.firstLine]), firstLineLength) : "";
  if (line !== "") return { text: line, own: true };
  return { text: fallback, own: false };
}

export function widgetNames<Widget extends NamedWidget>(widgets: readonly Widget[], baseTitle: BaseTitle<Widget> = kindTitle): WidgetName[] {
  const bases = widgets.map((widget) => {
    const title = baseTitle(widget);
    return title === undefined ? null : baseName(widget.kind, title, widget.options);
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
