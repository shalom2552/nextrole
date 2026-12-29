import { type RefObject, useLayoutEffect, useState } from "react";

export function rootFontSize(): number {
  return Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
}

export function tokenWidth(token: string): number {
  const root = getComputedStyle(document.documentElement);
  return Number.parseFloat(root.getPropertyValue(token)) * Number.parseFloat(root.fontSize);
}

const widthReaches = (width: number, token: string) => width >= tokenWidth(token);

export function useReaches(target: RefObject<HTMLElement | null> | "main", token: string): boolean {
  const [reaches, setReaches] = useState(() => {
    const main = target === "main" ? document.querySelector("main") : null;
    return main !== null && widthReaches(main.clientWidth, token);
  });
  useLayoutEffect(() => {
    const box = target === "main" ? document.querySelector("main") : target.current;
    if (!box) return;
    const update = (width: number) => setReaches(widthReaches(width, token));
    update(box.clientWidth);
    const observer = new ResizeObserver(([entry]) => update(entry?.contentBoxSize[0]?.inlineSize ?? box.clientWidth));
    observer.observe(box);
    return () => observer.disconnect();
  }, [target, token]);
  return reaches;
}

export const useMainReaches = (token: string): boolean => useReaches("main", token);
