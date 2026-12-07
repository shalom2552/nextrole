import { useMatch, useNavigate } from "@tanstack/react-router";
import { type RefObject, startTransition, useEffect, useRef, useState } from "react";
import { usePager } from "./pager";
import { isCurrentItem, type PageNavItem } from "./PageNav";
import type { Step } from "./swipe";
import { useLeaveKept } from "./UnsavedChangesGuard";

export interface TabPages {
  pick: (index: number) => void;
  wake: () => void;
  previous: number | undefined;
  next: number | undefined;
}

export function useTabSlide(surface: RefObject<HTMLElement | null>, items: readonly PageNavItem[], swipes: boolean): TabPages {
  const pathname = useMatch({ strict: false, select: (match) => match.pathname });
  const navigate = useNavigate();
  const at = items.findIndex((item) => isCurrentItem(pathname, item));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (swipes) startTransition(() => setReady(true));
  }, [swipes]);
  const sent = useRef(false);
  const go = (index: number) => {
    const item = items[index];
    if (!item || sent.current) return;
    sent.current = true;
    void navigate({ to: item.to, replace: true });
  };
  const pager = usePager(surface, at, (step) => go(at + step), { can: (step) => swipes && at >= 0 && items[at + step] !== undefined });
  useLeaveKept(() => {
    if (!sent.current) return;
    sent.current = false;
    pager.stay();
  });
  const slot = (step: Step) => {
    const index = pager.beside?.step === step ? pager.beside.at : at + step;
    return swipes && at >= 0 && (ready || pager.beside?.at === index) && items[index]?.content ? index : undefined;
  };
  return {
    pick: (index) => pager.to(index, () => go(index)),
    wake: () => setReady(true),
    previous: slot(-1),
    next: slot(1),
  };
}
