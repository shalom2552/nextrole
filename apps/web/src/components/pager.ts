import { type RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { canMove } from "../settings/motion";
import { dragStart } from "./drag-start";
import { byEdge, pageTurn, type Step, startsOnSideways, swallowTap } from "./swipe";

export type PagerAt = string | number;

export interface Beside<At extends PagerAt> {
  step: Step;
  at: At;
}

export interface Pager<At extends PagerAt> {
  beside: Beside<At> | null;
  to: (at: At, go: () => void) => void;
  stay: () => void;
}

interface PagerOptions {
  can?: (step: Step) => boolean;
}

interface Sample {
  time: number;
  x: number;
}

const resistance = 0.25;
const steepest = 3;
const sampleMs = 100;
const always = () => true;
const partsOf = (surface: HTMLElement) => [...surface.querySelectorAll<HTMLElement>("[data-pager]")];
const widthOf = (parts: readonly HTMLElement[]) => Math.max(parts[0]?.offsetWidth ?? 0, 1);
const shiftOf = (part: HTMLElement | undefined) => (part ? Number.parseFloat(getComputedStyle(part).translate) || 0 : 0);
const stepOf = (from: PagerAt, to: PagerAt): Step => (to > from ? 1 : -1);

function hold(parts: readonly HTMLElement[], x: number | null) {
  for (const part of parts) part.style.translate = x === null ? "" : `${x}px`;
}

function slideTiming(distance: number, speed: number) {
  const root = getComputedStyle(document.documentElement);
  const least = Number.parseFloat(root.getPropertyValue("--duration-quick")) || 0;
  const most = Number.parseFloat(root.getPropertyValue("--duration-page")) || 0;
  return { duration: Math.min(most, Math.max(least, distance / Math.abs(speed))), easing: root.getPropertyValue("--ease-sheet").trim() || "ease-out" };
}

function speedOf(samples: readonly Sample[], now: number) {
  const last = samples.at(-1);
  if (!last || now - last.time > sampleMs) return 0;
  const first =
    samples[
      Math.max(
        0,
        Math.min(
          samples.findIndex((sample) => sample.time >= now - sampleMs),
          samples.length - 2,
        ),
      )
    ];
  return first && last.time > first.time ? (last.x - first.x) / (last.time - first.time) : 0;
}

export function usePager<At extends PagerAt>(surface: RefObject<HTMLElement | null>, at: At, goStep: (step: Step) => void, { can = always }: PagerOptions = {}): Pager<At> {
  const latest = useRef({ at, goStep, can });
  useLayoutEffect(() => {
    latest.current = { at, goStep, can };
  });
  const [beside, setBeside] = useState<Beside<At> | null>(null);
  const besideGo = useRef<{ step: Step; go: () => void } | null>(null);
  const asked = useRef(false);
  const running = useRef<Animation[]>([]);
  const shown = useRef(at);

  const motion = useMemo(() => {
    const stop = () => {
      for (const animation of running.current) animation.cancel();
      running.current = [];
    };
    const forget = () => {
      besideGo.current = null;
      asked.current = false;
      setBeside(null);
    };
    const goFor = (step: Step) => {
      const kept = besideGo.current;
      return kept?.step === step ? kept.go : () => latest.current.goStep(step);
    };
    const slide = (element: HTMLElement, from: number, step: Step | null, speed = 0) => {
      const parts = partsOf(element);
      const to = step === null ? 0 : -step * widthOf(parts);
      stop();
      hold(parts, null);
      const options: KeyframeAnimationOptions = { ...slideTiming(Math.abs(to - from), speed), fill: "forwards" };
      running.current = parts.map((part) => part.animate([{ translate: `${from}px` }, { translate: `${to}px` }], options));
      const [first] = running.current;
      if (!first) return step === null ? forget() : goFor(step)();
      first.onfinish = () => {
        if (step !== null) return goFor(step)();
        stop();
        forget();
      };
    };
    return { stop, forget, goFor, slide };
  }, []);

  useLayoutEffect(() => {
    if (shown.current === at) return;
    shown.current = at;
    motion.stop();
    const element = surface.current;
    if (element) hold(partsOf(element), null);
    motion.forget();
  }, [at, surface, motion]);

  useLayoutEffect(() => {
    const element = surface.current;
    if (!asked.current || !beside || !element) return;
    asked.current = false;
    motion.slide(element, shiftOf(partsOf(element)[0]), beside.step);
  }, [beside, surface, motion]);

  useEffect(() => () => motion.stop(), [motion]);

  useEffect(() => {
    const element = surface.current;
    if (!element) return;
    const off = new AbortController();
    let swallow: AbortController | null = null;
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
        const samples: Sample[] = [{ time: down.timeStamp, x: down.clientX }];
        let parts: HTMLElement[] | null = null;
        let width = 1;
        let base = 0;
        let x = 0;
        let drawing = 0;
        let taken = false;
        let decided = false;
        gesture.signal.addEventListener("abort", () => cancelAnimationFrame(drawing));
        const draw = () => {
          drawing = 0;
          if (parts) hold(parts, x);
        };
        const follow = (clientX: number) => {
          const raw = Math.max(-width, Math.min(width, base + clientX - down.clientX));
          x = allowed(raw < 0 ? 1 : -1) ? raw : raw * resistance;
        };
        const give = () => {
          taken = true;
          cancelAnimationFrame(drawing);
          if (parts) motion.slide(element, x, null);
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
              width = widthOf(parts);
              base = shiftOf(parts[0]);
              motion.stop();
            }
            samples.push({ time: move.timeStamp, x: move.clientX });
            follow(move.clientX);
            if (drawing === 0) drawing = requestAnimationFrame(draw);
          },
          on,
        );
        window.addEventListener(
          "pointerup",
          (up) => {
            if (!ours(up)) return;
            gesture.abort();
            if (taken) return;
            const dx = up.clientX - down.clientX;
            if (!parts) {
              if (follows || Math.abs(dx) < Math.abs(up.clientY - down.clientY)) return;
              const step = pageTurn({ shift: dx, width: widthOf(partsOf(element)), dx, speed: dx / Math.max(up.timeStamp - down.timeStamp, 1) });
              if (step === null || !allowed(step)) return;
              swallow = swallowTap();
              return motion.goFor(step)();
            }
            follow(up.clientX);
            const speed = speedOf(samples, up.timeStamp);
            const step = pageTurn({ shift: x, width, dx, speed });
            swallow = swallowTap();
            motion.slide(element, x, step !== null && allowed(step) ? step : null, speed);
          },
          on,
        );
        window.addEventListener(
          "pointercancel",
          (event) => {
            if (!ours(event)) return;
            gesture.abort();
            if (parts) motion.slide(element, x, null);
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
  }, [surface, motion]);

  return useMemo(
    () => ({
      beside,
      to: (target: At, go: () => void) => {
        const element = surface.current;
        if (target === latest.current.at || !element || !canMove(element)) return go();
        const step = stepOf(latest.current.at, target);
        besideGo.current = { step, go };
        asked.current = true;
        setBeside({ step, at: target });
      },
      stay: () => {
        const element = surface.current;
        if (!element || running.current.length === 0) return motion.forget();
        if (!canMove(element)) {
          motion.stop();
          hold(partsOf(element), null);
          return motion.forget();
        }
        motion.slide(element, shiftOf(partsOf(element)[0]), null);
      },
    }),
    [beside, surface, motion],
  );
}
