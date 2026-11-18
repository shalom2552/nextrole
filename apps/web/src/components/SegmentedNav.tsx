import { Link, useLocation } from "@tanstack/react-router";
import { useRef } from "react";
import { cn } from "@/lib/utils";
import { segmentedChoice, segmentedCurrent, segmentedTrack } from "./SegmentedControl";
import { SegmentedScroller, segmentedScrollChoice } from "./SegmentedScroller";

interface SegmentedNavProps {
  label: string;
  items: readonly { label: string; to: string }[];
}

// A choice between sibling views of one section, each its own route, in the segmented control's look.
export function SegmentedNav({ label, items }: SegmentedNavProps) {
  const { pathname } = useLocation();
  const nav = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  return (
    <nav ref={nav} aria-label={label} className={cn(segmentedTrack, "flex w-fit items-center")}>
      <SegmentedScroller ref={scroller} over={nav}>
        <div className="flex items-center gap-segment">
          {items.map((item) => {
            const current = pathname === item.to || pathname.startsWith(`${item.to}/`);
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={current ? "page" : undefined}
                data-slot="segmented-choice"
                className={cn(segmentedChoice, segmentedScrollChoice, "text-segment-nav", current && segmentedCurrent)}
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
