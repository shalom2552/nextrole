import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface RecordLayoutProps {
  // The record type's icon, in a tile beside the name.
  icon: LucideIcon;
  // The record's name, edited in place (a `RecordFact`).
  name: ReactNode;
  // The facts line under the name (`RecordFact`s).
  facts?: ReactNode;
  // The notes box under the header.
  notes?: ReactNode;
  // Cards of the record's own values, under the notes: its fields card.
  children?: ReactNode;
  // Cards of the records related to this one, side by side as room allows.
  related?: ReactNode;
}

// Every record's page: a header (type icon, name, facts line), the notes box, the fields card, then related cards.
export function RecordLayout({ icon: Icon, name, facts, notes, children, related }: RecordLayoutProps) {
  return (
    <div className="flex min-w-0 flex-col gap-record-parts">
      <div className="flex min-w-0 items-start gap-cards">
        <span aria-hidden className="flex size-tile shrink-0 items-center justify-center rounded-tile border bg-card text-muted-foreground">
          <Icon className="size-tile-icon" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-record-facts">
          <div data-slot="record-name">{name}</div>
          {facts && (
            <div data-slot="record-facts" className="flex flex-wrap items-start gap-fact-gap">
              {facts}
            </div>
          )}
        </div>
      </div>
      {notes}
      {children}
      {related && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,var(--spacing-related-card)),1fr))] items-start gap-cards">
          {related}
        </div>
      )}
    </div>
  );
}

// A value in the header (the name, a fact): its label is for assistive tech only, as the value speaks for itself.
export function RecordFact({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={htmlFor} className="sr-only">
        {label}
      </label>
      {children}
    </div>
  );
}

// The properties in a fields card: two to a row from `lg`, one below.
export function RecordProperties({ children }: { children: ReactNode }) {
  return <div className="grid gap-y-rows lg:grid-cols-2 lg:gap-x-field-columns">{children}</div>;
}

interface RecordPropertyProps {
  label: string;
  htmlFor: string;
  // Long values (long and rich text) take the card's whole width.
  wide?: boolean;
  children: ReactNode;
}

// One property: its label on the left, its value on the right.
export function RecordProperty({ label, htmlFor, wide = false, children }: RecordPropertyProps) {
  return (
    <div className={cn("grid min-w-0 grid-cols-[var(--spacing-property-label)_minmax(0,1fr)] items-start gap-property-gap", wide && "lg:col-span-2")}>
      <label htmlFor={htmlFor} className="flex min-h-property items-center text-field-label text-muted-foreground">
        <span className="min-w-0 truncate" title={label}>
          {label}
        </span>
      </label>
      <div className="flex min-h-property min-w-0 flex-col justify-center">{children}</div>
    </div>
  );
}
