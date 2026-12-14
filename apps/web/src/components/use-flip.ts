import { useCallback, useLayoutEffect, useRef } from "react";
import { canMove, startOnNextFrame, timing } from "../settings/motion";

export interface Lifted {
  id: string;
  box: Pick<DOMRect, "left" | "top" | "width">;
}

export type Slide = (root: Element, lifted?: Lifted) => number;

export interface Sliding {
  selector: string;
  keyOf: (element: HTMLElement) => string;
}

interface Taken {
  root: Element;
  boxes: Map<string, Lifted["box"]>;
}

export function useFlip({ selector, keyOf }: Sliding): Slide {
  const taken = useRef<Taken | null>(null);
  const running = useRef<Animation[]>([]);
  useLayoutEffect(() => {
    const before = taken.current;
    if (!before) return;
    taken.current = null;
    for (const slide of running.current) slide.cancel();
    const { fade, easing } = timing();
    running.current = [...before.root.querySelectorAll<HTMLElement>(selector)].flatMap((element) => {
      const from = before.boxes.get(keyOf(element));
      const to = element.getBoundingClientRect();
      if (!from || from.width === 0 || to.width === 0) return [];
      const x = from.left - to.left;
      const y = from.top - to.top;
      if (Math.abs(x) < 1 && Math.abs(y) < 1) return [];
      element.style.setProperty("--slide-from", `${x}px ${y}px`);
      return [startOnNextFrame(element.animate([{ translate: "var(--slide-from)" }, { translate: "0 0" }], { duration: fade, easing, fill: "backwards" }))];
    });
  });
  return useCallback(
    (root: Element, lifted?: Lifted) => {
      if (!canMove(root)) return 0;
      const boxes = new Map<string, Lifted["box"]>([...root.querySelectorAll<HTMLElement>(selector)].map((element) => [keyOf(element), element.getBoundingClientRect()]));
      if (lifted) boxes.set(lifted.id, lifted.box);
      taken.current = { root, boxes };
      return timing().fade;
    },
    [selector, keyOf],
  );
}
