import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface SegmentedTab {
  id: string;
  label: string;
  count?: number;
}

interface SegmentedTabsProps {
  label: string;
  tabs: readonly SegmentedTab[];
  value: string;
  onChange: (id: string) => void;
}

export function SegmentedTabs({ label, tabs, value, onChange }: SegmentedTabsProps) {
  return (
    <div role="tablist" aria-label={label} className="flex w-fit max-w-full gap-rail-gap overflow-x-auto rounded-control border p-rail-gap [scrollbar-width:none]">
      {tabs.map((tab) => {
        const selected = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={cn(
              buttonVariants({ variant: "ghost" }),
              "h-rail-item shrink-0 gap-rail-icon-gap px-rail-x text-nav",
              selected ? "bg-muted text-foreground" : "text-muted-foreground",
            )}
          >
            {tab.label}
            {tab.count !== undefined && <span className="text-caption text-faint">{tab.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
