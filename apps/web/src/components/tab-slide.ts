import { useMatch, useNavigate } from "@tanstack/react-router";
import { type RefObject, useRef } from "react";
import { usePager } from "./pager";
import { isCurrentItem, type PageNavItem } from "./PageNav";
import type { Step } from "./swipe";
import { useLeaveKept } from "./UnsavedChangesGuard";

export interface TabPages {
  pick: (index: number) => void;
  shown: number;
  previous: number | undefined;
  next: number | undefined;
}

export function useTabSlide(surface: RefObject<HTMLElement | null>, items: readonly PageNavItem[], swipes: boolean, ready = true): TabPages {
  const pathname = useMatch({ strict: false, select: (match) => match.pathname });
  const navigate = useNavigate();
  const at = items.findIndex((item) => isCurrentItem(pathname, item));
  const sent = useRef(false);
  const go = (index: number) => {
    const item = items[index];
    if (!item || sent.current) return Promise.resolve();
    sent.current = true;
    return navigate({ to: item.to, replace: true }).finally(() => {
      sent.current = false;
    });
  };
  const pager = usePager(surface, at, (step) => go(at + step), { can: (step) => swipes && at >= 0 && items[at + step] !== undefined, ready });
  useLeaveKept(() => {
    if (!sent.current) return;
    sent.current = false;
    pager.stay();
  });
  const slot = (step: Step) => {
    const index = pager.beside?.step === step ? pager.beside.at : at + step;
    return swipes && at >= 0 && (pager.settled === at || pager.beside?.at === index) && items[index]?.content ? index : undefined;
  };
  const heading = pager.heading;
  return {
    pick: (index) => pager.to(index, () => go(index)),
    shown: pager.aim ?? (heading === null ? at : at + heading),
    previous: slot(-1),
    next: slot(1),
  };
}
