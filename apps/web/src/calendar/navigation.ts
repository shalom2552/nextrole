import { isCalendarDay } from "@nextrole/shared";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { focusLost } from "@/lib/focus-lost";
import type { Pager } from "../components/pager";
import type { Step } from "../components/swipe";
import { shownOnly } from "./item-parts";
import type { ViewShape } from "./views";

type Search = Record<string, unknown>;

export function dayFromSearch(search: Search, today: string): string {
  return isCalendarDay(search.day) ? search.day : today;
}

export interface BesideWindow {
  start: string;
  drawn: boolean;
}

export function besideWindow(pager: Pick<Pager<string>, "beside" | "settled">, shape: Pick<ViewShape, "step">, start: string, step: Step): BesideWindow {
  const at = pager.beside?.step === step ? pager.beside.at : shape.step(start, step);
  const { settled } = pager;
  const drawn = settled === start || pager.beside?.at === at || (settled !== null && [-1, 0, 1].some((by) => shape.step(settled, by) === at));
  return { start: at, drawn };
}

interface DayNavigation {
  to?: string;
  keep?: (search: Search) => Search;
  state?: true;
}

const keepAll = (search: Search) => search;

export function useDayNavigation(shape: Pick<ViewShape, "step">, today: string, { to = ".", keep = keepAll, state }: DayNavigation) {
  const navigate = useNavigate();
  const go = (search: (current: Search) => Search) => navigate({ to, search, replace: true, resetScroll: false, ...(state && { state }) });
  return {
    goToday: () =>
      go((current) => {
        const { day: _, ...rest } = keep(current);
        return rest;
      }),
    goStep: (by: Step) => go((current) => ({ ...keep(current), day: shape.step(dayFromSearch(current, today), by) })),
  };
}

export function useDrilledFocus(drawn: string | null) {
  const historyIndex = useLocation({ select: (location) => location.state.__TSR_index });
  const drilled = useRef<{ historyIndex: number; selector: string; on: string } | null>(null);

  const noteDrill = (on: string, opener: HTMLElement) => {
    drilled.current = { historyIndex, selector: `[data-slot="${opener.dataset.slot}"][data-day="${on}"]`, on };
  };

  useEffect(() => {
    const from = drilled.current;
    if (drawn === null || !from) return;
    const back = from.historyIndex === historyIndex;
    const target = back ? from.selector : `[data-slot=calendar-day-summary][data-day="${from.on}"]`;
    const raf = requestAnimationFrame(() => {
      const [found] = shownOnly(document, `[data-slot=calendar] ${target}`);
      if (!found) return;
      if (back) drilled.current = null;
      if (focusLost()) found.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(raf);
  }, [historyIndex, drawn]);

  return noteDrill;
}
