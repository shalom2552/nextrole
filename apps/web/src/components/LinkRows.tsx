import { Link, type LinkProps } from "@tanstack/react-router";
import { ChevronRightIcon, type LucideIcon } from "lucide-react";
import { type ReactNode, useId } from "react";
import { cn } from "@/lib/utils";
import { CardFootRow, CardRowLead, cardRow, cardRowLed, cardRowText } from "./CardRow";

interface LinkRow {
  key: string;
  to?: string;
  label: string;
  details?: ReactNode;
  note?: string;
  link?: Pick<LinkProps, "state" | "resetScroll" | "replace">;
}

interface LinkRowsProps {
  rows: readonly LinkRow[];
  icon?: LucideIcon;
  add?: { label: string; onClick: () => void };
  marked?: string;
}

const columns = {
  plain: "grid-cols-[minmax(0,1fr)_auto_auto]",
  led: "grid-cols-[auto_minmax(0,1fr)_auto_auto]",
  detailed: "grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1fr)_auto_auto_auto]",
  ledDetailed: "grid-cols-[auto_minmax(0,1fr)_auto] md:grid-cols-[auto_minmax(0,1fr)_auto_auto_auto]",
};

export function LinkRows({ rows, icon, add, marked }: LinkRowsProps) {
  const detailed = rows.some((row) => row.details !== undefined);
  return (
    <>
      <ul className={cn("grid gap-x-option-columns", columns[detailed ? (icon ? "ledDetailed" : "detailed") : icon ? "led" : "plain"])}>
        {rows.map((row) => (
          <LinkRowItem key={row.key} row={row} icon={icon} detailed={detailed} marked={row.key === marked} />
        ))}
      </ul>
      {add && <CardFootRow label={add.label} onClick={add.onClick} className="border-t" />}
    </>
  );
}

function LinkRowItem({ row, icon: Icon, detailed, marked }: { row: LinkRow; icon: LucideIcon | undefined; detailed: boolean; marked: boolean }) {
  const id = useId();
  const ids = { label: `${id}-label`, note: `${id}-note`, details: `${id}-details` };
  const inner = cn("col-span-full grid grid-cols-subgrid items-center self-stretch text-body", Icon ? cardRowLed : cardRowText);
  const label = (
    <span id={ids.label} className="min-w-0 truncate">
      {row.label}
    </span>
  );
  const note = (
    <span id={ids.note} className="justify-self-end text-help text-muted-foreground tabular-nums">
      {row.note}
    </span>
  );
  const content = (
    <>
      {Icon && (
        <CardRowLead>
          <Icon className="text-faint" />
        </CardRowLead>
      )}
      {!detailed ? (
        <>
          {label}
          {note}
        </>
      ) : row.details === undefined ? (
        <span className="flex min-w-0 items-center justify-between gap-option-columns md:contents">
          {label}
          <span aria-hidden className="max-md:hidden" />
          {note}
        </span>
      ) : (
        <span className="flex min-w-0 flex-col md:contents">
          {label}
          <span className="flex items-center gap-option-columns md:contents">
            <span id={ids.details} className="contents">
              {row.details}
            </span>
            {note}
          </span>
        </span>
      )}
    </>
  );
  const described = [row.note !== undefined && ids.note, row.details !== undefined && ids.details].filter(Boolean).join(" ") || undefined;
  return (
    <li data-slot="card-row" className={cn(cardRow, Icon ? "rule-start-led" : "rule-start-card", "col-span-full grid grid-cols-subgrid")}>
      {row.to === undefined ? (
        <div className={inner}>
          {content}
          <span aria-hidden className="size-icon" />
        </div>
      ) : (
        <Link
          to={row.to}
          {...row.link}
          aria-labelledby={ids.label}
          aria-describedby={described}
          className={cn(inner, row.details !== undefined && "max-md:min-h-linked-row-min", "outline-none transition-colors hover:bg-row-hover aria-[current=page]:bg-muted", marked && "bg-muted")}
        >
          {content}
          <ChevronRightIcon aria-hidden className="size-icon text-faint" />
        </Link>
      )}
    </li>
  );
}
