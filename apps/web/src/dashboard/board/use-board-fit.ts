import { useLayoutEffect, useState } from "react";
import { tokenWidth } from "../../hooks/use-main-reaches";

function boardFit(width: number, sides: number, column: number, side: number, gap: number): number {
  const main = Math.floor((width - sides * (side + gap) + gap) / (column + gap));
  return sides + Math.max(0, Number.isNaN(main) ? 0 : main);
}

export function useBoardFit(sides: number): [(element: HTMLElement | null) => void, number] {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [fit, setFit] = useState(0);
  useLayoutEffect(() => {
    const main = element?.closest("main");
    if (!element || !main) return;
    const update = () => {
      const style = getComputedStyle(element);
      const width = element.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
      const gap = Number.parseFloat(style.columnGap) || 0;
      setFit(boardFit(width, sides, tokenWidth("--spacing-widget-column"), tokenWidth("--spacing-dashboard-side"), gap));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(main);
    return () => observer.disconnect();
  }, [element, sides]);
  return [setElement, fit];
}
