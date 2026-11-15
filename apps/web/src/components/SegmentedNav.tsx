import { Link, useLocation } from "@tanstack/react-router";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SegmentedNavProps {
  label: string;
  items: readonly { label: string; to: string }[];
}

// A choice between sibling views of one section, each its own route: one bordered row, the current one filled.
export function SegmentedNav({ label, items }: SegmentedNavProps) {
  const { pathname } = useLocation();
  return (
    <nav aria-label={label} className="flex w-fit max-w-full gap-segment overflow-x-auto rounded-control border p-segment [scrollbar-width:none]">
      {items.map((item) => {
        const current = pathname === item.to || pathname.startsWith(`${item.to}/`);
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-current={current ? "page" : undefined}
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "shrink-0", current ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-row-hover")}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
