import { PlusIcon } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export const cardRow = "min-h-option-row row-rule";
export const cardRowText = "px-card";
export const cardRowLed = "ps-option-row-x pe-card";

export function CardRowLead({ children }: { children: ReactNode }) {
  return (
    <span aria-hidden className="grid size-option-handle shrink-0 place-items-center [&_svg]:size-icon">
      {children}
    </span>
  );
}

type CardRowProps = HTMLAttributes<HTMLElement> & { lead?: ReactNode; as?: "div" | "li" };

export function CardRow({ lead, as: Row = "div", className, children, ...props }: CardRowProps) {
  return (
    <Row className={cn(cardRow, "flex items-center gap-option-columns", lead ? cn(cardRowLed, "rule-start-led") : cn(cardRowText, "rule-start-card"), className)} {...props}>
      {lead && <CardRowLead>{lead}</CardRowLead>}
      {children}
    </Row>
  );
}

export function CardFootRow({ label, icon = <PlusIcon />, onClick, className }: { label: string; icon?: ReactNode; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      data-slot="card-foot-row"
      className={cn(
        "flex min-h-option-row w-full items-center gap-option-columns rounded-b-card text-body text-muted-foreground outline-none transition-colors hover:bg-row-hover hover:text-foreground",
        cardRowLed,
        className,
      )}
      onClick={onClick}
    >
      <CardRowLead>{icon}</CardRowLead>
      {label}
    </button>
  );
}
