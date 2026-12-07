import { useMatch, useNavigate } from "@tanstack/react-router";
import { type RefObject, useRef, useState } from "react";
import { useReplacedFrom } from "./history-trail";
import { isCurrentItem, type PageNavItem } from "./PageNav";
import { useSlide } from "./slide";
import { useLeaveKept } from "./UnsavedChangesGuard";

export function useTabSlide(surface: RefObject<HTMLElement | null>, items: readonly PageNavItem[], swipes: boolean): (index: number) => void {
  const pathname = useMatch({ strict: false, select: (match) => match.pathname });
  const navigate = useNavigate();
  const at = items.findIndex((item) => isCurrentItem(pathname, item));
  const replaced = useReplacedFrom();
  const [from] = useState(() => {
    const before = replaced === undefined ? -1 : items.findIndex((item) => isCurrentItem(replaced, item));
    return before < 0 ? at : before;
  });
  const asked = useRef<number | null>(null);
  const sent = useRef(false);
  const go = () => {
    const item = asked.current === null ? undefined : items[asked.current];
    if (!item || sent.current) return;
    sent.current = true;
    void navigate({ to: item.to, replace: true });
  };
  const slide = useSlide(
    surface,
    at,
    (step) => {
      asked.current ??= at + step;
      go();
    },
    { from, can: (step) => swipes && at >= 0 && items[at + step] !== undefined },
  );
  useLeaveKept(() => {
    if (!sent.current) return;
    asked.current = null;
    sent.current = false;
    slide.stay();
  });
  return (index: number) => {
    asked.current = index;
    slide.to(index, go);
  };
}
