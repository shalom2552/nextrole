import { PlusIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

// A card whose rows run edge to edge, ruled apart: settings, fields, links.
export function RowsCard({ children }: { children: ReactNode }) {
  return <Card className="gap-0 rounded-card py-0">{children}</Card>;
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
      className={cn("flex min-h-picker-item-phone w-full items-center rounded-b-card text-nav text-muted-foreground outline-none transition-colors hover:bg-row-hover hover:text-foreground", className)}
      onClick={onClick}
    >
      <span aria-hidden className={cn("grid shrink-0 place-items-center", iconClassName)}>
        <PlusIcon className="size-icon" />
      </span>
      {label}
    </button>
  );
}
