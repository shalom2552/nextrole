import { Link, useLocation } from "@tanstack/react-router";
import { type MouseEvent, useRef } from "react";
import { cn } from "@/lib/utils";
import { isCurrentItem, type PageNavItem, plainClick, useFocusPanelAfterNavigate } from "./PageNav";
import { segmentedChoice, segmentedCurrent, segmentedTrack } from "./SegmentedControl";
import { SegmentedScroller, segmentedScrollChoice } from "./SegmentedScroller";

interface SegmentedNavProps {
  label: string;
  items: readonly PageNavItem[];
  pick?: (index: number) => void;
}

export function SegmentedNav({ label, items, pick }: SegmentedNavProps) {
  const { pathname } = useLocation();
  const nav = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  return (
    <nav ref={nav} aria-label={label} data-slot="segmented-nav" className={cn(segmentedTrack, "flex w-fit items-center")}>
      <SegmentedScroller ref={scroller} over={nav} current={pathname}>
        <div data-slot="segmented-nav-choices" className="flex items-center gap-segment">
          {items.map((item, index) => (
            <SegmentedNavLink key={item.to} item={item} current={isCurrentItem(pathname, item)} pick={pick && (() => pick(index))} />
          ))}
        </div>
      </SegmentedScroller>
    </nav>
  );
}

function SegmentedNavLink({ item, current, pick }: { item: PageNavItem; current: boolean; pick?: () => void }) {
  const focusPanel = useFocusPanelAfterNavigate(current);
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    focusPanel(event);
    if (!pick || current || !plainClick(event)) return;
    event.preventDefault();
    pick();
  };
  return (
    <Link
      to={item.to}
      replace
      onClick={onClick}
      aria-current={current ? "page" : undefined}
      data-slot="segmented-choice"
      className={cn(segmentedChoice, segmentedScrollChoice, "text-view-tab", current && segmentedCurrent)}
    >
      {item.label}
      {item.count !== undefined && <span className="ms-chips tabular-nums">{item.count}</span>}
    </Link>
  );
}
