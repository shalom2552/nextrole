import { useCallback, useLayoutEffect, useRef } from "react";
import { canMove, timing } from "../settings/motion";

export interface Lifted {
  id: string;
  box: Pick<DOMRect, "left" | "top" | "width">;
}

export type Slide = (root: Element, lifted?: Lifted) => number;

export interface Sliding {
  selector: string;
  keyOf: (element: HTMLElement) => string;
  wait?: number;
}

interface Taken {
  root: Element;
  boxes: Map<string, Lifted["box"]>;
  until: number;
  stop: () => void;
}

export function useFlip({ selector, keyOf, wait = 0 }: Sliding): Slide {
  const taken = useRef<Taken | null>(null);
  const running = useRef<Animation[]>([]);
  useLayoutEffect(() => {
    const before = taken.current;
    if (!before) return;
    for (const slide of running.current) slide.cancel();
    running.current = [];
    const elements = [...before.root.querySelectorAll<HTMLElement>(selector)];
    const steps = elements.flatMap((element) => {
      const from = before.boxes.get(keyOf(element));
      const to = element.getBoundingClientRect();
      if (!from || from.width === 0 || to.width === 0) return [];
      const x = from.left - to.left;
      const y = from.top - to.top;
      return Math.abs(x) < 1 && Math.abs(y) < 1 ? [] : [{ element, x, y }];
    });
    const late = wait > 0 && performance.now() > before.until;
    if (steps.length === 0 && !late) return;
    taken.current = null;
    before.stop();
    if (late) return;
    const { fade, easing } = timing();
    running.current = steps.map(({ element, x, y }) => {
      element.style.setProperty("--slide-from", `${x}px ${y}px`);
      return element.animate([{ translate: "var(--slide-from)" }, { translate: "0 0" }], { duration: fade, easing });
    });
  });
  return useCallback(
    (root: Element, lifted?: Lifted) => {
      if (!canMove(root)) return 0;
      const boxes = new Map<string, Lifted["box"]>([...root.querySelectorAll<HTMLElement>(selector)].map((element) => [keyOf(element), element.getBoundingClientRect()]));
      if (lifted) boxes.set(lifted.id, lifted.box);
      taken.current?.stop();
      const stop = new AbortController();
      const drop = () => {
        taken.current = null;
        stop.abort();
      };
      if (wait > 0) {
        root.addEventListener("scroll", drop, { capture: true, signal: stop.signal });
        window.addEventListener("resize", drop, { signal: stop.signal });
      }
      taken.current = { root, boxes, until: performance.now() + wait, stop: () => stop.abort() };
      return timing().fade;
    },
    [selector, keyOf, wait],
  );
}
