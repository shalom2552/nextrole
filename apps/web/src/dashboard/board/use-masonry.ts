import { useLayoutEffect } from "react";

interface Placed {
  card: HTMLElement;
  start: number;
  end: number;
  left: number;
  right: number;
}

export function useMasonry(grid: HTMLElement | null, cards: string): void {
  useLayoutEffect(() => {
    if (!grid) return;
    return () => {
      for (const child of grid.children) {
        if (!(child instanceof HTMLElement)) continue;
        child.style.removeProperty("--card-rows");
        child.style.minHeight = "";
      }
    };
  }, [grid]);
  useLayoutEffect(() => {
    if (!grid || cards === "") return;
    const style = getComputedStyle(grid);
    const unit = Number.parseFloat(style.gridAutoRows);
    const gap = Number.parseFloat(style.columnGap);
    const children = [...grid.children].filter((child): child is HTMLElement => child instanceof HTMLElement);
    const settle = () => {
      for (const child of children) child.style.minHeight = "";
      const spans = children.map((child) => Math.max(1, Math.ceil((child.getBoundingClientRect().height + gap) / unit)));
      for (const [at, child] of children.entries()) child.style.setProperty("--card-rows", String(spans[at]));
      const placed: Placed[] = children.flatMap((card, at) => {
        if (card.offsetParent === null) return [];
        const start = Math.round(card.offsetTop / unit);
        return [{ card, start, end: start + (spans[at] ?? 1), left: card.offsetLeft, right: card.offsetLeft + card.offsetWidth }];
      });
      for (const above of placed) {
        const below = placed.filter((other) => other.start >= above.end && other.left < above.right && other.right > above.left);
        const reach = Math.min(...below.map((other) => other.start));
        if (Number.isFinite(reach) && reach > above.end) above.card.style.minHeight = `${(reach - above.start) * unit - gap}px`;
      }
    };
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(settle);
    });
    settle();
    for (const child of children) observer.observe(child);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [grid, cards]);
}
