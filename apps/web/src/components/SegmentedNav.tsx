import { Link, useLocation } from "@tanstack/react-router";
import { useRef } from "react";
import { cn } from "@/lib/utils";
import { segmentedChoice, segmentedCurrent, segmentedTrack } from "./SegmentedControl";
import { SegmentedScroller, segmentedScrollChoice } from "./SegmentedScroller";

interface SegmentedNavProps {
  label: string;
  // `under`: other paths the item is current on, when it stands for several routes.
  items: readonly { label: string; to: string; under?: readonly string[] }[];
  // Views of one section (a type's fields) replace each other's entry, so Back leaves the section.
  replace?: boolean;
}

// A choice between sibling views, each its own route, in the segmented control's look at a list's view tabs' size.
export function SegmentedNav({ label, items, replace = false }: SegmentedNavProps) {
  const { pathname } = useLocation();
  const nav = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  return (
    <nav ref={nav} aria-label={label} className={cn(segmentedTrack, "flex w-fit items-center")}>
      <SegmentedScroller ref={scroller} over={nav}>
        <div className="flex items-center gap-segment">
          {items.map((item) => {
            const current = [item.to, ...(item.under ?? [])].some((path) => pathname === path || pathname.startsWith(`${path}/`));
            return (
              <Link
                key={item.to}
                to={item.to}
                replace={replace}
                aria-current={current ? "page" : undefined}
                data-slot="segmented-choice"
                className={cn(segmentedChoice, segmentedScrollChoice, "text-view-tab", current && segmentedCurrent)}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </SegmentedScroller>
    </nav>
  );
}
