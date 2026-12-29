import type { EntityRecord } from "@nextrole/shared";
import { useVirtualizer, useWindowVirtualizer, type Virtualizer } from "@tanstack/react-virtual";
import { type FocusEvent, type ReactNode, type RefObject, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { GroupBand, GroupName } from "./GroupBand";
import { spacers, useFocusKeptWindow, useListTop } from "./list-window";

export type TimelineItem<Row = EntityRecord> = { kind: "band"; key: string; label: string; count: number; end?: ReactNode } | { kind: "row"; row: Row };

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

interface TimelineRowsProps<Row> {
  items: readonly TimelineItem<Row>[];
  renderRow: (row: Row, place: RowPlace) => ReactNode;
  rowShape: (row: Row) => string;
  rowKey: (row: Row) => string;
}

type Scroller = Element | Window;

const learnedSizes = new Map<string, number>();
const firstGuess = { band: 34, row: 52 };

function scrollerOf(element: Element): Scroller {
  for (let at = element.parentElement; at && at !== document.body; at = at.parentElement) {
    const { overflowY } = getComputedStyle(at);
    if (overflowY === "auto" || overflowY === "scroll") return at;
  }
  return window;
}

export function TimelineRows<Row>(props: TimelineRowsProps<Row>) {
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

interface WindowedProps<Row> extends TimelineRowsProps<Row> {
  list: RefObject<HTMLUListElement | null>;
}

function useWindowOptions<S extends Scroller, Row>({ items, rowShape, rowKey }: TimelineRowsProps<Row>) {
  const keys = useMemo(() => items.map((item) => (item.kind === "band" ? `band:${item.key}` : rowKey(item.row))), [items, rowKey]);
  const sizeKey = (index: number) => {
    const item = items[index];
    if (item?.kind !== "row") return "band";
    return `row:${rowShape(item.row)}`;
  };
  return useFocusKeptWindow<S>({ keys, sizes: learnedSizes, sizeKey, firstGuess: (index) => firstGuess[items[index]?.kind ?? "row"] });
}

function PageRows<Row>({ list, ...props }: WindowedProps<Row>) {
  const { options, onFocus } = useWindowOptions<Window, Row>(props);
  const offset = useListTop(list, window);
  const virtualizer = useWindowVirtualizer({ ...options, scrollMargin: offset });
  return <Rows items={props.items} renderRow={props.renderRow} list={list} virtualizer={virtualizer} onFocus={onFocus} />;
}

function BoxRows<Row>({ list, scroller, ...props }: WindowedProps<Row> & { scroller: Element }) {
  const { options, onFocus } = useWindowOptions<Element, Row>(props);
  const offset = useListTop(list, scroller);
  const virtualizer = useVirtualizer({ ...options, getScrollElement: () => scroller, scrollMargin: offset });
  return <Rows items={props.items} renderRow={props.renderRow} list={list} virtualizer={virtualizer} onFocus={onFocus} />;
}

interface RowsProps<S extends Scroller, Row> extends Pick<WindowedProps<Row>, "items" | "renderRow" | "list"> {
  virtualizer: Virtualizer<S, Element>;
  onFocus: (event: FocusEvent<HTMLElement>) => void;
}

function Rows<S extends Scroller, Row>({ items, renderRow, list, virtualizer, onFocus }: RowsProps<S, Row>) {
  const { drawn, before, after } = spacers(virtualizer);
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
            <li key={`band:${item.key}`} ref={measure} data-index={index}>
              <GroupBand className="px-card">
                <h3 className="flex min-w-0 items-center gap-group-gap">
                  <GroupName id={`${id}${item.key}`} label={item.label} count={item.count} color={undefined} />
                </h3>
                {item.end}
              </GroupBand>
            </li>
          );
        }
        return renderRow(item.row, { index, position: positions[index] ?? 0, total, measure });
      })}
      {after > 0 && <li aria-hidden style={{ height: after }} />}
    </ul>
  );
}
