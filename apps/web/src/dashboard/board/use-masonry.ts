import { useLayoutEffect } from "react";

export function useMasonry(grid: HTMLElement | null, cards: string): void {
  useLayoutEffect(() => {
    if (!grid || cards === "") return;
    const style = getComputedStyle(grid);
    const unit = Number.parseFloat(style.gridAutoRows);
    const gap = Number.parseFloat(style.columnGap);
    const spans = new Map<Element, number>();
    const place = (card: HTMLElement, height: number) => {
      const span = Math.max(1, Math.ceil((height + gap) / unit));
      if (spans.get(card) === span) return;
      spans.set(card, span);
      card.style.setProperty("--card-rows", String(span));
    };
    const children = [...grid.children].filter((child): child is HTMLElement => child instanceof HTMLElement);
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const height = entry.borderBoxSize[0]?.blockSize;
        if (height !== undefined && entry.target instanceof HTMLElement) place(entry.target, height);
      }
    });
    const heights = children.map((child) => child.getBoundingClientRect().height);
    for (const [at, child] of children.entries()) {
      place(child, heights[at] ?? 0);
      observer.observe(child);
    }
    return () => {
      observer.disconnect();
      for (const child of children) child.style.removeProperty("--card-rows");
    };
  }, [grid, cards]);
}
