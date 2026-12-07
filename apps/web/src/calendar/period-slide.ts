import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { dragStart } from "../components/drag-start";
import { canMove, timing } from "../dashboard/row-motion";
import { byEdge, type Step, swipeStep } from "./swipe";

interface Shift {
  x: number;
  opacity: number;
}

const still: Shift = { x: 0, opacity: 1 };
const settleMs = 1000;
const gap = (step: Step) => `${step} * var(--spacing-calendar-slide)`;
const partsOf = (surface: HTMLElement) => [...surface.querySelectorAll<HTMLElement>("[data-period]")];
const frameOf = ({ x, opacity }: Shift): Keyframe => ({ translate: `${x}px`, opacity });

function shiftOf(part: HTMLElement | undefined): Shift {
  if (!part) return still;
  const style = getComputedStyle(part);
  const opacity = Number.parseFloat(style.opacity);
  return { x: Number.parseFloat(style.translate) || 0, opacity: Number.isNaN(opacity) ? 1 : opacity };
}

function hold(parts: readonly HTMLElement[], shift: Shift | null) {
  for (const part of parts) {
    part.style.translate = shift ? `${shift.x}px` : "";
    part.style.opacity = shift ? String(shift.opacity) : "";
  }
}

export function usePeriodSlide(surface: RefObject<HTMLElement | null>, period: string, go: (step: Step) => void) {
  const latest = useRef(go);
  useLayoutEffect(() => {
    latest.current = go;
  });
  const running = useRef<Animation[]>([]);
  const shown = useRef(period);

  const stop = useCallback(() => {
    for (const animation of running.current) animation.cancel();
    running.current = [];
  }, []);
  const run = useCallback(
    (parts: readonly HTMLElement[], frames: Keyframe[], options: KeyframeAnimationOptions) => {
      stop();
      running.current = parts.map((part) => part.animate(frames, options));
    },
    [stop],
  );

  const leave = useCallback(
    (step: Step, then: () => void, dragged?: Shift) => {
      const element = surface.current;
      if (!element || !canMove(element)) return then();
      const { fade, easing } = timing();
      const parts = partsOf(element);
      const from = dragged ?? (running.current.length > 0 ? shiftOf(parts[0]) : still);
      if (dragged) hold(parts, null);
      run(parts, [frameOf(from), { translate: `calc(${from.x}px - ${gap(step)})`, opacity: 0 }], { duration: fade, easing, fill: "forwards" });
      requestAnimationFrame(() => requestAnimationFrame(then));
    },
    [surface, run],
  );

  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = period;
    const element = surface.current;
    if (before === period || !element) return;
    if (!canMove(element)) return stop();
    const step: Step = period > before ? 1 : -1;
    const { collapse, easing } = timing();
    run(partsOf(element), [{ translate: `calc(${gap(step)})`, opacity: 0 }, frameOf(still)], { duration: collapse, easing });
  }, [period, surface, run, stop]);

  useEffect(() => {
    const element = surface.current;
    if (!element) return;
    const off = new AbortController();
    let swallow: AbortController | null = null;
    const swallowTap = () => {
      const tap = new AbortController();
      swallow = tap;
      window.addEventListener("touchend", (event) => event.cancelable && event.preventDefault(), { capture: true, passive: false, once: true, signal: tap.signal });
      window.addEventListener("pointerdown", () => tap.abort(), { capture: true, signal: tap.signal });
      window.setTimeout(() => tap.abort(), settleMs);
    };
    element.addEventListener(
      "pointerdown",
      (down) => {
        if (down.pointerType !== "touch" || !down.isPrimary) return;
        const gesture = new AbortController();
        const on = { signal: gesture.signal };
        const ours = (event: PointerEvent) => event.pointerId === down.pointerId;
        const follows = canMove(element) && !byEdge(down.clientX, window.innerWidth);
        const width = Math.max(element.clientWidth, 1);
        let parts: HTMLElement[] | null = null;
        let shift = still;
        let frame = 0;
        let taken = false;
        const draw = () => {
          frame = 0;
          if (parts) hold(parts, shift);
        };
        const settle = () => {
          cancelAnimationFrame(frame);
          if (!parts) return;
          hold(parts, null);
          const { fade, easing } = timing();
          run(parts, [frameOf(shift), frameOf(still)], { duration: fade, easing });
        };
        element.addEventListener(
          "gotpointercapture",
          (event) => {
            if (!ours(event) || event.target === down.target) return;
            taken = true;
            settle();
            parts = null;
          },
          on,
        );
        window.addEventListener(
          "pointermove",
          (move) => {
            if (!ours(move) || taken || !follows) return;
            const dx = move.clientX - down.clientX;
            if (!parts) {
              if (Math.abs(dx) <= dragStart.tolerance || Math.abs(dx) < Math.abs(move.clientY - down.clientY)) return;
              parts = partsOf(element);
              stop();
            }
            shift = { x: dx, opacity: Math.max(0, 1 - Math.abs(dx) / width) };
            if (frame === 0) frame = requestAnimationFrame(draw);
          },
          on,
        );
        window.addEventListener(
          "pointerup",
          (up) => {
            if (!ours(up)) return;
            gesture.abort();
            const step = taken ? null : swipeStep({ startX: down.clientX, width: window.innerWidth, dx: up.clientX - down.clientX, dy: up.clientY - down.clientY, ms: up.timeStamp - down.timeStamp });
            if (step === null) {
              if (parts) swallowTap();
              return settle();
            }
            cancelAnimationFrame(frame);
            swallowTap();
            leave(step, () => latest.current(step), parts ? shift : undefined);
          },
          on,
        );
        window.addEventListener(
          "pointercancel",
          (event) => {
            if (!ours(event)) return;
            gesture.abort();
            settle();
          },
          on,
        );
      },
      { signal: off.signal },
    );
    return () => {
      off.abort();
      swallow?.abort();
    };
  }, [surface, run, stop, leave]);

  return useCallback((step: Step, then: () => void = () => latest.current(step)) => leave(step, then), [leave]);
}
