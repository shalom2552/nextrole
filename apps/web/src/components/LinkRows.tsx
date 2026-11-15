import { Link, type LinkProps } from "@tanstack/react-router";
import { ChevronRightIcon, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";

export interface LinkRow {
  to: string;
  label: string;
  icon?: LucideIcon;
  note?: string;
  link?: Pick<LinkProps, "state" | "resetScroll">;
}

// A card of one-line rows that each open something: a section, a list.
export function LinkRows({ rows }: { rows: readonly LinkRow[] }) {
  return (
    <Card className="gap-0 rounded-card py-0">
      <ul>
        {rows.map((row) => (
          <li key={row.to} className="border-b last:border-b-0">
            <Link to={row.to} {...row.link} className="flex min-h-picker-item-phone items-center gap-nav-gap px-nav-item-x text-nav outline-none hover:bg-row-hover">
              {row.icon && <row.icon className="size-icon shrink-0 text-muted-foreground" />}
              <span className="min-w-0 flex-1 truncate">{row.label}</span>
              {row.note !== undefined && <span className="shrink-0 text-help text-muted-foreground">{row.note}</span>}
              <ChevronRightIcon aria-hidden className="size-icon shrink-0 text-faint" />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
