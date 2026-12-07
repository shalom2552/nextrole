import { type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { tokenWidth } from "../hooks/use-main-reaches";
import { canMove, timing } from "../settings/motion";
import { dragStart } from "./drag-start";
import { byEdge, type Step, swipeStep } from "./swipe";

interface Shift {
  x: number;
  opacity: number;
}

export type SlideAt = string | number;

export interface Slide<At extends SlideAt> {
  step: (step: Step) => void;
  to: (at: At, go: () => void) => void;
  stay: () => void;
}

interface SlideOptions<At extends SlideAt> {
  from?: At;
  can?: (step: Step) => boolean;
}

const still: Shift = { x: 0, opacity: 1 };
const settleMs = 1000;
const resistance = 0.25;
const steepest = 3;
const always = () => true;
const sidewaysWidgets = "input, textarea, select, [contenteditable]:not([contenteditable='false']), [aria-orientation='horizontal']";
const partsOf = (surface: HTMLElement) => [...surface.querySelectorAll<HTMLElement>("[data-slide]")];
const frameOf = ({ x, opacity }: Shift): Keyframe => ({ translate: `${x}px`, opacity });
const slideWidth = () => tokenWidth("--spacing-slide");
const stepOf = (from: SlideAt, to: SlideAt): Step => (to > from ? 1 : -1);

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

function ownSideways(element: Element) {
  if (element.matches(sidewaysWidgets)) return true;
  const style = getComputedStyle(element);
  if (!/auto|manipulation|pan-x|pan-left|pan-right/.test(style.touchAction)) return true;
  const scrolls = style.overflowX === "auto" || style.overflowX === "scroll";
  return scrolls && (element.scrollWidth > element.clientWidth || style.overflowY === "hidden" || style.overflowY === "clip");
}

function startsOnSideways(target: EventTarget | null, surface: Element) {
  for (let at = target instanceof Element ? target : null; at && at !== surface; at = at.parentElement) if (ownSideways(at)) return true;
  return false;
}

export function useSlide<At extends SlideAt>(surface: RefObject<HTMLElement | null>, at: At, goStep: (step: Step) => void, { from = at, can = always }: SlideOptions<At> = {}): Slide<At> {
  const latest = useRef({ goStep, can });
  useLayoutEffect(() => {
    latest.current = { goStep, can };
  });
  const running = useRef<Animation[]>([]);
  const shown = useRef<SlideAt>(from);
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
      const start = dragged ?? (running.current.length > 0 ? shiftOf(parts[0]) : still);
      if (dragged) hold(parts, null);
      run(parts, [frameOf(start), frameOf({ x: start.x - step * slideWidth(), opacity: 0 })], { duration: fade, easing, fill: "forwards" });
      later(go);
    },
    [surface, run, later],
  );

  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = at;
    const element = surface.current;
    if (before === at || !element) return;
    if (!canMove(element)) return stop();
    const step = stepOf(before, at);
    const { collapse, easing } = timing();
    run(partsOf(element), [frameOf({ x: step * slideWidth(), opacity: 0 }), frameOf(still)], { duration: collapse, easing });
  }, [at, surface, run, stop]);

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
        const allowed = latest.current.can;
        if (byEdge(down.clientX, window.innerWidth) || !(allowed(1) || allowed(-1))) return;
        const follows = canMove(element);
        const gesture = new AbortController();
        const on = { signal: gesture.signal };
        off.signal.addEventListener("abort", () => gesture.abort(), on);
        const ours = (event: PointerEvent) => event.pointerId === down.pointerId;
        const width = Math.max(element.clientWidth, 1);
        let parts: HTMLElement[] | null = null;
        let shift = still;
        let drawing = 0;
        let taken = false;
        let decided = false;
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
        const give = () => {
          taken = true;
          cancelAnimationFrame(drawing);
          settle();
          parts = null;
        };
        element.addEventListener("gotpointercapture", (event) => ours(event) && event.target !== down.target && give(), on);
        window.addEventListener("touchmove", (event) => !taken && event.defaultPrevented && give(), on);
        window.addEventListener(
          "pointermove",
          (move) => {
            if (!ours(move) || taken) return;
            const dx = move.clientX - down.clientX;
            const dy = move.clientY - down.clientY;
            if (!decided) {
              if (Math.hypot(dx, dy) <= dragStart.tolerance) return;
              decided = true;
              if (Math.abs(dy) > steepest * Math.abs(dx) || startsOnSideways(down.target, element)) return give();
            }
            if (!parts) {
              if (!follows || Math.abs(dx) < Math.abs(dy)) return;
              parts = partsOf(element);
              stop();
            }
            const x = allowed(dx < 0 ? 1 : -1) ? dx : dx * resistance;
            shift = { x, opacity: Math.max(0, 1 - Math.abs(x) / width) };
            if (drawing === 0) drawing = requestAnimationFrame(draw);
          },
          on,
        );
        window.addEventListener(
          "pointerup",
          (up) => {
            if (!ours(up)) return;
            gesture.abort();
            const swiped = taken
              ? null
              : swipeStep({ startX: down.clientX, width: window.innerWidth, dx: up.clientX - down.clientX, dy: up.clientY - down.clientY, ms: up.timeStamp - down.timeStamp });
            const step = swiped !== null && latest.current.can(swiped) ? swiped : null;
            if (step === null) {
              if (parts) swallowTap();
              return settle();
            }
            swallowTap();
            leave(step, () => latest.current.goStep(step), parts ? shift : undefined);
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
      step: (step: Step) => leave(step, () => latest.current.goStep(step)),
      to: (target: At, go: () => void) => {
        if (queued.current.length > 0) return later(go);
        if (target === shown.current) return go();
        leave(stepOf(shown.current, target), go);
      },
      stay: () => {
        cancelAnimationFrame(frame.current);
        frame.current = 0;
        queued.current = [];
        const element = surface.current;
        if (!element || running.current.length === 0) return;
        const parts = partsOf(element);
        if (!canMove(element)) return stop();
        const { collapse, easing } = timing();
        run(parts, [frameOf(shiftOf(parts[0])), frameOf(still)], { duration: collapse, easing });
      },
    }),
    [leave, later, surface, run, stop],
  );
}
