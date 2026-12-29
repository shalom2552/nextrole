import { type RefObject, startTransition, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { canMove, durationOf } from "../settings/motion";
import { dragStart } from "./drag-start";
import { byEdge, pageTurn, type Step, startsOnSideways, swallowTap } from "./swipe";

export type PagerAt = string | number;

export interface Beside<At extends PagerAt> {
  step: Step;
  at: At;
}

export interface Pager<At extends PagerAt> {
  beside: Beside<At> | null;
  heading: Step | null;
  aim: At | null;
  settled: At | null;
  step: (step: Step) => void;
  to: (at: At, go: () => unknown) => void;
  stay: () => void;
}

interface From<At extends PagerAt> {
  from: At;
}

interface PagerOptions {
  can?: (step: Step) => boolean;
  ready?: boolean;
  scope?: string;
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

function paging(element: HTMLElement | null, on: boolean) {
  element?.toggleAttribute("data-paging", on);
}

function hold(parts: readonly HTMLElement[], x: number | null) {
  for (const part of parts) part.style.translate = x === null ? "" : `${x}px`;
}

function slideTiming(distance: number, speed: number) {
  const root = getComputedStyle(document.documentElement);
  const least = durationOf(root, "--duration-quick");
  const most = durationOf(root, "--duration-page");
  return { duration: speed === 0 ? most : Math.min(most, Math.max(least, distance / Math.abs(speed))), easing: root.getPropertyValue("--ease-sheet").trim() || "ease-out" };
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

export function usePager<At extends PagerAt>(surface: RefObject<HTMLElement | null>, at: At, goStep: (step: Step) => unknown, { can = always, ready = true, scope }: PagerOptions = {}): Pager<At> {
  const scopeKey = scope === undefined ? String(at) : `${scope}:${at}`;
  const latest = useRef({ at, scopeKey, goStep, can });
  useLayoutEffect(() => {
    latest.current = { at, scopeKey, goStep, can };
  });
  const current = useMemo(() => ({ scope, at }), [scope, at]);
  const deferred = useDeferredValue<{ scope: string | undefined; at: At } | null>(current, null);
  const [woken, setWoken] = useState<string | null>(null);
  const settled = woken === scopeKey ? at : ready && deferred !== null && deferred.scope === scope ? deferred.at : null;
  const drawn = useRef(settled);
  useLayoutEffect(() => {
    drawn.current = settled;
  });
  const [beside, setBeside] = useState<(Beside<At> & From<At>) | null>(null);
  const [heading, setHeading] = useState<({ step: Step } & From<At>) | null>(null);
  const [aim, setAim] = useState<({ at: At } & From<At>) | null>(null);
  const besideGo = useRef<{ step: Step; go: () => unknown } | null>(null);
  const asked = useRef(false);
  const running = useRef<Animation[]>([]);
  const toward = useRef<Step | null>(null);
  const sent = useRef<{ step: Step } | null>(null);
  const queued = useRef<(() => void)[]>([]);
  const rebase = useRef<((by: number) => void) | null>(null);
  const shown = useRef(at);

  const motion = useMemo(() => {
    const stop = () => {
      for (const animation of running.current) animation.cancel();
      running.current = [];
      toward.current = null;
    };
    const forget = () => {
      besideGo.current = null;
      asked.current = false;
      paging(surface.current, rebase.current !== null);
      setBeside(null);
      setHeading(null);
      setAim(null);
    };
    const slide = (element: HTMLElement, from: number, step: Step | null, speed = 0) => {
      const parts = partsOf(element);
      const to = step === null ? 0 : -step * widthOf(parts);
      stop();
      hold(parts, null);
      toward.current = step;
      paging(element, true);
      setHeading(step === null ? null : { from: latest.current.at, step });
      if (step === null) setAim(null);
      const options: KeyframeAnimationOptions = { ...slideTiming(Math.abs(to - from), speed), fill: "forwards" };
      running.current = parts.map((part) => part.animate([{ translate: `${from}px` }, { translate: `${to}px` }], options));
      const [first] = running.current;
      if (!first) return step === null ? forget() : goFor(step)();
      first.onfinish = () => {
        toward.current = null;
        if (step !== null) return goFor(step)();
        stop();
        forget();
      };
    };
    const rest = () => {
      sent.current = null;
      queued.current = [];
      const element = surface.current;
      if (!element || running.current.length === 0) return forget();
      if (!canMove(element)) {
        stop();
        hold(partsOf(element), null);
        return forget();
      }
      slide(element, shiftOf(partsOf(element)[0]), null);
    };
    const goFor = (step: Step) => {
      const kept = besideGo.current;
      const go = kept?.step === step ? kept.go : () => latest.current.goStep(step);
      return () => {
        const ticket = { step };
        sent.current = ticket;
        const done = go();
        if (!(done instanceof Promise)) return;
        const check = () => {
          if (sent.current === ticket) rest();
        };
        done.then(check, check);
      };
    };
    return { stop, forget, goFor, slide, rest };
  }, [surface]);

  useLayoutEffect(() => {
    if (shown.current === at) return;
    shown.current = at;
    const by = sent.current?.step ?? 0;
    sent.current = null;
    motion.stop();
    besideGo.current = null;
    asked.current = false;
    const element = surface.current;
    paging(element, rebase.current !== null);
    if (element) {
      const parts = partsOf(element);
      hold(parts, null);
      rebase.current?.(by * widthOf(parts));
    }
    const next = queued.current;
    queued.current = [];
    for (const run of next) run();
  }, [at, surface, motion]);

  useEffect(() => {
    setBeside((was) => (was && was.from !== at ? null : was));
    setHeading((was) => (was && was.from !== at ? null : was));
    setAim((was) => (was && was.from !== at ? null : was));
  }, [at]);

  useLayoutEffect(() => {
    const element = surface.current;
    if (!asked.current || !beside || !element) return;
    asked.current = false;
    motion.slide(element, shiftOf(partsOf(element)[0]), beside.step);
  }, [beside, surface, motion]);

  useEffect(
    () => () => {
      queued.current = [];
      sent.current = null;
      motion.stop();
    },
    [motion],
  );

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
        if (drawn.current !== latest.current.at) setWoken(latest.current.scopeKey);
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
        const moveBy = (by: number) => {
          base += by;
          x += by;
          if (parts) hold(parts, x);
        };
        gesture.signal.addEventListener("abort", () => {
          cancelAnimationFrame(drawing);
          if (rebase.current === moveBy) rebase.current = null;
        });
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
              paging(element, true);
              parts = partsOf(element);
              width = widthOf(parts);
              base = shiftOf(parts[0]);
              x = base;
              const caught = toward.current;
              motion.stop();
              hold(parts, base);
              queued.current = [];
              rebase.current = moveBy;
              if (caught !== null) motion.goFor(caught)();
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

  return useMemo(() => {
    const here = () => {
      const element = surface.current;
      return element && canMove(element) ? element : null;
    };
    const shiftNow = (element: HTMLElement) => shiftOf(partsOf(element)[0]);
    const to = (target: At, go: () => unknown) => {
      if (sent.current !== null) {
        queued.current.push(() => to(target, go));
        return;
      }
      const element = here();
      if (!element) return void go();
      if (target === latest.current.at) {
        if (toward.current !== null) motion.slide(element, shiftNow(element), null);
        setAim(null);
        return void go();
      }
      const step = stepOf(latest.current.at, target);
      besideGo.current = { step, go };
      asked.current = true;
      const from = latest.current.at;
      setAim({ from, at: target });
      startTransition(() => setBeside({ from, step, at: target }));
    };
    const step = (by: Step) => {
      if (sent.current !== null || toward.current === by) {
        queued.current.push(() => step(by));
        return;
      }
      if (!latest.current.can(by)) return;
      const element = here();
      if (!element) return void latest.current.goStep(by);
      motion.slide(element, shiftNow(element), toward.current === -by ? null : by);
    };
    return {
      beside: beside && beside.from === at && beside.at !== at ? { step: beside.step, at: beside.at } : null,
      heading: heading?.from === at ? heading.step : null,
      aim: aim?.from === at ? aim.at : null,
      settled,
      step,
      to,
      stay: motion.rest,
    };
  }, [at, beside, heading, aim, settled, surface, motion]);
}
