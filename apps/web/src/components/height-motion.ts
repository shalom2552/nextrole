import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { canMove, startOnNextFrame, timing } from "../settings/motion";

type Axis = "height" | "width";

const sliding: Record<Axis, WeakMap<HTMLElement, Animation>> = {
  height: new WeakMap(),
  width: new WeakMap(),
};

function slideAxisFrom(axis: Axis, box: HTMLElement, from: number, easing = timing().easing): Animation | undefined {
  const map = sliding[axis];
  map.get(box)?.cancel();
  map.delete(box);
  const to = box.getBoundingClientRect()[axis];
  if (Math.abs(to - from) < 1) return undefined;
  const keyframes = axis === "height" ? { height: [`${from}px`, `${to}px`], maxHeight: ["none", "none"], overflow: ["clip", "clip"] } : { width: [`${from}px`, `${to}px`], overflow: ["clip", "clip"] };
  const slide = startOnNextFrame(box.animate(keyframes, { duration: timing().collapse, easing, fill: "backwards" }));
  map.set(box, slide);
  return slide;
}

function useAxisSlide<T extends HTMLElement>(axis: Axis, key: unknown) {
  const last = useRef<number | null>(null);
  const [box] = useState(() => {
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(([entry]) => {
            const size = entry?.borderBoxSize[0];
            last.current = (axis === "height" ? size?.blockSize : size?.inlineSize) ?? null;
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
  // biome-ignore lint/correctness/useExhaustiveDependencies: the key is what changes the size.
  useLayoutEffect(() => {
    if (last.current !== null && box.current && canMove(box.current)) slideAxisFrom(axis, box.current, last.current);
  }, [key]);
  return box;
}

export function slideHeightFrom(box: HTMLElement, from: number, easing = timing().easing): Animation | undefined {
  return slideAxisFrom("height", box, from, easing);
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
  return useAxisSlide<T>("height", key);
}

export function slideWidthFrom(box: HTMLElement, from: number, easing = timing().easing): Animation | undefined {
  return slideAxisFrom("width", box, from, easing);
}

export function useWidthSlide<T extends HTMLElement>(key: unknown) {
  return useAxisSlide<T>("width", key);
}
