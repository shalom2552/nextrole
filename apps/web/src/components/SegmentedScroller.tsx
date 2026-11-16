import type { ReactNode, RefObject } from "react";
import { useScrollEdges, useSidewaysWheel } from "./scroll-edges";

interface SegmentedScrollerProps {
  ref: RefObject<HTMLDivElement | null>;
  // A box around the row whose rest (the track's padding, a button beside the row) takes the wheel too.
  over?: RefObject<HTMLElement | null>;
  children: ReactNode;
}

// A choice inside a `SegmentedScroller`: it keeps its width, and on a phone it is tall enough for the track around it to
// be a finger tall.
export const segmentedScrollChoice = "shrink-0 max-md:h-segment-touch";

// The part of a segmented track that scrolls sideways when its choices do not fit. The choices' tap areas reach over the
// track's padding, on a phone over its border too, so they are a finger tall; the scroller clips, so it spans that far
// and nothing scrolls up and down. It also clips a choice's focus outline, drawn inside.
export function SegmentedScroller({ ref, over, children }: SegmentedScrollerProps) {
  const { more, measure } = useScrollEdges(ref);
  useSidewaysWheel(ref, over);
  return (
    <div
      ref={ref}
      data-more={more}
      onScroll={measure}
      className="scroll-fade -my-segment flex min-w-0 scroll-px-scroll-fade items-center overflow-x-auto overflow-y-hidden py-segment [scrollbar-width:none] max-md:-my-[calc(var(--spacing-segment)+var(--spacing-hairline))] max-md:py-[calc(var(--spacing-segment)+var(--spacing-hairline))]"
    >
      {children}
    </div>
  );
}
