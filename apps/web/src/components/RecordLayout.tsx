import { Link } from "@tanstack/react-router";
import { type LucideIcon, SlidersHorizontalIcon } from "lucide-react";
import { Children, type ReactNode, useId } from "react";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";

interface RecordLayoutProps {
  icon: LucideIcon;
  // A person's record shows their initials in a disc in place of the icon, as the design's Contact page does.
  initials?: string;
  name: ReactNode;
  facts?: ReactNode;
  action?: ReactNode;
  notes?: ReactNode;
  children?: ReactNode;
}

// The record's actions go in the page bar (`Page` `actions`), as the design shows, so the name keeps the header's width.
export function RecordLayout({ icon: Icon, initials, name, facts, action, notes, children }: RecordLayoutProps) {
  return (
    <div className="flex min-w-0 flex-col gap-cards">
      <div className="flex min-w-0 flex-wrap items-start gap-x-tile-gap gap-y-header-action">
        {initials ? (
          <span aria-hidden className="flex size-tile shrink-0 items-center justify-center rounded-full bg-primary-tint text-page-title text-primary-ink">
            {initials}
          </span>
        ) : (
          <span aria-hidden className="flex size-tile shrink-0 items-center justify-center rounded-tile border bg-surface-2 text-muted-foreground">
            <Icon className="size-tile-icon" />
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-record-facts">
          <div data-slot="record-name">{name}</div>
          {facts && (
            <div data-slot="record-facts" className="flex flex-wrap items-start gap-x-fact-gap max-md:items-center">
              {facts}
            </div>
          )}
        </div>
        {action && <div className="flex shrink-0 max-md:basis-full">{action}</div>}
      </div>
      {notes}
      {children}
    </div>
  );
}

interface RecordFactProps {
  label: string;
  // None while the value is still loading.
  htmlFor?: string;
  typed?: boolean;
  children: ReactNode;
}

export function RecordFact({ label, htmlFor, typed = false, children }: RecordFactProps) {
  return (
    <div data-slot="record-fact" data-typed={typed || undefined} className="flex min-w-0 max-w-full items-start *:last:min-w-0 *:last:flex-1 max-md:min-h-button-hit max-md:items-center">
      <label htmlFor={htmlFor} className="sr-only">
        {label}
      </label>
      {children}
    </div>
  );
}

interface RecordSectionProps {
  title: string;
  control?: ReactNode;
  children: ReactNode;
}

export function RecordSection({ title, control, children }: RecordSectionProps) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="flex min-w-0 flex-col gap-label">
      <div className="flex min-h-button items-center justify-between gap-buttons">
        <h2 id={titleId} className="text-field-label text-faint">
          {title}
        </h2>
        {control}
      </div>
      {children}
    </section>
  );
}

export function RecordSectionEmpty({ children }: { children: ReactNode }) {
  return <p className="text-body text-muted-foreground">{children}</p>;
}

interface RecordPropertiesProps {
  title: string;
  fieldsPath?: string;
  children: ReactNode;
}

export function RecordProperties({ title, fieldsPath, children }: RecordPropertiesProps) {
  return (
    <RecordSection
      title={title}
      control={
        fieldsPath && (
          <Button asChild variant="ghost" size="xs" className="text-muted-foreground max-md:text-field-label">
            <Link to={fieldsPath}>
              <SlidersHorizontalIcon data-icon="inline-start" />
              Fields
            </Link>
          </Button>
        )
      }
    >
      {Children.count(children) > 0 ? (
        // Columns, not a grid: where the panel sits below the main column and holds two, fields read down each column in
        // the panel's order, as they do in one column beside it and as Tab goes, not across in pairs.
        <div data-slot="record-properties" className="columns-(--spacing-property-min) gap-x-property-columns">
          {children}
        </div>
      ) : (
        <RecordSectionEmpty>No fields yet.</RecordSectionEmpty>
      )}
    </RecordSection>
  );
}

interface RecordPropertyProps {
  label: string;
  // None while the value is still loading.
  htmlFor?: string;
  wide?: boolean;
  children: ReactNode;
}

export function RecordProperty({ label, htmlFor, wide = false, children }: RecordPropertyProps) {
  return (
    <div className={cn("grid min-w-0 break-inside-avoid grid-cols-[var(--spacing-property-label)_minmax(0,1fr)] items-start gap-property-gap", wide && "[column-span:all]")}>
      <label htmlFor={htmlFor} className="flex min-h-property min-w-0 items-center py-property-label-y text-field-label text-faint">
        <span className="min-w-0 wrap-break-word">{label}</span>
      </label>
      <div className="flex min-h-property min-w-0 flex-col justify-center">{children}</div>
    </div>
  );
}
