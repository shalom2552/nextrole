import { type RefObject, useLayoutEffect, useState } from "react";

export function rootFontSize(): number {
  return Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
}

export function tokenWidth(token: string): number {
  const root = getComputedStyle(document.documentElement);
  return Number.parseFloat(root.getPropertyValue(token)) * Number.parseFloat(root.fontSize);
}

export function useReaches(target: RefObject<HTMLElement | null> | "main", token: string): boolean {
  const [reaches, setReaches] = useState(false);
  useLayoutEffect(() => {
    const box = target === "main" ? document.querySelector("main") : target.current;
    if (!box) return;
    const update = (width: number) => setReaches(width >= tokenWidth(token));
    update(box.clientWidth);
    const observer = new ResizeObserver(([entry]) => update(entry?.contentBoxSize[0]?.inlineSize ?? box.clientWidth));
    observer.observe(box);
    return () => observer.disconnect();
  }, [target, token]);
  return reaches;
}

export const useMainReaches = (token: string): boolean => useReaches("main", token);
