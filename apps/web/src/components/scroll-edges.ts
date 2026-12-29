import { type RefObject, useCallback, useEffect, useLayoutEffect, useState } from "react";

type ScrollAxis = "x" | "y";

export function scrollEdges(box: HTMLElement, axis: ScrollAxis = "x") {
  const [at, size, view] = axis === "x" ? [box.scrollLeft, box.scrollWidth, box.clientWidth] : [box.scrollTop, box.scrollHeight, box.clientHeight];
  return [at > 1 && "start", size - view - at > 1 && "end"].filter(Boolean).join(" ");
}

export function letFadeMove(box: HTMLElement | null) {
  if (box) box.dataset.fadeMoves = "";
}

export function useScrollEdges(row: RefObject<HTMLElement | null>, axis: ScrollAxis = "x") {
  const [more, setMore] = useState("");
  const measure = useCallback(() => {
    if (row.current) setMore(scrollEdges(row.current, axis));
  }, [row, axis]);
  useLayoutEffect(measure);
  useEffect(() => {
    window.addEventListener("resize", measure);
    const box = row.current;
    const observer = box && typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (box) observer?.observe(box);
    const moves = () => letFadeMove(box);
    box?.addEventListener("scroll", moves, { once: true, passive: true });
    return () => {
      window.removeEventListener("resize", measure);
      box?.removeEventListener("scroll", moves);
      observer?.disconnect();
    };
  }, [measure, row]);
  return { more, measure };
}

const lineStep = 16;

export function useSidewaysWheel(row: RefObject<HTMLElement | null>, over?: RefObject<HTMLElement | null>, except?: string, enabled = true) {
  useEffect(() => {
    const box = row.current;
    const target = over?.current ?? box;
    if (!enabled || !box || !target) return;
    function wheel(event: WheelEvent) {
      if (!box || event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY) || box.scrollWidth <= box.clientWidth) return;
      if (except && event.target instanceof Element && event.target.closest(except)) return;
      const step = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? lineStep : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? box.clientWidth : 1;
      event.preventDefault();
      box.scrollLeft += event.deltaY * step;
    }
    target.addEventListener("wheel", wheel, { passive: false });
    return () => target.removeEventListener("wheel", wheel);
  });
}
