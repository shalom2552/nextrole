import { useLayoutEffect, useState } from "react";

export function tokenWidth(token: string): number {
  const root = getComputedStyle(document.documentElement);
  return Number.parseFloat(root.getPropertyValue(token)) * Number.parseFloat(root.fontSize);
}

export function useMainReaches(token: string): boolean {
  const [reaches, setReaches] = useState(false);
  useLayoutEffect(() => {
    const main = document.querySelector("main");
    if (!main) return;
    const update = (width: number) => setReaches(width >= tokenWidth(token));
    update(main.clientWidth);
    const observer = new ResizeObserver(([entry]) => update(entry?.contentBoxSize[0]?.inlineSize ?? main.clientWidth));
    observer.observe(main);
    return () => observer.disconnect();
  }, [token]);
  return reaches;
}
