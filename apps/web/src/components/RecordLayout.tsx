import { copy } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { type LucideIcon, SlidersHorizontalIcon } from "lucide-react";
import { Children, type ReactNode, useId } from "react";
import { cn } from "@/lib/utils";
import { ActionRow } from "./Actions";
import { SectionDescription } from "./Page";
import { Button } from "./ui/button";

interface RecordLayoutProps {
  icon: LucideIcon;
  // A person's record shows their initials in a disc in place of the icon, as the design's Contact page does.
  initials?: string;
  name: ReactNode;
  facts?: ReactNode;
  action?: ReactNode;
  // The record's more menu, at the right end of the name's line.
  menu?: ReactNode;
  notes?: ReactNode;
  children?: ReactNode;
}

// One grid: the tile, the name, and on the name's first line the type's action and the menu, as one row of controls, so
// the facts keep the full width under both. The header reads its column, not the window: in a narrow column (a phone,
// or beside the panel) the action takes its own line under the facts and the menu stays on the name's line. The tokens
// in `index.css` (`record-header`) center all three on the name's first line.
export function RecordLayout({ icon: Icon, initials, name, facts, action, menu, notes, children }: RecordLayoutProps) {
  return (
    <div className="flex min-w-0 flex-col gap-cards">
      <div data-slot="record-header" className="grid min-w-0 grid-cols-[var(--spacing-tile)_minmax(0,1fr)_auto] items-start gap-x-tile-gap gap-y-label">
        {initials ? (
          <span aria-hidden className="row-span-2 flex size-tile items-center justify-center rounded-full bg-primary-tint text-page-title text-primary-ink">
            {initials}
          </span>
        ) : (
          <span aria-hidden className="row-span-2 flex size-tile items-center justify-center rounded-tile border bg-surface-2 text-muted-foreground">
            <Icon className="size-tile-icon" />
          </span>
        )}
        <div data-slot="record-name" className="col-start-2 row-start-1 min-w-0 pt-(--record-name-top)">
          {name}
        </div>
        {(action || menu) && (
          <ActionRow className="col-start-3 row-start-1 h-(--record-cell) min-h-0 items-start @max-xl/record-main:contents">
            {action && (
              <div className="flex gap-buttons pt-(--record-control-top) @max-xl/record-main:col-span-full @max-xl/record-main:row-start-3 @max-xl/record-main:mt-header-action @max-xl/record-main:pt-0">
                {action}
              </div>
            )}
            {menu && <div className="col-start-3 row-start-1 flex h-(--record-cell) pt-(--record-control-top)">{menu}</div>}
          </ActionRow>
        )}
        {facts && (
          <div data-slot="record-facts" className="col-start-2 col-end-4 row-start-2 flex flex-wrap items-start gap-x-fact-gap gap-y-fact-row-gap max-md:items-center">
            {facts}
          </div>
        )}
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
    <div data-slot="record-fact" data-typed={typed || undefined} className="flex min-w-0 max-w-full items-start *:last:min-w-0 *:last:flex-1">
      <label htmlFor={htmlFor} className="sr-only">
        {label}
      </label>
      {children}
    </div>
  );
}

interface RecordSectionProps {
  title: string;
  description?: string;
  control?: ReactNode;
  children: ReactNode;
}

export function RecordSection({ title, description, control, children }: RecordSectionProps) {
  const titleId = useId();
  const descriptionId = useId();
  return (
    <section aria-labelledby={titleId} aria-describedby={description ? descriptionId : undefined} className="flex min-w-0 flex-col gap-label">
      <div className="flex min-h-control items-center justify-between gap-buttons">
        <h2 id={titleId} className="text-field-label text-faint">
          {title}
        </h2>
        {control}
      </div>
      {description && <SectionDescription id={descriptionId}>{description}</SectionDescription>}
      {children}
    </section>
  );
}

export function RecordSectionEmpty({ children }: { children: ReactNode }) {
  return <p className="text-body text-muted-foreground">{children}</p>;
}

interface RecordPropertiesProps {
  title: string;
  description?: string;
  fieldsPath?: string;
  children: ReactNode;
}

export function RecordProperties({ title, description, fieldsPath, children }: RecordPropertiesProps) {
  return (
    <RecordSection
      title={title}
      description={description}
      control={
        fieldsPath && (
          <Button asChild variant="ghost" size="sm" data-edge="end" className="text-muted-foreground max-md:text-field-label">
            <Link to={fieldsPath}>
              <SlidersHorizontalIcon data-icon="inline-start" />
              {copy.terms.field.title.many}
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
        <RecordSectionEmpty>{copy.common.components.record.noFields}</RecordSectionEmpty>
      )}
    </RecordSection>
  );
}

interface RecordPropertyProps {
  // A loading bar while the field is not known yet.
  label: ReactNode;
  // None while the value is still loading.
  htmlFor?: string;
  wide?: boolean;
  children: ReactNode;
}

export function RecordProperty({ label, htmlFor, wide = false, children }: RecordPropertyProps) {
  return (
    // Label and value share their first line's baseline, whichever of them wraps.
    <div data-slot="record-property" className={cn("grid min-w-0 break-inside-avoid grid-cols-[var(--spacing-property-label)_minmax(0,1fr)] items-baseline gap-property-gap", wide && "[column-span:all]")}>
      <label htmlFor={htmlFor} className="flex min-w-0 py-property-label-y text-field-label text-faint">
        <span className="min-w-0 wrap-break-word">{label}</span>
      </label>
      <div className="flex min-h-property min-w-0 flex-col justify-center">{children}</div>
    </div>
  );
}
