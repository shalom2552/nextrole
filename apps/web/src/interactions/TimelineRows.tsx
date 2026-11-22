import type { EntityRecord } from "@nextrole/shared";
import { useVirtualizer, useWindowVirtualizer, type Virtualizer } from "@tanstack/react-virtual";
import { type FocusEvent, type ReactNode, type RefObject, useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { GroupName } from "../components/DataTable";
import { useListWindow } from "../components/list-window";

export type TimelineItem = { kind: "band"; key: string; label: string; count: number } | { kind: "row"; record: EntityRecord };

export interface RowPlace {
  index: number;
  position: number;
  total: number;
  measure: (element: Element | null) => void;
}

export const samePlace = <P extends { place: RowPlace }>(before: P, after: P) =>
  Object.keys(after).every((key) => {
    if (key !== "place") return before[key as keyof P] === after[key as keyof P];
    const [a, b] = [before.place, after.place];
    return a.index === b.index && a.position === b.position && a.total === b.total && a.measure === b.measure;
  });

interface TimelineRowsProps {
  items: readonly TimelineItem[];
  renderRow: (record: EntityRecord, place: RowPlace) => ReactNode;
  rowShape: (record: EntityRecord) => string;
}

type Scroller = Element | Window;

const learnedSizes = new Map<string, number>();
const firstGuess = { band: 34, row: 52 };
const overscan = 10;

function scrollerOf(element: Element): Scroller {
  for (let at = element.parentElement; at && at !== document.body; at = at.parentElement) {
    const { overflowY } = getComputedStyle(at);
    if (overflowY === "auto" || overflowY === "scroll") return at;
  }
  return window;
}

export function TimelineRows(props: TimelineRowsProps) {
  const list = useRef<HTMLUListElement>(null);
  const [scroller, setScroller] = useState<Scroller | null>(null);
  useLayoutEffect(() => {
    const find = () => list.current && setScroller(scrollerOf(list.current));
    find();
    window.addEventListener("resize", find);
    return () => window.removeEventListener("resize", find);
  }, []);
  if (scroller === null) return <ul ref={list} />;
  return scroller instanceof Element ? <BoxRows {...props} list={list} scroller={scroller} /> : <PageRows {...props} list={list} />;
}

interface WindowedProps extends TimelineRowsProps {
  list: RefObject<HTMLUListElement | null>;
}

function useWindowOptions<S extends Scroller>(items: readonly TimelineItem[], rowShape: (record: EntityRecord) => string) {
  const keys = useMemo(() => items.map((item) => (item.kind === "band" ? `band:${item.key}` : item.record.id)), [items]);
  const [focused, setFocused] = useState<string | null>(null);
  const sizeKey = (index: number) => {
    const item = items[index];
    if (item?.kind !== "row") return "band";
    return `row:${rowShape(item.record)}`;
  };
  const options = useListWindow<S>({
    keys,
    kept: [focused],
    overscan,
    sizes: learnedSizes,
    sizeKey,
    firstGuess: (index) => firstGuess[items[index]?.kind ?? "row"],
    refit: true,
  });
  const onFocus = (event: FocusEvent<HTMLElement>) => {
    const index = (event.target as Element).closest("[data-index]")?.getAttribute("data-index");
    if (index) setFocused(keys[Number(index)] ?? null);
  };
  return { options, onFocus };
}

function useOffset(list: RefObject<HTMLUListElement | null>, scroller: Scroller) {
  const [offset, setOffset] = useState(0);
  const place = useCallback(() => {
    const top = list.current?.getBoundingClientRect().top ?? 0;
    const at = scroller instanceof Element ? top - scroller.getBoundingClientRect().top + scroller.scrollTop : top + scroller.scrollY;
    setOffset((before) => (before === at ? before : at));
  }, [list, scroller]);
  useLayoutEffect(() => {
    place();
    const observer = new ResizeObserver(place);
    observer.observe(scroller instanceof Element ? (scroller.firstElementChild ?? scroller) : document.body);
    return () => observer.disconnect();
  }, [place, scroller]);
  return offset;
}

function PageRows({ items, renderRow, rowShape, list }: WindowedProps) {
  const { options, onFocus } = useWindowOptions<Window>(items, rowShape);
  const offset = useOffset(list, window);
  const virtualizer = useWindowVirtualizer({ ...options, scrollMargin: offset });
  return <Rows items={items} renderRow={renderRow} list={list} virtualizer={virtualizer} onFocus={onFocus} />;
}

function BoxRows({ items, renderRow, rowShape, list, scroller }: WindowedProps & { scroller: Element }) {
  const { options, onFocus } = useWindowOptions<Element>(items, rowShape);
  const offset = useOffset(list, scroller);
  const virtualizer = useVirtualizer({ ...options, getScrollElement: () => scroller, scrollMargin: offset });
  return <Rows items={items} renderRow={renderRow} list={list} virtualizer={virtualizer} onFocus={onFocus} />;
}

interface RowsProps<S extends Scroller> extends Omit<WindowedProps, "rowShape"> {
  virtualizer: Virtualizer<S, Element>;
  onFocus: (event: FocusEvent<HTMLElement>) => void;
}

function Rows<S extends Scroller>({ items, renderRow, list, virtualizer, onFocus }: RowsProps<S>) {
  const drawn = virtualizer.getVirtualItems();
  const margin = virtualizer.options.scrollMargin;
  const before = (drawn[0]?.start ?? margin) - margin;
  const after = virtualizer.getTotalSize() - ((drawn.at(-1)?.end ?? margin) - margin);
  const positions = useMemo(() => {
    let position = 0;
    return items.map((item) => (item.kind === "row" ? ++position : 0));
  }, [items]);
  const total = Math.max(0, ...positions);
  const measure = virtualizer.measureElement;
  const id = useId();
  return (
    <ul ref={list} className="flex flex-col [overflow-anchor:none]" onFocus={onFocus}>
      {before > 0 && <li aria-hidden style={{ height: before }} />}
      {drawn.map(({ index }) => {
        const item = items[index];
        if (!item) return null;
        if (item.kind === "band") {
          return (
            <li key={`band:${item.key}`} ref={measure} data-index={index} className="flex h-table-head items-center gap-group-gap border-b bg-panel-tint px-card">
              <h3 className="flex min-w-0 items-center gap-group-gap">
                <GroupName id={`${id}${item.key}`} label={item.label} count={item.count} color={undefined} />
              </h3>
            </li>
          );
        }
        return renderRow(item.record, { index, position: positions[index] ?? 0, total, measure });
      })}
      {after > 0 && <li aria-hidden style={{ height: after }} />}
    </ul>
  );
}
