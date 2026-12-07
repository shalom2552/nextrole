import { type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { dragStart } from "../components/drag-start";
import { tokenWidth } from "../hooks/use-main-reaches";
import { canMove, timing } from "../settings/motion";
import { byEdge, type Step, swipeStep } from "./swipe";

interface Shift {
  x: number;
  opacity: number;
}

export interface PeriodSlide {
  step: (step: Step) => void;
  to: (firstDay: string, go: () => void) => void;
}

const still: Shift = { x: 0, opacity: 1 };
const settleMs = 1000;
const partsOf = (surface: HTMLElement) => [...surface.querySelectorAll<HTMLElement>("[data-period]")];
const frameOf = ({ x, opacity }: Shift): Keyframe => ({ translate: `${x}px`, opacity });
const slideWidth = () => tokenWidth("--spacing-calendar-slide");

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

export function usePeriodSlide(surface: RefObject<HTMLElement | null>, firstDay: string, goStep: (step: Step) => void): PeriodSlide {
  const latest = useRef(goStep);
  useLayoutEffect(() => {
    latest.current = goStep;
  });
  const running = useRef<Animation[]>([]);
  const shown = useRef(firstDay);
  const queued = useRef<(() => void)[]>([]);
  const frame = useRef(0);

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

  const later = useCallback((go: () => void) => {
    queued.current.push(go);
    const flush = () => {
      frame.current = requestAnimationFrame(() => {
        frame.current = requestAnimationFrame(() => {
          frame.current = 0;
          const next = queued.current.shift();
          if (queued.current.length > 0) flush();
          next?.();
        });
      });
    };
    if (frame.current === 0) flush();
  }, []);

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      queued.current = [];
    },
    [],
  );

  const leave = useCallback(
    (step: Step, go: () => void, dragged?: Shift) => {
      const element = surface.current;
      if (!element || !canMove(element)) return go();
      const { fade, easing } = timing();
      const parts = partsOf(element);
      const from = dragged ?? (running.current.length > 0 ? shiftOf(parts[0]) : still);
      if (dragged) hold(parts, null);
      run(parts, [frameOf(from), frameOf({ x: from.x - step * slideWidth(), opacity: 0 })], { duration: fade, easing, fill: "forwards" });
      later(go);
    },
    [surface, run, later],
  );

  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = firstDay;
    const element = surface.current;
    if (before === firstDay || !element) return;
    if (!canMove(element)) return stop();
    const step: Step = firstDay > before ? 1 : -1;
    const { collapse, easing } = timing();
    run(partsOf(element), [frameOf({ x: step * slideWidth(), opacity: 0 }), frameOf(still)], { duration: collapse, easing });
  }, [firstDay, surface, run, stop]);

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
        off.signal.addEventListener("abort", () => gesture.abort(), on);
        const ours = (event: PointerEvent) => event.pointerId === down.pointerId;
        const follows = canMove(element) && !byEdge(down.clientX, window.innerWidth);
        const width = Math.max(element.clientWidth, 1);
        let parts: HTMLElement[] | null = null;
        let shift = still;
        let drawing = 0;
        let taken = false;
        gesture.signal.addEventListener("abort", () => cancelAnimationFrame(drawing));
        const draw = () => {
          drawing = 0;
          if (parts) hold(parts, shift);
        };
        const settle = () => {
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
            cancelAnimationFrame(drawing);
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
            if (drawing === 0) drawing = requestAnimationFrame(draw);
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

  return useMemo(
    () => ({
      step: (step: Step) => leave(step, () => latest.current(step)),
      to: (day: string, go: () => void) => {
        if (queued.current.length > 0) return later(go);
        if (day === shown.current) return go();
        leave(day > shown.current ? 1 : -1, go);
      },
    }),
    [leave, later],
  );
}
