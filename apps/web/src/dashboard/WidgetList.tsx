import { copy, type EntityType, entityTypeOf } from "@nextrole/shared";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useBelow } from "../hooks/use-below";
import { LinkedRecordRow, RowWhen } from "../links/LinkedRecordRow";
import { WidgetEmpty } from "./WidgetEmpty";

interface WidgetListProps<Item> {
  items: readonly Item[];
  show: number;
  total?: number;
  empty: { title: string; description: string };
  adds?: EntityType;
  more?: ((shown: number, total: number) => string) | null;
  children: (item: Item) => ReactNode;
}

export function WidgetList<Item>({ items, show, total = items.length, empty, adds, more = copy.dashboard.more, children }: WidgetListProps<Item>) {
  if (items.length === 0) return <WidgetEmpty title={empty.title} description={empty.description} adds={adds} />;
  const shown = items.slice(0, show);
  return (
    <>
      <ul className="flex flex-col">{shown.map(children)}</ul>
      {more && <WidgetMore shown={shown.length} total={total} more={more} />}
    </>
  );
}

interface WidgetMoreProps {
  shown: number;
  total: number;
  more?: (shown: number, total: number) => string;
  note?: string | undefined;
  end?: ReactNode;
}

const moreLine = "py-linked-row-y text-caption text-faint";

export function WidgetMore({ shown, total, more = copy.dashboard.more, note, end }: WidgetMoreProps) {
  const said = [total > shown && more(shown, total), note].filter(Boolean).join(" ");
  if (end) {
    return (
      <div data-slot="widget-more" className="flex items-center gap-buttons border-t px-card">
        <p className={cn("min-w-0 flex-1", moreLine)}>{said || "\u200b"}</p>
        {end}
      </div>
    );
  }
  if (said === "") return null;
  return <p className={cn("border-t px-card", moreLine)}>{said}</p>;
}

export function WidgetMoreSpace() {
  return (
    <p aria-hidden className={cn("border-t px-card", moreLine)}>
      {"\u200b"}
    </p>
  );
}

export interface WidgetRecordRowProps {
  record: { type: string; id: string };
  title: string;
  detail?: string | null;
  when: string;
}

export function WidgetRecordRow({ record, title, detail, when }: WidgetRecordRowProps) {
  const type = entityTypeOf(record.type);
  const phone = useBelow("md");
  if (!type) return null;
  const lines = phone ? { subtitle: when, note: detail || undefined } : { subtitle: detail || undefined, trailing: <RowWhen>{when}</RowWhen> };
  return <LinkedRecordRow type={type} id={record.id} title={title} {...lines} twoLines avatar={false} inCard />;
}
