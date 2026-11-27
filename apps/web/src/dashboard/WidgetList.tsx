import { copy, type EntityType, entityTypeOf } from "@nextrole/shared";
import { Fragment, type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { useBelow } from "../hooks/use-below";
import { LinkedRecordRow, RowWhen } from "../links/LinkedRecordRow";
import { canMove, enter, handFocus, type ListRow, leave, noMoves, nextRows, type RowMoves, resize, stopMoving } from "./row-motion";
import { WidgetEmpty } from "./WidgetEmpty";
import { type RowWrite, useRowWrite, WidgetRowActions } from "./WidgetRowActions";

interface WidgetListProps<Item> {
  items: readonly Item[];
  rowKey: (item: Item) => string;
  show: number;
  total?: number;
  empty: { title: string; description: string };
  adds?: EntityType;
  more?: ((shown: number, total: number) => string) | null;
  children: (item: Item) => ReactNode;
}

interface Tracked<Item> {
  keys: string;
  rows: readonly ListRow<Item>[];
  moves: RowMoves;
}

export function WidgetList<Item>({ items, rowKey, show, total = items.length, empty, adds, more = copy.dashboard.more, children }: WidgetListProps<Item>) {
  const shown = items.slice(0, show);
  const keys = shown.map(rowKey).join("\n");
  const [tracked, setTracked] = useState<Tracked<Item>>(() => ({ keys, rows: shown.map((item) => ({ key: rowKey(item), item, leaving: false })), moves: noMoves }));
  if (tracked.keys !== keys) setTracked({ keys, ...nextRows(tracked.rows, shown, rowKey) });
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const handled = useRef(tracked.moves);
  const last = useRef<{ empty: boolean; height: number } | null>(null);

  useLayoutEffect(() => {
    const frame = box.current;
    if (!frame) return;
    const isEmpty = tracked.rows.length === 0;
    const before = last.current;
    const swapped = before !== null && before.empty !== isEmpty;
    if (swapped && canMove(frame)) resize(frame, before.height);
    if (handled.current !== tracked.moves) {
      handled.current = tracked.moves;
      move(tracked.rows, tracked.moves, list.current, frame, swapped, (key) =>
        setTracked((now) => ({ ...now, rows: now.rows.filter((row) => !(row.leaving && row.key === key)) })),
      );
    }
    last.current = { empty: isEmpty, height: frame.getBoundingClientRect().height };
  }, [tracked]);

  const current = new Map(shown.map((item) => [rowKey(item), item]));
  return (
    <div ref={box} data-slot="widget-list">
      {tracked.rows.length === 0 ? (
        <WidgetEmpty title={empty.title} description={empty.description} adds={adds} />
      ) : (
        <>
          <ul ref={list} className="flex flex-col">
            {tracked.rows.map((row) => (
              <Fragment key={row.key}>{children(row.leaving ? row.item : (current.get(row.key) ?? row.item))}</Fragment>
            ))}
          </ul>
          {more && <WidgetMore shown={shown.length} total={total} more={more} />}
        </>
      )}
    </div>
  );
}

function move<Item>(rows: readonly ListRow<Item>[], moves: RowMoves, list: HTMLUListElement | null, frame: HTMLElement, swapped: boolean, gone: (key: string) => void) {
  const elements = list ? [...list.children].filter((child): child is HTMLElement => child instanceof HTMLElement) : [];
  const matched = elements.length === rows.length;
  const at = (key: string) => (matched ? elements[rows.findIndex((row) => row.key === key)] : undefined);
  const moving = matched && canMove(frame);
  const allLeaving = rows.every((row) => row.leaving);
  for (const key of moves.leaving) {
    const element = at(key);
    if (!element) {
      gone(key);
      continue;
    }
    const index = rows.findIndex((row) => row.key === key);
    const staying = (from: number, step: number) => {
      for (let i = from; i >= 0 && i < rows.length; i += step) if (!rows[i]?.leaving) return elements[i];
      return undefined;
    };
    handFocus(element, [staying(index + 1, 1), staying(index - 1, -1)], frame.closest<HTMLElement>("[data-slot=widget-body]"));
    element.inert = true;
    element.dataset.leaving = "";
    if (!moving) {
      gone(key);
      continue;
    }
    stopMoving(element);
    leave(element, !allLeaving).addEventListener("finish", () => gone(key));
  }
  if (!moving) return;
  for (const key of moves.entering) {
    const element = at(key);
    if (!element) continue;
    stopMoving(element);
    element.inert = false;
    delete element.dataset.leaving;
    enter(element, { expand: !swapped, afterLeave: moves.leaving.length > 0 });
  }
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
  actions?: ((write: RowWrite) => ReactNode) | undefined;
}

export function WidgetRecordRow({ record, title, detail, when, actions }: WidgetRecordRowProps) {
  const type = entityTypeOf(record.type);
  const phone = useBelow("md");
  const write = useRowWrite();
  if (!type) return null;
  const lines = phone ? { subtitle: when, note: detail || undefined } : { subtitle: detail || undefined, trailing: <RowWhen>{when}</RowWhen> };
  const whenFirst = { "data-when-first": phone || undefined };
  return (
    <LinkedRecordRow
      type={type}
      id={record.id}
      title={title}
      {...lines}
      twoLines
      avatar={false}
      inCard
      item={{ "aria-busy": write.busy || undefined, ...whenFirst }}
      actions={actions && <WidgetRowActions>{actions(write)}</WidgetRowActions>}
    />
  );
}
