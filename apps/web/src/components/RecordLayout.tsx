import { Link } from "@tanstack/react-router";
import { type LucideIcon, SlidersHorizontalIcon } from "lucide-react";
import { type ReactNode, useId } from "react";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { type Action, Actions } from "./Actions";

interface RecordLayoutProps {
  icon: LucideIcon;
  name: ReactNode;
  facts?: ReactNode;
  actions?: readonly Action[];
  notes?: ReactNode;
  children?: ReactNode;
  related?: ReactNode;
}

export function RecordLayout({ icon: Icon, name, facts, actions = [], notes, children, related }: RecordLayoutProps) {
  return (
    <div className="flex min-w-0 flex-col gap-cards">
      <div className="flex min-w-0 items-start gap-cards">
        <span aria-hidden className="flex size-tile shrink-0 items-center self-center justify-center rounded-tile border bg-surface-2 text-muted-foreground">
          <Icon className="size-tile-icon" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-record-facts self-stretch">
          <div data-slot="record-name">{name}</div>
          {facts && (
            <div data-slot="record-facts" className="flex flex-wrap items-start gap-x-fact-gap">
              {facts}
            </div>
          )}
        </div>
        {actions.length > 0 && <Actions actions={actions} />}
      </div>
      {notes}
      {children}
      {related && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,var(--spacing-related-card)),1fr))] items-start gap-cards empty:hidden">
          {related}
        </div>
      )}
    </div>
  );
}

interface RecordFactProps {
  label: string;
  htmlFor: string;
  typed?: boolean;
  children: ReactNode;
}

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

interface RecordPropertiesProps {
  title: string;
  // Where the record type's fields are edited.
  fieldsPath?: string;
  children: ReactNode;
}

export function RecordProperties({ title, fieldsPath, children }: RecordPropertiesProps) {
  const titleId = useId();
  return (
    <Card data-slot="record-properties" role="region" aria-labelledby={titleId} className="min-w-0 gap-0 overflow-visible rounded-card px-properties-x py-properties-y">
      <div className="mb-label flex min-h-card-label items-center justify-between gap-buttons">
        <h2 id={titleId} className="text-field-label text-faint">
          {title}
        </h2>
        {fieldsPath && (
          <Button asChild variant="ghost" size="xs" className="text-muted-foreground">
            <Link to={fieldsPath}>
              <SlidersHorizontalIcon data-icon="inline-start" />
              Edit fields
            </Link>
          </Button>
        )}
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,var(--spacing-property-min)),1fr))] gap-x-property-columns">
        {children}
      </div>
    </Card>
  );
}

interface RecordPropertyProps {
  label: string;
  htmlFor: string;
  wide?: boolean;
  children: ReactNode;
}

export function RecordProperty({ label, htmlFor, wide = false, children }: RecordPropertyProps) {
  return (
    <div
      className={cn(
        "grid min-w-0 grid-cols-[var(--spacing-property-label)_minmax(0,1fr)] items-start gap-property-gap",
        wide && "col-span-full @max-rail-beside/main:grid-cols-1",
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
