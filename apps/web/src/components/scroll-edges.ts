import { type RefObject, useCallback, useEffect, useLayoutEffect, useState } from "react";

export function scrollEdges(box: HTMLElement) {
  const end = box.scrollWidth - box.clientWidth - box.scrollLeft;
  return [box.scrollLeft > 1 && "start", end > 1 && "end"].filter(Boolean).join(" ");
}

export function useScrollEdges(row: RefObject<HTMLElement | null>) {
  const [more, setMore] = useState("");
  const measure = useCallback(() => {
    if (row.current) setMore(scrollEdges(row.current));
  }, [row]);
  useLayoutEffect(measure);
  useEffect(() => {
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);
  return { more, measure };
}

const lineStep = 16;

export function useSidewaysWheel(row: RefObject<HTMLElement | null>, over?: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const box = row.current;
    const target = over?.current ?? box;
    if (!box || !target) return;
    function wheel(event: WheelEvent) {
      if (!box || event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
      const step = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? lineStep : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? box.clientWidth : 1;
      const before = box.scrollLeft;
      box.scrollLeft += event.deltaY * step;
      if (box.scrollLeft !== before) event.preventDefault();
    }
    target.addEventListener("wheel", wheel, { passive: false });
    return () => target.removeEventListener("wheel", wheel);
  });
}
