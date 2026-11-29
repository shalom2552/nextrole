import { copy } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { type LucideIcon, SlidersHorizontalIcon } from "lucide-react";
import { Children, type ReactNode, useEffect, useId, useRef } from "react";
import { cn } from "@/lib/utils";
import { ActionRow } from "./Actions";
import { Button } from "./ui/button";

interface RecordLayoutProps {
  icon: LucideIcon;
  initials?: string;
  name: ReactNode;
  facts?: ReactNode;
  action?: ReactNode;
  menu?: ReactNode;
  switches?: ReactNode;
  notes?: ReactNode;
  foot?: ReactNode;
  children?: ReactNode;
}

const clampedName = "[data-slot=line-input], [data-slot=record-name-text]";

function useNameCut() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const slot = ref.current;
    if (!slot) return;
    const check = () => {
      const box = slot.querySelector<HTMLElement>(clampedName);
      slot.toggleAttribute("data-cut", box !== null && box !== document.activeElement && box.scrollHeight > box.clientHeight + 1);
    };
    const later = () => requestAnimationFrame(check);
    const observer = new ResizeObserver(check);
    observer.observe(slot);
    slot.addEventListener("input", check);
    slot.addEventListener("focusin", check);
    slot.addEventListener("focusout", later);
    check();
    return () => {
      observer.disconnect();
      slot.removeEventListener("input", check);
      slot.removeEventListener("focusin", check);
      slot.removeEventListener("focusout", later);
    };
  }, []);
  return ref;
}

export function RecordLayout({ icon: Icon, initials, name, facts, action, menu, switches, notes, foot, children }: RecordLayoutProps) {
  const nameRef = useNameCut();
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
        <div ref={nameRef} data-slot="record-name" className="col-start-2 row-start-1 min-w-0 pt-(--record-name-top)">
          {name}
        </div>
        {!switches && actions}
        {facts && (
          <div data-slot="record-facts" className="col-start-2 col-end-4 row-start-2 flex flex-wrap items-start gap-x-fact-gap gap-y-fact-row-gap max-md:items-center">
            {facts}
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
      {foot ? (
        <div data-slot="record-notes" className="flex min-w-0 flex-col gap-label">
          {notes}
          {foot}
        </div>
      ) : (
        notes
      )}
      {children}
    </div>
  );
}

interface RecordFactProps {
  label: string;
  htmlFor?: string;
  typed?: boolean;
  wide?: boolean;
  children: ReactNode;
}

export function RecordFact({ label, htmlFor, typed = false, wide = false, children }: RecordFactProps) {
  return (
    <div data-slot="record-fact" data-typed={typed || undefined} data-wide={wide || undefined} className="flex min-w-0 max-w-full items-start *:last:min-w-0 *:last:flex-1">
      <label htmlFor={htmlFor} className="sr-only">
        {label}
      </label>
      {children}
    </div>
  );
}

interface RecordFootProps {
  label: string;
  htmlFor?: string;
  end?: ReactNode;
  children: ReactNode;
}

export function RecordFoot({ label, htmlFor, end, children }: RecordFootProps) {
  return (
    <div data-slot="record-foot" className="flex h-record-foot min-w-0 items-center justify-between gap-buttons">
      <div data-slot="record-foot-start" className="flex min-w-0 shrink-0 items-center">
        <label htmlFor={htmlFor} className="sr-only">
          {label}
        </label>
        {children}
      </div>
      {end && <div data-slot="record-foot-end" className="flex min-w-0 items-center">{end}</div>}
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
  children: ReactNode;
}

export function RecordProperty({ label, htmlFor, wide = false, children }: RecordPropertyProps) {
  return (
    <div
      data-slot="record-property"
      data-fill-row=""
      className={cn("grid min-w-0 break-inside-avoid grid-cols-[var(--spacing-property-label)_minmax(0,1fr)] items-baseline gap-property-gap", wide && "[column-span:all]")}
    >
      <label htmlFor={htmlFor} className="flex min-w-0 py-property-label-y text-field-label text-faint">
        <span className="min-w-0 wrap-break-word">{label}</span>
      </label>
      <div className="flex min-h-property min-w-0 flex-col justify-center">{children}</div>
    </div>
  );
}
