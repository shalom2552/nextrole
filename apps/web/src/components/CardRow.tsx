import { PlusIcon } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

// An item row in a card of rows (a field, a list, an option, a Stage, a linked record, the row that adds one): one
// height with its rule inside it. Text-led rows set their text on the card's text edge; a row with a lead column sets
// it in so the lead's 14px glyph sits on that edge, and its text after the lead, where every such row's text starts.
export const cardRow = "min-h-option-row border-b";
export const cardRowText = "px-card";
export const cardRowLed = "ps-option-row-x pe-card";

// The lead column's box: an icon in it, or a small icon button the same size (a move handle).
export function CardRowLead({ children }: { children: ReactNode }) {
  return (
    <span aria-hidden className="grid size-option-handle shrink-0 place-items-center [&_svg]:size-icon">
      {children}
    </span>
  );
}

// `li` for a row of a list.
type CardRowProps = HTMLAttributes<HTMLElement> & { lead?: ReactNode; as?: "div" | "li" };

// A row that only shows something (an empty card's line, a value a change clears); rows that open or edit their item
// use the classes above.
export function CardRow({ lead, as: Row = "div", className, children, ...props }: CardRowProps) {
  return (
    <Row className={cn(cardRow, "flex items-center gap-option-columns last:border-b-0", lead ? cardRowLed : cardRowText, className)} {...props}>
      {lead && <CardRowLead>{lead}</CardRowLead>}
      {children}
    </Row>
  );
}

// The last row of a card of rows: adds one, its plus in the lead column and its words where the names start.
export function AddRow({ label, onClick, className }: { label: string; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      data-slot="add-row"
      className={cn(
        "flex min-h-option-row w-full items-center gap-option-columns rounded-b-card text-body text-muted-foreground outline-none transition-colors hover:bg-row-hover hover:text-foreground",
        cardRowLed,
        className,
      )}
      onClick={onClick}
    >
      <CardRowLead>
        <PlusIcon />
      </CardRowLead>
      {label}
    </button>
  );
}
