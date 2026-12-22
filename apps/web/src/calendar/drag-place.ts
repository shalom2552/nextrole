import { type BlockTimes, copy, type DatedItem, formatClock } from "@nextrole/shared";
import { type RefObject, useLayoutEffect, useRef } from "react";

export type Settle = RefObject<(() => void) | null>;
export type Say = (text: string) => void;

const words = copy.calendar;

export function useSettle(drawn: unknown, alsoDrawn?: unknown): Settle {
  const settle = useRef<(() => void) | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new layout is drawn, so the dropped piece can go back.
  useLayoutEffect(() => {
    settle.current?.();
  }, [drawn, alsoDrawn]);
  return settle;
}

export const sayInto =
  (said: RefObject<HTMLElement | null>): Say =>
  (text) => {
    if (said.current) said.current.textContent = text;
  };

export function settled(settle: Settle, undo: () => void) {
  const clear = () => {
    undo();
    if (settle.current === clear) settle.current = null;
  };
  return clear;
}

export function waitPlaced(settle: Settle, clear: () => void, item: DatedItem, place: () => Promise<boolean> | undefined, say: Say) {
  settle.current = clear;
  void place()?.then((kept) => {
    if (kept || settle.current !== clear) return;
    clear();
    say(words.putBack(item.title));
  });
}

export const movedWords = (item: DatedItem, day: string, times: BlockTimes | null, timeZone: string) =>
  words.movedTo(
    item.title,
    day,
    times === null ? words.allDay : item.end === null ? formatClock(times.start, timeZone) : words.timeRange(formatClock(times.start, timeZone), formatClock(times.end, timeZone)),
  );
