import { Link, useLocation } from "@tanstack/react-router";
import { type MouseEvent, useRef } from "react";
import { cn } from "@/lib/utils";
import { isCurrentItem, type PageNavItem, plainClick, useFocusPanelAfterNavigate } from "./PageNav";
import { segmentedChoice, segmentedCurrent, segmentedHit, segmentedTrack } from "./SegmentedControl";
import { SegmentedScroller, segmentedScrollChoice } from "./SegmentedScroller";

interface SegmentedNavProps {
  label: string;
  items: readonly PageNavItem[];
  at?: number;
  pick?: (index: number) => void;
}

export function SegmentedNav({ label, items, at, pick }: SegmentedNavProps) {
  const { pathname } = useLocation();
  const shown = at === undefined || at < 0 ? null : at;
  const nav = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  return (
    <nav ref={nav} aria-label={label} data-slot="segmented-nav" className={cn(segmentedTrack, "flex w-fit items-center")}>
      <SegmentedScroller ref={scroller} over={nav} current={shown === null ? pathname : String(shown)}>
        <div data-slot="segmented-nav-choices" className="flex items-center gap-segment">
          {items.map((item, index) => (
            <SegmentedNavLink
              key={item.to}
              item={item}
              current={isCurrentItem(pathname, item)}
              shown={shown === null ? isCurrentItem(pathname, item) : index === shown}
              pick={pick && (() => pick(index))}
            />
          ))}
        </div>
      </SegmentedScroller>
    </nav>
  );
}

function SegmentedNavLink({ item, current, shown, pick }: { item: PageNavItem; current: boolean; shown: boolean; pick?: () => void }) {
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
      data-current={shown ? "" : undefined}
      data-slot="segmented-choice"
      className={cn(segmentedChoice, segmentedHit, segmentedScrollChoice, "text-view-tab", shown && segmentedCurrent)}
    >
      {item.label}
      {item.count !== undefined && <span className="ms-chips tabular-nums">{item.count}</span>}
    </Link>
  );
}
