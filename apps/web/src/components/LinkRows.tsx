import { Link, type LinkProps } from "@tanstack/react-router";
import { ChevronRightIcon, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { AddRow, CardRowLead, cardRow, cardRowLed, cardRowText } from "./CardRow";

export interface LinkRow {
  key: string;
  to?: string;
  label: string;
  note?: string;
  link?: Pick<LinkProps, "state" | "resetScroll" | "replace">;
}

interface LinkRowsProps {
  rows: readonly LinkRow[];
  // A lead icon for every row, so the names start where the add row's words do.
  icon?: LucideIcon;
  add?: { label: string; onClick: () => void };
  // The row whose item shows beside the rows, filled as the open one is, also while its panel closes.
  marked?: string;
}

// One-line rows that each open something, the open one filled, for a card of rows (`RowGroup`); `add` ends them with
// the row that adds one.
export function LinkRows({ rows, icon: Icon, add, marked }: LinkRowsProps) {
  const inner = cn("flex min-w-0 flex-1 items-center gap-option-columns self-stretch text-body", Icon ? cardRowLed : cardRowText);
  return (
    <>
      <ul>
        {rows.map((row) => {
          const content = (
            <>
              {Icon && (
                <CardRowLead>
                  <Icon className="text-faint" />
                </CardRowLead>
              )}
              <span className="min-w-0 flex-1 truncate">{row.label}</span>
              {row.note !== undefined && <span className="shrink-0 text-help text-muted-foreground tabular-nums">{row.note}</span>}
            </>
          );
          return (
            <li key={row.key} data-slot="card-row" className={cn(cardRow, "flex last:border-b-0")}>
              {row.to === undefined ? (
                <div className={inner}>{content}</div>
              ) : (
                <Link to={row.to} {...row.link} className={cn(inner, "outline-none hover:bg-row-hover aria-[current=page]:bg-muted", row.key === marked && "bg-muted")}>
                  {content}
                  <ChevronRightIcon aria-hidden className="size-icon shrink-0 text-faint" />
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      {add && <AddRow label={add.label} onClick={add.onClick} className="border-t" />}
    </>
  );
}
