import { type RefObject, useCallback, useEffect, useLayoutEffect, useState } from "react";

// Which ends of a sideways scrolling box have more past them ("start", "end", both or ""), for its `data-more`. Rounding
// of a scroll position can leave a pixel over at an end, so one does not count.
export function scrollEdges(box: HTMLElement) {
  const end = box.scrollWidth - box.clientWidth - box.scrollLeft;
  return [box.scrollLeft > 1 && "start", end > 1 && "end"].filter(Boolean).join(" ");
}

// `scrollEdges` of a row, kept current, for its `data-more`, which fades that edge (`index.css`) so the row says there
// is more to scroll to. Pass the returned `measure` as `onScroll`.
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

// Firefox reports a mouse wheel in lines; about one line of text each.
const lineStep = 16;

// A mouse wheel turned over a sideways scrolling row scrolls it sideways: its scrollbar is hidden, and a wheel only
// scrolls up and down. Once the row is at its end the wheel goes on to the page. Re-attached every render, as the row
// may mount after the hook (filter chips render nothing without filters). `over` is a box around the row whose rest
// (padding, a button beside it) should take the wheel too.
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
    // Not passive, so the page does not scroll as well; React's own wheel handler is passive.
    target.addEventListener("wheel", wheel, { passive: false });
    return () => target.removeEventListener("wheel", wheel);
  });
}
