import { type ReactNode, type RefObject, useLayoutEffect } from "react";
import { useScrollEdges, useSidewaysWheel } from "./scroll-edges";

interface SegmentedScrollerProps {
  ref: RefObject<HTMLDivElement | null>;
  over?: RefObject<HTMLElement | null>;
  current: string | null;
  children: ReactNode;
}

export const segmentedScrollChoice = "shrink-0";

const currentChoice = '[data-current], [aria-selected="true"]';

function revealCurrent(box: HTMLElement) {
  const choice = box.querySelector<HTMLElement>(currentChoice);
  if (!choice) return;
  const fade = Number.parseFloat(getComputedStyle(box).scrollPaddingInlineStart) || 0;
  const start = choice.offsetLeft - fade;
  const end = choice.offsetLeft + choice.offsetWidth + fade;
  if (start < box.scrollLeft) box.scrollLeft = start;
  else if (end > box.scrollLeft + box.clientWidth) box.scrollLeft = end - box.clientWidth;
}

function useCurrentShown(ref: RefObject<HTMLDivElement | null>, current: string | null) {
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box || current === null) return;
    const reveal = () => revealCurrent(box);
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(box);
    for (const child of [...box.children, box.querySelector(currentChoice)]) if (child) observer.observe(child);
    return () => observer.disconnect();
  }, [ref, current]);
}

export function SegmentedScroller({ ref, over, current, children }: SegmentedScrollerProps) {
  const { more, measure } = useScrollEdges(ref);
  useSidewaysWheel(ref, over);
  useCurrentShown(ref, current);
  return (
    <div
      ref={ref}
      data-more={more}
      onScroll={measure}
      className="edge-fade relative -my-segment flex min-w-0 scroll-px-scroll-fade items-center overflow-x-auto overflow-y-hidden overscroll-x-contain py-segment [scrollbar-width:none] pointer-coarse:-my-[calc((var(--spacing-button-hit)-var(--spacing-segment-choice))/2)] pointer-coarse:py-[calc((var(--spacing-button-hit)-var(--spacing-segment-choice))/2)]"
    >
      {children}
    </div>
  );
}
