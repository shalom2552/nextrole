import { useLocation, useNavigate } from "@tanstack/react-router";
import { type RefObject, useEffect, useRef, useState } from "react";
import { isCurrentItem, type PageNavItem } from "./PageNav";
import { useSlide } from "./slide";

let arriving: { to: string; from: number } | null = null;

export function useTabSlide(surface: RefObject<HTMLElement | null>, items: readonly PageNavItem[], on: boolean): (index: number) => void {
  const pathname = useLocation({ select: (location) => location.pathname });
  const navigate = useNavigate();
  const at = items.findIndex((item) => isCurrentItem(pathname, item));
  const [from] = useState(() => (arriving !== null && arriving.to === items[at]?.to ? arriving.from : at));
  useEffect(() => {
    arriving = null;
  }, []);
  const go = (index: number) => {
    const item = items[index];
    if (!item) return;
    arriving = { to: item.to, from: at };
    void navigate({ to: item.to, replace: true });
  };
  const picked = useRef<number | null>(null);
  const slide = useSlide(surface, at, (step) => go(picked.current ?? at + step), { from, can: (step) => on && at >= 0 && items[at + step] !== undefined });
  return (index: number) => {
    picked.current = index;
    slide.to(index, () => go(index));
  };
}
