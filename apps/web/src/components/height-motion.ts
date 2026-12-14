import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { canMove, startOnNextFrame, timing } from "../settings/motion";

const sliding = new WeakMap<HTMLElement, Animation>();

export function slideHeightFrom(box: HTMLElement, from: number, easing = timing().easing): Animation | undefined {
  sliding.get(box)?.cancel();
  sliding.delete(box);
  const to = box.getBoundingClientRect().height;
  if (Math.abs(to - from) < 1) return undefined;
  const keyframes = { height: [`${from}px`, `${to}px`], maxHeight: ["none", "none"], overflow: ["clip", "clip"] };
  const slide = startOnNextFrame(box.animate(keyframes, { duration: timing().collapse, easing, fill: "backwards" }));
  sliding.set(box, slide);
  return slide;
}

export function slideHeight(box: Element | null | undefined, change: () => void): Animation | undefined {
  if (!(box instanceof HTMLElement) || !canMove(box)) {
    flushSync(change);
    return undefined;
  }
  const from = box.getBoundingClientRect().height;
  flushSync(change);
  return slideHeightFrom(box, from);
}

export function useHeightSlide<T extends HTMLElement>(key: unknown) {
  const last = useRef<number | null>(null);
  const [box] = useState(() => {
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(([entry]) => {
            last.current = entry?.borderBoxSize[0]?.blockSize ?? null;
          });
    const follow = (node: T | null) => {
      follow.current = node;
      observer?.disconnect();
      last.current = null;
      if (node) observer?.observe(node);
    };
    follow.current = null as T | null;
    return follow;
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: the key is what changes the height.
  useLayoutEffect(() => {
    if (last.current !== null && box.current && canMove(box.current)) slideHeightFrom(box.current, last.current);
  }, [key]);
  return box;
}
