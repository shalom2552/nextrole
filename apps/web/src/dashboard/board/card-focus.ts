import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";

export interface CardAim {
  id: string;
  control?: "remove" | "move";
}

export interface CardFocus {
  register: (id: string, cell: HTMLElement | null) => (() => void) | undefined;
  nextOf: (order: readonly string[], id: string) => string | undefined;
  focusCard: (aim: CardAim) => void;
}

export function useCardFocus(): CardFocus {
  const cells = useRef(new Map<string, HTMLElement>());
  const [aim, focusCard] = useState<CardAim | null>(null);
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
    cell.scrollIntoView({ block: cell.getBoundingClientRect().height > window.innerHeight ? "start" : "nearest" });
  }, [aim]);
  return useMemo(() => ({ register, nextOf, focusCard }), [register, nextOf]);
}
