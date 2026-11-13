import type { LucideIcon } from "lucide-react";
import { type ReactNode, useId } from "react";
import { cn } from "@/lib/utils";
import { type Action, Actions } from "./Actions";

interface RecordLayoutProps {
  // The record type's icon, in a tile beside the name.
  icon: LucideIcon;
  // The record's name, edited in place (a `RecordFact`).
  name: ReactNode;
  // The facts line under the name (`RecordFact`s).
  facts?: ReactNode;
  // The record's actions, at the header's top right: primary ones first, then the more menu in the corner.
  actions?: readonly Action[];
  // The notes box under the header.
  notes?: ReactNode;
  // Cards of the record's own values, under the notes: its fields card.
  children?: ReactNode;
  // Cards of the records related to this one, side by side as room allows.
  related?: ReactNode;
}

// Every record's page: a header (type icon, name, facts line, actions), the notes box, the fields card, then related
// cards.
export function RecordLayout({ icon: Icon, name, facts, actions = [], notes, children, related }: RecordLayoutProps) {
  return (
    <div className="flex min-w-0 flex-col gap-record-parts">
      <div className="flex min-w-0 items-start gap-cards">
        <span aria-hidden className="flex size-tile shrink-0 items-center self-center justify-center rounded-tile border bg-surface-2 text-muted-foreground">
          <Icon className="size-tile-icon" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-record-facts">
          <div data-slot="record-name">{name}</div>
          {facts && (
            <div data-slot="record-facts" className="flex flex-wrap items-start gap-x-fact-gap">
              {facts}
            </div>
          )}
        </div>
        {actions.length > 0 && <Actions actions={actions} />}
      </div>
      {notes && <div data-slot="record-notes">{notes}</div>}
      {children}
      {related && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,var(--spacing-related-card)),1fr))] items-start gap-cards">
          {related}
        </div>
      )}
    </div>
  );
}

interface RecordFactProps {
  label: string;
  htmlFor: string;
  // A typed value (text, a link) rather than a choice: it reads quieter, and a dot parts it from the typed fact before.
  typed?: boolean;
  children: ReactNode;
}

// A value in the header (the name, a fact): its label is for assistive tech only, as the value speaks for itself.
export function RecordFact({ label, htmlFor, typed = false, children }: RecordFactProps) {
  return (
    <div data-slot="record-fact" data-typed={typed || undefined} className="flex min-w-0 items-start *:last:min-w-0 *:last:flex-1">
      <label htmlFor={htmlFor} className="sr-only">
        {label}
      </label>
      {children}
    </div>
  );
}

// A card of properties under a small label: as many columns as fit, each property its label left and value right.
export function RecordProperties({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="min-w-0 rounded-card border bg-card px-properties-x py-properties-y">
      <div className="mb-label flex min-h-card-label items-center">
        <h2 id={titleId} className="text-field-label text-faint">
          {title}
        </h2>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,var(--spacing-property-min)),1fr))] gap-x-property-columns">
        {children}
      </div>
    </section>
  );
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
    <div
      className={cn(
        "grid min-w-0 grid-cols-[var(--spacing-property-label)_minmax(0,1fr)] items-start gap-property-gap",
        wide && "col-span-full",
      )}
    >
      <label htmlFor={htmlFor} className="flex min-h-property min-w-0 items-center text-field-label text-faint">
        <span className="min-w-0 truncate" title={label}>
          {label}
        </span>
      </label>
      <div className="flex min-h-property min-w-0 flex-col justify-center">{children}</div>
    </div>
  );
}
