import { useCallback, useLayoutEffect, useRef } from "react";
import { canMove, timing } from "../row-motion";

export interface Lifted {
  id: string;
  box: DOMRect;
}

export type Slide = (root: Element, lifted?: Lifted) => number;

interface Taken {
  root: Element;
  boxes: Map<string, DOMRect>;
}

const sliding = "[data-widget-id], [data-slot=drop-slot]";

const keyOf = (element: HTMLElement) => element.dataset.widgetId ?? element.dataset.slot ?? "";

export function useFlip(): Slide {
  const taken = useRef<Taken | null>(null);
  const running = useRef<Animation[]>([]);
  useLayoutEffect(() => {
    const before = taken.current;
    taken.current = null;
    if (!before) return;
    const elements = [...before.root.querySelectorAll<HTMLElement>(sliding)];
    for (const slide of running.current) slide.cancel();
    const steps = elements.flatMap((element) => {
      const from = before.boxes.get(keyOf(element));
      const to = element.getBoundingClientRect();
      if (!from || from.width === 0 || to.width === 0) return [];
      const x = from.left - to.left;
      const y = from.top - to.top;
      return Math.abs(x) < 1 && Math.abs(y) < 1 ? [] : [{ element, x, y }];
    });
    const { fade, easing } = timing();
    running.current = steps.map(({ element, x, y }) => {
      element.style.setProperty("--slide-from", `${x}px ${y}px`);
      return element.animate([{ translate: "var(--slide-from)" }, { translate: "0 0" }], { duration: fade, easing });
    });
  });
  return useCallback((root: Element, lifted?: Lifted) => {
    if (!canMove(root)) return 0;
    const boxes = new Map([...root.querySelectorAll<HTMLElement>(sliding)].map((element) => [keyOf(element), element.getBoundingClientRect()]));
    if (lifted) boxes.set(lifted.id, lifted.box);
    taken.current = { root, boxes };
    return timing().fade;
  }, []);
}
