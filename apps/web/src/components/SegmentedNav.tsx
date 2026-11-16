import { Link, useLocation } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { segmentedChoice, segmentedTrack } from "./SegmentedControl";

interface SegmentedNavProps {
  label: string;
  items: readonly { label: string; to: string }[];
}

// A choice between sibling views of one section, each its own route, in the segmented control's look.
export function SegmentedNav({ label, items }: SegmentedNavProps) {
  const { pathname } = useLocation();
  return (
    <nav aria-label={label} className={cn(segmentedTrack, "flex w-fit overflow-x-auto [scrollbar-width:none]")}>
      {items.map((item) => {
        const current = pathname === item.to || pathname.startsWith(`${item.to}/`);
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-current={current ? "page" : undefined}
            data-slot="segmented-choice"
            className={cn(segmentedChoice, "shrink-0", current && "bg-segment-thumb text-foreground")}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
