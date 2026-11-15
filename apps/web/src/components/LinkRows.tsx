import { Link, type LinkProps } from "@tanstack/react-router";
import { ChevronRightIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { AddRow, RowsCard } from "./RowsCard";

export interface LinkRow {
  key: string;
  to?: string;
  label: string;
  note?: string;
  link?: Pick<LinkProps, "state" | "resetScroll" | "replace">;
}

interface LinkRowsProps {
  rows: readonly LinkRow[];
  add?: { label: string; onClick: () => void };
}

const rowClasses = "flex min-h-picker-item-phone items-center gap-nav-gap px-card text-body";

// One-line rows that each open something, the open one filled. For a card of them, `LinkRows`.
export function LinkRowList({ rows }: { rows: readonly LinkRow[] }) {
  return (
    <ul>
      {rows.map((row) => {
        const content = (
          <>
            <span className="min-w-0 flex-1 truncate">{row.label}</span>
            {row.note !== undefined && <span className="shrink-0 text-help text-muted-foreground">{row.note}</span>}
          </>
        );
        return (
          <li key={row.key} className="border-b last:border-b-0">
            {row.to === undefined ? (
              <div className={rowClasses}>{content}</div>
            ) : (
              <Link to={row.to} {...row.link} className={cn(rowClasses, "outline-none hover:bg-row-hover aria-[current=page]:bg-muted")}>
                {content}
                <ChevronRightIcon aria-hidden className="size-icon shrink-0 text-faint" />
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// A card of link rows, ending with the action that adds a row.
export function LinkRows({ rows, add }: LinkRowsProps) {
  return (
    <RowsCard>
      <LinkRowList rows={rows} />
      {add && <AddRow label={add.label} onClick={add.onClick} className="gap-nav-gap border-t px-card" />}
    </RowsCard>
  );
}
