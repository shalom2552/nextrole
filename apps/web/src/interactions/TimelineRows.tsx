import type { EntityRecord } from "@nextrole/shared";
import { useVirtualizer, useWindowVirtualizer, type Virtualizer } from "@tanstack/react-virtual";
import { type FocusEvent, type ReactNode, type RefObject, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { GroupBand, GroupName } from "../components/GroupBand";
import { spacers, useFocusKeptWindow, useListTop } from "../components/list-window";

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
  const sizeKey = (index: number) => {
    const item = items[index];
    if (item?.kind !== "row") return "band";
    return `row:${rowShape(item.record)}`;
  };
  return useFocusKeptWindow<S>({ keys, sizes: learnedSizes, sizeKey, firstGuess: (index) => firstGuess[items[index]?.kind ?? "row"] });
}

function PageRows({ items, renderRow, rowShape, list }: WindowedProps) {
  const { options, onFocus } = useWindowOptions<Window>(items, rowShape);
  const offset = useListTop(list, window);
  const virtualizer = useWindowVirtualizer({ ...options, scrollMargin: offset });
  return <Rows items={items} renderRow={renderRow} list={list} virtualizer={virtualizer} onFocus={onFocus} />;
}

function BoxRows({ items, renderRow, rowShape, list, scroller }: WindowedProps & { scroller: Element }) {
  const { options, onFocus } = useWindowOptions<Element>(items, rowShape);
  const offset = useListTop(list, scroller);
  const virtualizer = useVirtualizer({ ...options, getScrollElement: () => scroller, scrollMargin: offset });
  return <Rows items={items} renderRow={renderRow} list={list} virtualizer={virtualizer} onFocus={onFocus} />;
}

interface RowsProps<S extends Scroller> extends Omit<WindowedProps, "rowShape"> {
  virtualizer: Virtualizer<S, Element>;
  onFocus: (event: FocusEvent<HTMLElement>) => void;
}

function Rows<S extends Scroller>({ items, renderRow, list, virtualizer, onFocus }: RowsProps<S>) {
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
              </GroupBand>
            </li>
          );
        }
        return renderRow(item.record, { index, position: positions[index] ?? 0, total, measure });
      })}
      {after > 0 && <li aria-hidden style={{ height: after }} />}
    </ul>
  );
}
