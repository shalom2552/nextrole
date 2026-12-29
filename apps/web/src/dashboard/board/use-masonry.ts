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
    const prevSpans = new Array<string>(children.length).fill("");
    const prevHeights = new Map<Element, number>();
    const settle = () => {
      let cleared = false;
      for (const child of children) {
        if (child.style.minHeight !== "") {
          child.style.minHeight = "";
          cleared = true;
        }
      }
      const spans = children.map((child) => Math.max(1, Math.ceil((child.getBoundingClientRect().height + gap) / unit)));
      let spansChanged = false;
      for (const [at, child] of children.entries()) {
        const next = String(spans[at]);
        if (prevSpans[at] !== next) {
          prevSpans[at] = next;
          child.style.setProperty("--card-rows", next);
          spansChanged = true;
        }
      }
      if (!cleared && !spansChanged && prevHeights.size > 0) return;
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
      for (const child of children) prevHeights.set(child, Math.round(child.getBoundingClientRect().height));
    };
    let frame = 0;
    const observer = new ResizeObserver((entries) => {
      const heightChanged = entries.some((entry) => {
        const next = Math.round(entry.borderBoxSize[0]?.blockSize ?? (entry.target as HTMLElement).getBoundingClientRect().height);
        return prevHeights.get(entry.target) !== next;
      });
      if (!heightChanged) return;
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
