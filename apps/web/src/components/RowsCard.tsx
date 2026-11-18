import { PlusIcon } from "lucide-react";
import { createContext, type ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

// True inside a `RowsCard`, so a row there sets itself in from the card's edge.
export const InRowsCard = createContext(false);

// A card whose rows run edge to edge, ruled apart: settings, fields, links.
export function RowsCard({ children }: { children: ReactNode }) {
  // `isolate`: rows raise their marks and a dragged row with z-index, which would otherwise draw over the page's sticky
  // bars as the page scrolls.
  return (
    <Card className="isolate gap-0 rounded-card py-0">
      <InRowsCard value={true}>{children}</InRowsCard>
    </Card>
  );
}

interface AddRowProps {
  label: string;
  onClick: () => void;
  // The row's padding and gap, and the plus's box, so they line up with the rows above.
  className: string;
  iconClassName?: string;
}

// The last row of a rows card: adds a row.
export function AddRow({ label, onClick, className, iconClassName }: AddRowProps) {
  return (
    <button
      type="button"
      data-slot="add-row"
      className={cn("flex min-h-option-row w-full items-center rounded-b-card text-body text-muted-foreground outline-none transition-colors hover:bg-row-hover hover:text-foreground", className)}
      onClick={onClick}
    >
      <span aria-hidden className={cn("grid shrink-0 place-items-center", iconClassName)}>
        <PlusIcon className="size-icon" />
      </span>
      {label}
    </button>
  );
}
