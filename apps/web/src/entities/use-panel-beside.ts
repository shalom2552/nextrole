import { useLayoutEffect, useState } from "react";

function besideWidth(): number {
  const root = getComputedStyle(document.documentElement);
  return Number.parseFloat(root.getPropertyValue("--container-record-panel-beside")) * Number.parseFloat(root.fontSize);
}

export function usePanelBeside(): boolean {
  const [beside, setBeside] = useState(false);
  useLayoutEffect(() => {
    const main = document.querySelector("main");
    if (!main) return;
    const edge = besideWidth();
    const update = () => setBeside(main.clientWidth >= edge);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(main);
    return () => observer.disconnect();
  }, []);
  return beside;
}
