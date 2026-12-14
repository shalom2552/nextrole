import { Link } from "@tanstack/react-router";
import { type MouseEvent, type Ref, useRef } from "react";
import { cn } from "@/lib/utils";
import { type PageNavItem, plainClick, useCurrentItem, useFocusPanelAfterNavigate } from "./PageNav";
import { segmentedChoice, segmentedChoiceSlot, segmentedCurrent, segmentedHit, segmentedThumb, segmentedTrack } from "./SegmentedControl";
import { SegmentedScroller, segmentedScrollChoice } from "./SegmentedScroller";
import { useSlidingThumb } from "./sliding-thumb";

interface SegmentedNavProps {
  label: string;
  items: readonly PageNavItem[];
  at?: number;
  pick?: (index: number) => void;
}

export function SegmentedNav({ label, items, at, pick }: SegmentedNavProps) {
  const current = useCurrentItem(items);
  const shown = at === undefined || at < 0 ? null : at;
  const nav = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const choices = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  const chosen = shown ?? current;
  useSlidingThumb(choices, thumb, chosen, segmentedChoiceSlot, label);
  return (
    <nav ref={nav} aria-label={label} data-slot="segmented-nav" className={cn(segmentedTrack, "flex w-full min-w-0 items-center *:grow")}>
      <SegmentedScroller ref={scroller} over={nav} current={String(shown ?? current)}>
        <div ref={choices} data-slot="segmented-nav-choices" className="isolate grid grow auto-cols-[minmax(max-content,1fr)] grid-flow-col items-center gap-segment">
          {items.map((item, index) => (
            <SegmentedNavLink
              key={item.label}
              item={item}
              current={index === current}
              shown={shown === null ? index === current : index === shown}
              pick={pick && (() => pick(index))}
              thumb={index === chosen ? thumb : undefined}
            />
          ))}
        </div>
      </SegmentedScroller>
    </nav>
  );
}

function SegmentedNavLink({ item, current, shown, pick, thumb }: { item: PageNavItem; current: boolean; shown: boolean; pick?: (() => void) | undefined; thumb: Ref<HTMLSpanElement> | undefined }) {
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
      search={item.search}
      activeOptions={{ exact: true }}
      replace
      onClick={onClick}
      aria-current={current ? "page" : undefined}
      data-current={shown ? "" : undefined}
      data-slot="segmented-choice"
      className={cn(segmentedChoice, segmentedHit, segmentedScrollChoice, "text-view-tab", shown && segmentedCurrent)}
    >
      {thumb && <span ref={thumb} aria-hidden data-slot="segmented-thumb" className={segmentedThumb} />}
      {item.label}
      {item.count !== undefined && <span className="ms-chips tabular-nums">{item.count}</span>}
    </Link>
  );
}
