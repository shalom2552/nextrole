import { copy, type EntityType, entityTypeOf, type RecordRef } from "@nextrole/shared";
import { createContext, Fragment, type ReactNode, useCallback, useContext, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { useBelow } from "../hooks/use-below";
import { useReaches } from "../hooks/use-main-reaches";
import { LinkedRecordRow, type RowLink, RowWhen } from "../links/LinkedRecordRow";
import { canMove } from "../settings/motion";
import { type Handoff, type ListRow, moveRows, noMoves, nextRows, type RowMoves, resize } from "./row-motion";
import { useKeepHeight } from "./landed";
import { WidgetEmpty } from "./WidgetEmpty";
import { type RowWrite, useRowWrite } from "../components/RowActions";
import type { WhenTone } from "../components/when-tone";

interface WidgetListProps<Item> {
  items: readonly Item[];
  rowKey: (item: Item) => string;
  show: number;
  total?: number;
  empty: { title: string; description?: string };
  adds?: EntityType;
  addSearch?: Readonly<Record<string, string>>;
  addLabel?: string;
  emptyAction?: ReactNode;
  more?: ((shown: number, total: number) => string) | null;
  children: (item: Item) => ReactNode;
}

interface Tracked<Item> {
  keys: string;
  rows: readonly ListRow<Item>[];
  moves: RowMoves;
}

const NarrowRows = createContext(false);

export const useNarrowRows = () => useContext(NarrowRows);

export function WidgetList<Item>({ items, rowKey, show, total = items.length, empty, adds, addSearch, addLabel, emptyAction, more = copy.dashboard.more, children }: WidgetListProps<Item>) {
  const shown = items.slice(0, show);
  const keys = shown.map(rowKey).join("\n");
  const [tracked, setTracked] = useState<Tracked<Item>>(() => ({ keys, rows: shown.map((item) => ({ key: rowKey(item), item, leaving: false })), moves: noMoves }));
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  if (tracked.keys !== keys) {
    setTracked({ keys, ...nextRows(tracked.rows, shown, rowKey) });
  }
  const handled = useRef(tracked.moves);
  const handoffs = useRef(new Map<string, Handoff>());
  const last = useRef<{ empty: boolean; height: number } | null>(null);
  const phone = useBelow("md");
  const wide = useReaches(box, "--container-widget-rows");
  const narrow = phone || !wide;
  const keep = useKeepHeight();
  const keepBox = useCallback(
    (node: HTMLDivElement | null) => {
      box.current = node;
      const stop = keep(node);
      return () => {
        box.current = null;
        stop?.();
      };
    },
    [keep],
  );

  useLayoutEffect(() => {
    const frame = box.current;
    if (!frame) return;
    const isEmpty = tracked.rows.length === 0;
    const before = last.current;
    const swapped = before !== null && before.empty !== isEmpty;
    if (swapped && canMove(frame)) resize(frame, before.height);
    if (handled.current !== tracked.moves) {
      handled.current = tracked.moves;
      moveRows({
        rows: tracked.rows,
        moves: tracked.moves,
        list: list.current,
        frame,
        swapped,
        handoffs: handoffs.current,
        gone: (key) => setTracked((now) => ({ ...now, rows: now.rows.filter((row) => !(row.leaving && row.key === key)) })),
      });
    }
    last.current = { empty: isEmpty, height: frame.getBoundingClientRect().height };
  }, [tracked]);

  const current = new Map(shown.map((item) => [rowKey(item), item]));
  return (
    <div ref={keepBox} data-slot="widget-list">
      {tracked.rows.length === 0 ? (
        <WidgetEmpty title={empty.title} description={empty.description} adds={adds} addSearch={addSearch} addLabel={addLabel}>
          {emptyAction}
        </WidgetEmpty>
      ) : (
        <NarrowRows.Provider value={narrow}>
          <ul ref={list} className="flex flex-col">
            {tracked.rows.map((row) => (
              <Fragment key={row.key}>{children(row.leaving ? row.item : (current.get(row.key) ?? row.item))}</Fragment>
            ))}
          </ul>
          {more && <WidgetMore shown={shown.length} total={total} more={more} />}
        </NarrowRows.Provider>
      )}
    </div>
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

interface WidgetRecordRowProps {
  record: RecordRef<string>;
  link?: RowLink;
  rule?: unknown;
  title: string;
  detail?: string | null;
  when: string;
  tone?: WhenTone | undefined;
  lead?: ReactNode;
  done?: boolean;
  muted?: boolean;
  actions?: ((write: RowWrite) => ReactNode) | undefined;
}

export function WidgetRecordRow({ record, link, rule, title, detail, when, tone, lead, done, muted, actions }: WidgetRecordRowProps) {
  const type = entityTypeOf(record.type);
  const narrow = useNarrowRows();
  const write = useRowWrite();
  if (!type) return null;
  const shownWhen = (
    <RowWhen tone={tone} rule={rule}>
      {when}
    </RowWhen>
  );
  const lines = narrow ? { subtitle: rule === undefined ? when : shownWhen, subtitleTone: tone, note: detail || undefined } : { subtitle: detail || undefined, trailing: shownWhen };
  const whenFirst = { "data-when-first": narrow || undefined };
  return (
    <LinkedRecordRow
      type={type}
      id={record.id}
      link={link}
      title={title}
      {...lines}
      twoLines
      avatar={false}
      inCard
      lead={lead}
      done={done ?? false}
      muted={muted ?? false}
      item={{ "aria-busy": write.busy || undefined, ...whenFirst }}
      actions={actions && <WidgetRowActions>{actions(write)}</WidgetRowActions>}
    />
  );
}

function WidgetRowActions({ children }: { children: ReactNode }) {
  return (
    <span data-slot="widget-row-actions" className="flex shrink-0 items-center">
      {children}
    </span>
  );
}
