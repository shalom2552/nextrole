import { Link, type LinkProps } from "@tanstack/react-router";
import { ChevronRightIcon } from "lucide-react";
import { RowsCard } from "./RowsCard";

export interface LinkRow {
  to: string;
  label: string;
  note?: string;
  link?: Pick<LinkProps, "state" | "resetScroll">;
}

// A card of one-line rows that each open something.
export function LinkRows({ rows }: { rows: readonly LinkRow[] }) {
  return (
    <RowsCard>
      <ul>
        {rows.map((row) => (
          <li key={row.to} className="border-b last:border-b-0">
            <Link to={row.to} {...row.link} className="flex min-h-picker-item-phone items-center gap-nav-gap px-nav-item-x text-nav outline-none hover:bg-row-hover">
              <span className="min-w-0 flex-1 truncate">{row.label}</span>
              {row.note !== undefined && <span className="shrink-0 text-help text-muted-foreground">{row.note}</span>}
              <ChevronRightIcon aria-hidden className="size-icon shrink-0 text-faint" />
            </Link>
          </li>
        ))}
      </ul>
    </RowsCard>
  );
}
