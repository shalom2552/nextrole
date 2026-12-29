import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { scrollerOf, shownSpan } from "../../components/page-scroller";
import { slideOf } from "../drag/target";

export interface CardAim {
  id: string;
  control?: "remove" | "move" | "options";
}

export interface CardFocus {
  register: (id: string, cell: HTMLElement | null) => (() => void) | undefined;
  nextOf: (order: readonly string[], id: string) => string | undefined;
  focusCard: (aim: CardAim) => void;
  holdPlace: () => void;
  placeBack: () => void;
}

interface Held {
  id: string;
  top: number;
}

function reveal(cell: HTMLElement, target: Element) {
  const scroller = scrollerOf(target);
  const shown = shownSpan(scroller);
  const { y } = slideOf(cell);
  const aimed = target.getBoundingClientRect();
  if (aimed.top - y >= shown.top && aimed.bottom - y <= shown.bottom) return;
  const box = cell.getBoundingClientRect();
  const [top, bottom] = [box.top - y, box.bottom - y];
  scroller.scrollTop += bottom - top > shown.bottom - shown.top || top < shown.top ? top - shown.top : bottom - shown.bottom;
}

function holdAt(cell: HTMLElement, top: number) {
  for (let at = cell.parentElement; at; at = at.parentElement) {
    const off = cell.getBoundingClientRect().top - top;
    if (Math.abs(off) < 1) return;
    if (at === document.scrollingElement || /auto|scroll/.test(getComputedStyle(at).overflowY)) at.scrollTop += off;
  }
}

export function useCardFocus(): CardFocus {
  const cells = useRef(new Map<string, HTMLElement>());
  const [aim, focusCard] = useState<CardAim | null>(null);
  const held = useRef<Held | null>(null);
  const register = useCallback((id: string, cell: HTMLElement | null) => {
    if (!cell) return undefined;
    cells.current.set(id, cell);
    return () => {
      if (cells.current.get(id) === cell) cells.current.delete(id);
    };
  }, []);
  const nextOf = useCallback((order: readonly string[], id: string) => {
    const at = order.indexOf(id);
    const drawn = (other: string) => cells.current.has(other);
    return order.slice(at + 1).find(drawn) ?? order.slice(0, Math.max(at, 0)).findLast(drawn);
  }, []);
  useLayoutEffect(() => {
    const cell = aim && cells.current.get(aim.id);
    if (!cell) return;
    const target = aim.control ? cell.querySelector<HTMLElement>(`[data-edit-control=${aim.control}]`) : cell;
    target?.focus({ preventScroll: true });
    reveal(cell, target ?? cell);
  }, [aim]);
  const holdPlace = useCallback(() => {
    const placed = [...cells.current].map(([id, cell]) => ({ id, box: cell.getBoundingClientRect() }));
    const first = placed.filter(({ box }) => box.bottom > 0).sort((a, b) => a.box.top - b.box.top)[0];
    held.current = first ? { id: first.id, top: first.box.top } : null;
  }, []);
  const placeBack = useCallback(() => {
    const place = held.current;
    held.current = null;
    const cell = place && cells.current.get(place.id);
    if (cell) holdAt(cell, place.top);
  }, []);
  return useMemo(() => ({ register, nextOf, focusCard, holdPlace, placeBack }), [register, nextOf, holdPlace, placeBack]);
}
