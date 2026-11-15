import { Link, type LinkProps } from "@tanstack/react-router";
import { ChevronRightIcon } from "lucide-react";
import { AddRow, RowsCard } from "./RowsCard";

export interface LinkRow {
  to: string;
  label: string;
  note?: string;
  link?: Pick<LinkProps, "state" | "resetScroll">;
}

interface LinkRowsProps {
  rows: readonly LinkRow[];
  add?: { label: string; onClick: () => void };
}

// A card of one-line rows that each open something, ending with the action that adds a row.
export function LinkRows({ rows, add }: LinkRowsProps) {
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
      {add && <AddRow label={add.label} onClick={add.onClick} className="gap-nav-gap border-t px-nav-item-x" />}
    </RowsCard>
  );
}
