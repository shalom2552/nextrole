import { copy } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { type LucideIcon, SlidersHorizontalIcon } from "lucide-react";
import { Children, type ReactNode, useId } from "react";
import { cn } from "@/lib/utils";
import { ActionRow } from "./Actions";
import { Button } from "./ui/button";

interface RecordLayoutProps {
  icon: LucideIcon;
  initials?: string;
  name: ReactNode;
  facts?: ReactNode;
  factsAfter?: ReactNode;
  action?: ReactNode;
  menu?: ReactNode;
  switches?: ReactNode;
  notes?: ReactNode;
  children?: ReactNode;
}

export function RecordLayout({ icon: Icon, initials, name, facts, factsAfter, action, menu, switches, notes, children }: RecordLayoutProps) {
  const actions = (action || menu) && (
    <ActionRow className="col-start-3 row-start-1 h-(--record-cell) min-h-0 items-start @max-xl/record-main:contents">
      {action && (
        <div
          data-fill-row=""
          className={cn(
            "flex gap-buttons pt-(--record-control-top) @max-xl/record-main:col-span-full @max-xl/record-main:mt-header-action @max-xl/record-main:pt-0",
            switches ? "@max-xl/record-main:row-start-4" : "@max-xl/record-main:row-start-3",
          )}
        >
          {action}
        </div>
      )}
      {menu && <div className="col-start-3 row-start-1 flex h-(--record-cell) pt-(--record-control-top)">{menu}</div>}
    </ActionRow>
  );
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
        {!switches && actions}
        {facts && (
          <div data-slot="record-facts" className="col-start-2 col-end-4 row-start-2 flex flex-wrap items-start gap-x-fact-gap gap-y-fact-row-gap max-md:items-center">
            {facts}
            {factsAfter && (
              <div data-slot="facts-after" className="flex h-choice min-w-0 items-center">
                {factsAfter}
              </div>
            )}
          </div>
        )}
        {switches && (
          <div
            data-slot="record-switches"
            data-fill-row=""
            className="col-span-full row-start-3 mt-(--record-switches-top) flex min-w-0 flex-col gap-buttons md:flex-row md:flex-wrap md:gap-x-fact-gap"
          >
            {switches}
          </div>
        )}
        {switches && actions}
      </div>
      {notes}
      {children}
    </div>
  );
}

interface RecordFactProps {
  label: string;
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

export function RecordSwitch({ children }: { children: ReactNode }) {
  return (
    <div data-slot="record-switch" className="min-w-0">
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
      <div className="flex min-h-control items-center justify-between gap-buttons">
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
  switches?: ReactNode;
  children: ReactNode;
}

export function RecordProperties({ title, fieldsPath, switches, children }: RecordPropertiesProps) {
  return (
    <RecordSection
      title={title}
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
      {switches && (
        <div data-slot="record-switches" className="flex min-w-0 flex-wrap gap-x-fact-gap gap-y-buttons">
          {switches}
        </div>
      )}
      {Children.count(children) > 0 ? (
        <div data-slot="record-properties" className="columns-(--spacing-property-min) gap-x-property-columns">
          {children}
        </div>
      ) : (
        !switches && <RecordSectionEmpty>{copy.common.components.record.noFields}</RecordSectionEmpty>
      )}
    </RecordSection>
  );
}

interface RecordPropertyProps {
  label: ReactNode;
  htmlFor?: string;
  wide?: boolean;
  stacked?: boolean;
  children: ReactNode;
}

export function RecordProperty({ label, htmlFor, wide = false, stacked = false, children }: RecordPropertyProps) {
  return (
    <div
      data-slot="record-property"
      data-fill-row=""
      className={cn(
        "grid min-w-0 break-inside-avoid items-baseline",
        stacked ? "grid-cols-1 pb-property-label-y [column-span:all]" : "grid-cols-[var(--spacing-property-label)_minmax(0,1fr)] gap-property-gap",
        wide && "[column-span:all]",
      )}
    >
      <label htmlFor={htmlFor} className="flex min-w-0 py-property-label-y text-field-label text-faint">
        <span className="min-w-0 wrap-break-word">{label}</span>
      </label>
      <div className="flex min-h-property min-w-0 flex-col justify-center">{children}</div>
    </div>
  );
}
