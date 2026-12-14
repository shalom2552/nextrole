import { useLayoutEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { canMove, startOnNextFrame, timing } from "../settings/motion";

export function slideHeightFrom(box: HTMLElement, from: number, easing = timing().easing): Animation | undefined {
  const to = box.getBoundingClientRect().height;
  if (Math.abs(to - from) < 1) return undefined;
  const keyframes = { height: [`${from}px`, `${to}px`], maxHeight: ["none", "none"], overflow: ["clip", "clip"] };
  return startOnNextFrame(box.animate(keyframes, { duration: timing().collapse, easing, fill: "backwards" }));
}

export function slideHeight(box: Element | null | undefined, change: () => void, settle?: () => void): Animation | undefined {
  if (!(box instanceof HTMLElement) || !canMove(box)) {
    flushSync(change);
    settle?.();
    return undefined;
  }
  const from = box.getBoundingClientRect().height;
  flushSync(change);
  settle?.();
  return slideHeightFrom(box, from);
}

export function useHeightSlide<T extends HTMLElement>(key: unknown) {
  const box = useRef<T>(null);
  const last = useRef({ key, height: 0 });
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const { key: before, height: from } = last.current;
    last.current = { key, height: element.getBoundingClientRect().height };
    if (before !== key && canMove(element)) slideHeightFrom(element, from);
  });
  return box;
}
