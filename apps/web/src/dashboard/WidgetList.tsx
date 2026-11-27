import { copy, entityTypeOf } from "@nextrole/shared";
import type { ReactNode } from "react";
import { LinkedRecordRow, RowWhen } from "../links/LinkedRecordRow";
import { WidgetEmpty } from "./WidgetEmpty";

interface WidgetListProps<Item> {
  items: readonly Item[];
  show: number;
  total?: number;
  empty: { title: string; description: string };
  more?: ((shown: number, total: number) => string) | null;
  children: (item: Item) => ReactNode;
}

export function WidgetList<Item>({ items, show, total = items.length, empty, more = copy.dashboard.more, children }: WidgetListProps<Item>) {
  if (items.length === 0) return <WidgetEmpty title={empty.title} description={empty.description} />;
  const shown = items.slice(0, show);
  return (
    <>
      <ul className="flex flex-col">{shown.map(children)}</ul>
      {more && total > shown.length && <p className="border-t px-card py-linked-row-y text-caption text-faint">{more(shown.length, total)}</p>}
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
  return <LinkedRecordRow type={type} id={record.id} title={title} subtitle={detail || undefined} twoLines avatar={false} trailing={<RowWhen>{when}</RowWhen>} inCard />;
}
