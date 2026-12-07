import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";

export type Step = -1 | 1;

export interface SwipeMove {
  startX: number;
  width: number;
  dx: number;
  dy: number;
  ms: number;
}

const swipeEdge = 24;
const far = 64;
const flick = { distance: 24, speed: 0.4 };
const sideways = 2;
const settleMs = 1000;

export function swipeStep({ startX, width, dx, dy, ms }: SwipeMove): Step | null {
  if (startX < swipeEdge || startX > width - swipeEdge) return null;
  const across = Math.abs(dx);
  if (across < sideways * Math.abs(dy)) return null;
  const fast = across >= flick.distance && across / Math.max(ms, 1) >= flick.speed;
  if (across < far && !fast) return null;
  return dx < 0 ? 1 : -1;
}

export function useSwipe(surface: RefObject<HTMLElement | null>, onSwipe: (step: Step) => void) {
  const latest = useRef(onSwipe);
  useLayoutEffect(() => {
    latest.current = onSwipe;
  });
  useEffect(() => {
    const element = surface.current;
    if (!element) return;
    const off = new AbortController();
    let swallow: AbortController | null = null;
    element.addEventListener(
      "pointerdown",
      (down) => {
        swallow?.abort();
        if (down.pointerType !== "touch" || !down.isPrimary) return;
        const gesture = new AbortController();
        const on = { signal: gesture.signal };
        const ours = (event: PointerEvent) => event.pointerId === down.pointerId;
        let taken = false;
        element.addEventListener(
          "gotpointercapture",
          (event) => {
            if (ours(event) && event.target !== down.target) taken = true;
          },
          on,
        );
        window.addEventListener(
          "pointerup",
          (up) => {
            if (!ours(up)) return;
            gesture.abort();
            const step = taken ? null : swipeStep({ startX: down.clientX, width: window.innerWidth, dx: up.clientX - down.clientX, dy: up.clientY - down.clientY, ms: up.timeStamp - down.timeStamp });
            if (step === null) return;
            const tap = new AbortController();
            swallow = tap;
            window.addEventListener("touchend", (event) => event.preventDefault(), { capture: true, passive: false, once: true, signal: tap.signal });
            window.setTimeout(() => tap.abort(), settleMs);
            latest.current(step);
          },
          on,
        );
        window.addEventListener("pointercancel", (event) => ours(event) && gesture.abort(), on);
      },
      { signal: off.signal },
    );
    return () => {
      off.abort();
      swallow?.abort();
    };
  }, [surface]);
}
