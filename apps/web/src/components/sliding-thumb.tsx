import { type ReactNode, useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { canMove, timing } from "@/settings/motion";

const choiceSelector = "[data-thumb-choice]";

export const thumbChoice = { "data-thumb-choice": "" } as const;

interface Offset {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const settled: Offset = { left: 0, right: 0, top: 0, bottom: 0 };

const offsetOf = (start: DOMRect, end: DOMRect): Offset => ({ left: start.left - end.left, right: end.right - start.right, top: start.top - end.top, bottom: end.bottom - start.bottom });

const scaled = (offset: Offset, by: number): Offset => ({ left: offset.left * by, right: offset.right * by, top: offset.top * by, bottom: offset.bottom * by });

const placed = (end: DOMRect, offset: Offset) =>
  DOMRect.fromRect({ x: end.left + offset.left, y: end.top + offset.top, width: end.width - offset.left - offset.right, height: end.height - offset.top - offset.bottom });

const asKeyframe = (end: DOMRect, offset: Offset) => {
  const at = placed(end, offset);
  return { translate: `${offset.left}px ${offset.top}px`, scale: `${at.width / end.width} ${at.height / end.height}` };
};

export function useSlidingThumb<Root extends HTMLElement>(chosen: number) {
  const root = useRef<Root>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  const shown = useRef(chosen);
  const flight = useRef<{ to: number; remaining: Offset } | null>(null);

  useLayoutEffect(() => {
    if (chosen < 0) return undefined;
    const from = shown.current;
    const before = flight.current;
    shown.current = chosen;
    flight.current = null;
    const moving = thumb.current;
    const choices = root.current?.querySelectorAll<HTMLElement>(choiceSelector);
    const now = choices?.[chosen];
    if (!moving || !now || !canMove(moving)) return undefined;
    const end = now.getBoundingClientRect();
    const flying = before && choices[before.to];
    const was = choices[from];
    let start: DOMRect | undefined;
    if (flying) start = placed(flying.getBoundingClientRect(), before.remaining);
    else if (from !== chosen && was) start = was.getBoundingClientRect();
    if (!start) return undefined;
    const offset = offsetOf(start, end);
    const { collapse, easing } = timing();
    const animation = moving.animate([asKeyframe(end, offset), asKeyframe(end, settled)], { duration: collapse, easing, fill: "backwards" });
    animation.pause();
    const frame = requestAnimationFrame(() => {
      animation.startTime = performance.now();
    });
    return () => {
      cancelAnimationFrame(frame);
      const at = animation.effect?.getComputedTiming().progress;
      if (typeof at === "number" && at < 1) flight.current = { to: chosen, remaining: scaled(offset, 1 - at) };
      animation.cancel();
    };
  }, [chosen]);

  const thumbAt = (index: number, look: string): ReactNode =>
    index === chosen ? <span ref={thumb} aria-hidden data-slot="sliding-thumb" className={cn("absolute inset-0 -z-1 origin-top-left rounded-item border border-transparent", look)} /> : null;

  return { root, thumbAt };
}
