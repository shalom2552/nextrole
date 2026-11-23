import type { ReactNode, RefObject } from "react";
import { useScrollEdges, useSidewaysWheel } from "./scroll-edges";

interface SegmentedScrollerProps {
  ref: RefObject<HTMLDivElement | null>;
  over?: RefObject<HTMLElement | null>;
  children: ReactNode;
}

export const segmentedScrollChoice = "shrink-0";

export function SegmentedScroller({ ref, over, children }: SegmentedScrollerProps) {
  const { more, measure } = useScrollEdges(ref);
  useSidewaysWheel(ref, over);
  return (
    <div
      ref={ref}
      data-more={more}
      onScroll={measure}
      className="scroll-fade -my-segment flex min-w-0 scroll-px-scroll-fade items-center overflow-x-auto overflow-y-hidden overscroll-x-contain py-segment [scrollbar-width:none] max-md:-my-[calc(var(--spacing-segment)+var(--spacing-hairline))] max-md:py-[calc(var(--spacing-segment)+var(--spacing-hairline))]"
    >
      {children}
    </div>
  );
}
