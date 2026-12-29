import { useMatch, useNavigate } from "@tanstack/react-router";
import { type ReactNode, type RefObject, useRef } from "react";
import { usePager } from "./pager";
import { isCurrentItem, type PageNavItem } from "./PageNav";
import type { Step } from "./swipe";
import { useLeaveKept } from "./UnsavedChangesGuard";

export interface Slide {
  content?: () => ReactNode;
}

export interface Slides {
  pick: (index: number) => void;
  stay: () => void;
  shown: number;
  previous: number | undefined;
  next: number | undefined;
}

export function useSlides(surface: RefObject<HTMLElement | null>, at: number, items: readonly Slide[], go: (index: number) => unknown, swipes: boolean, ready = true): Slides {
  const pager = usePager(surface, at, (step) => go(at + step), { can: (step) => swipes && at >= 0 && items[at + step] !== undefined, ready });
  const slot = (step: Step) => {
    const index = pager.beside?.step === step ? pager.beside.at : at + step;
    return swipes && at >= 0 && (pager.settled === at || pager.beside?.at === index) && items[index]?.content ? index : undefined;
  };
  const heading = pager.heading;
  return {
    pick: (index) => pager.to(index, () => go(index)),
    stay: pager.stay,
    shown: pager.aim ?? (heading === null ? at : at + heading),
    previous: slot(-1),
    next: slot(1),
  };
}

export function useTabSlide(surface: RefObject<HTMLElement | null>, items: readonly PageNavItem[], swipes: boolean, ready = true): Slides {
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
  const slides = useSlides(surface, at, items, go, swipes, ready);
  useLeaveKept(() => {
    if (!sent.current) return;
    sent.current = false;
    slides.stay();
  });
  return slides;
}
