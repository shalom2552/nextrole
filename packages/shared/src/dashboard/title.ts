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

type KindTitle = (kind: string) => string | undefined;

const copyTitle: KindTitle = (kind) => own<{ title: string }>(dashboard.kinds, kind)?.title;

function baseName(kind: string, kindTitle: string, options: Readonly<Record<string, unknown>>): WidgetName {
  const keys = own(widgetNameOptions, kind);
  const title = keys ? options[keys.title] : undefined;
  const cleaned = typeof title === "string" ? cleanTitle(title) : "";
  if (cleaned !== "") return { text: cleaned, own: true };
  const line = keys ? shortened(richTextFirstLine(options[keys.firstLine]), firstLineLength) : "";
  if (line !== "") return { text: line, own: true };
  return { text: kindTitle, own: false };
}

export function widgetNames(widgets: readonly { kind: string; options: Readonly<Record<string, unknown>> }[], kindTitle: KindTitle = copyTitle): WidgetName[] {
  const bases = widgets.map((widget) => {
    const title = kindTitle(widget.kind);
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
