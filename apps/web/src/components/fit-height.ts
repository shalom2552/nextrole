import { type CSSProperties, type RefObject, useCallback, useEffect, useLayoutEffect, useState } from "react";

export function useFitHeight(box: RefObject<HTMLElement | null>, on: boolean, min: string): CSSProperties | undefined {
  const [top, setTop] = useState<number>();
  const place = useCallback(() => {
    const element = box.current;
    if (!element) return;
    const at = Math.round(element.getBoundingClientRect().top + window.scrollY);
    setTop((before) => (before === at ? before : at));
  }, [box]);
  useLayoutEffect(() => {
    if (on) place();
  }, [on, place]);
  useEffect(() => {
    const element = box.current;
    if (!on || !element) return;
    const observer = new ResizeObserver(place);
    for (let above = element.parentElement; above; above = above.parentElement) observer.observe(above);
    return () => observer.disconnect();
  }, [on, place, box]);
  return on ? { height: `max(${min}, calc(100dvh - ${top ?? 0}px - var(--spacing-tab-bar-clear)))` } : undefined;
}
