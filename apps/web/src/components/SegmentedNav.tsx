import { Link, useLocation } from "@tanstack/react-router";
import { useRef } from "react";
import { cn } from "@/lib/utils";
import { isCurrentItem, type PageNavItem, useFocusPanelAfterNavigate, useShownWhenCurrent } from "./PageNav";
import { segmentedChoice, segmentedCurrent, segmentedTrack } from "./SegmentedControl";
import { SegmentedScroller, segmentedScrollChoice } from "./SegmentedScroller";

interface SegmentedNavProps {
  label: string;
  items: readonly PageNavItem[];
}

export function SegmentedNav({ label, items }: SegmentedNavProps) {
  const { pathname } = useLocation();
  const nav = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  return (
    <nav ref={nav} aria-label={label} data-slot="segmented-nav" className={cn(segmentedTrack, "flex w-fit items-center")}>
      <SegmentedScroller ref={scroller} over={nav}>
        <div data-slot="segmented-nav-choices" className="flex items-center gap-segment">
          {items.map((item) => (
            <SegmentedNavLink key={item.to} item={item} current={isCurrentItem(pathname, item)} />
          ))}
        </div>
      </SegmentedScroller>
    </nav>
  );
}

function SegmentedNavLink({ item, current }: { item: PageNavItem; current: boolean }) {
  const ref = useRef<HTMLAnchorElement>(null);
  useShownWhenCurrent(ref, current);
  const focusPanel = useFocusPanelAfterNavigate(current);
  return (
    <Link
      ref={ref}
      to={item.to}
      replace
      onClick={focusPanel}
      aria-current={current ? "page" : undefined}
      data-slot="segmented-choice"
      className={cn(segmentedChoice, segmentedScrollChoice, "text-view-tab", current && segmentedCurrent)}
    >
      {item.label}
      {item.count !== undefined && <span className="ms-chips tabular-nums">{item.count}</span>}
    </Link>
  );
}
