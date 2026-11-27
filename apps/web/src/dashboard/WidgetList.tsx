import { copy, entityTypeOf } from "@nextrole/shared";
import type { ReactNode } from "react";
import { LinkedRecordRow } from "../links/LinkedRecordRow";
import { WidgetEmpty } from "./WidgetEmpty";

interface WidgetListProps<Item> {
  items: readonly Item[];
  show: number;
  empty: { title: string; description: string };
  more?: (shown: number, total: number) => string;
  children: (item: Item) => ReactNode;
}

export function WidgetList<Item>({ items, show, empty, more = copy.dashboard.more, children }: WidgetListProps<Item>) {
  if (items.length === 0) return <WidgetEmpty title={empty.title} description={empty.description} />;
  const shown = items.slice(0, show);
  return (
    <>
      <ul className="flex flex-col">{shown.map(children)}</ul>
      {items.length > shown.length && <p className="border-t px-card py-linked-row-y text-caption text-faint">{more(shown.length, items.length)}</p>}
    </>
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
  if (!type) return null;
  return (
    <LinkedRecordRow
      type={type}
      id={record.id}
      title={title}
      subtitle={detail || undefined}
      twoLines
      avatar={false}
      trailing={<span className="truncate text-caption text-muted-foreground">{when}</span>}
      inCard
    />
  );
}
