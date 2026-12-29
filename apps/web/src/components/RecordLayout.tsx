import { copy } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { type LucideIcon, SlidersHorizontalIcon } from "lucide-react";
import { Children, createContext, type ReactNode, useContext, useEffect, useId, useRef } from "react";
import { cn } from "@/lib/utils";
import { useReaches } from "../hooks/use-main-reaches";
import { canMove } from "../settings/motion";
import { Fold, FoldTrigger } from "./Fold";
import { Button } from "./ui/button";
import { slideHeightFrom } from "./height-motion";
import { colorStyle } from "../option-lists/OptionBadge";

interface RecordLayoutProps {
  icon: LucideIcon;
  initials?: string;
  document?: boolean;
  tint?: string;
  name: ReactNode;
  facts?: ReactNode;
  action?: ReactNode;
  menu?: ReactNode;
  switches?: ReactNode;
  notes?: ReactNode;
  caption?: ReactNode;
  children?: ReactNode;
}

const ActionRoom = createContext(true);

export const useRecordActionRoom = (): boolean => useContext(ActionRoom);

const clampedName = "[data-slot=line-input], [data-slot=option-picker-trigger]";

function useNameCut() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const slot = ref.current;
    if (!slot) return;
    let height = 0;
    const check = () => {
      const box = slot.querySelector<HTMLElement>(clampedName);
      slot.toggleAttribute("data-cut", box !== null && !box.matches("[data-slot=line-input]:focus") && (box.scrollHeight > box.clientHeight + 1 || box.scrollWidth > box.clientWidth + 1));
      height = box?.getBoundingClientRect().height ?? 0;
      return box;
    };
    const turn = () => {
      const from = height;
      const box = check();
      if (box && canMove(box)) slideHeightFrom(box, from);
    };
    const later = () => requestAnimationFrame(turn);
    const observer = new ResizeObserver(check);
    observer.observe(slot);
    slot.addEventListener("input", check);
    slot.addEventListener("focusin", turn);
    slot.addEventListener("focusout", later);
    check();
    return () => {
      observer.disconnect();
      slot.removeEventListener("input", check);
      slot.removeEventListener("focusin", turn);
      slot.removeEventListener("focusout", later);
    };
  }, []);
  return ref;
}

export function RecordLayout({ icon: Icon, initials, document = false, tint, name, facts, action, menu, switches, notes, caption, children }: RecordLayoutProps) {
  const nameRef = useNameCut();
  const header = useRef<HTMLDivElement>(null);
  const room = useReaches(header, "--container-record-action");
  const actions = (action || menu) && (
    <div data-slot="record-end" className={cn("row-start-1 flex items-center gap-buttons pt-(--record-control-top)", document ? "col-start-2" : "col-start-3")}>
      <ActionRoom.Provider value={room}>{action}</ActionRoom.Provider>
      {menu}
    </div>
  );
  if (document) {
    return (
      <div
        data-slot="note-document-sheet"
        data-tint={tint === undefined ? undefined : ""}
        style={tint === undefined ? undefined : colorStyle(tint)}
        className="flex min-h-note-sheet-min min-w-0 flex-col gap-fields rounded-panel border border-border/80 bg-card px-note-sheet-x py-note-sheet-y shadow-xs md:px-note-sheet-x-wide md:py-note-sheet-y-wide"
      >
        <div ref={header} data-slot="record-header" data-document="" className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-tile-gap gap-y-buttons">
          <div ref={nameRef} data-slot="record-name" className="col-start-1 row-start-1 min-w-0 pt-(--record-name-top)">
            {name}
          </div>
          {actions}
          {(facts || caption) && (
            <div data-slot="record-facts" className="col-span-full row-start-2 flex flex-wrap items-center gap-x-fact-gap gap-y-fact-row-gap">
              {facts}
              {caption}
            </div>
          )}
        </div>
        {notes && (
          <div data-slot="note-document" className="flex min-w-0 flex-1 flex-col">
            {notes}
          </div>
        )}
        {children}
      </div>
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-cards">
      <div ref={header} data-slot="record-header" className="grid min-w-0 grid-cols-[var(--spacing-tile)_minmax(0,1fr)_auto] grid-rows-[auto_1fr] items-start gap-x-tile-gap gap-y-label">
        {initials !== undefined ? (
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
      {notes && (
        <Fold className="gap-label">
          {notes}
          <div data-slot="notes-footer" className="flex min-w-0 items-center gap-x-buttons empty:hidden">
            {caption}
            <FoldTrigger className="ms-auto -me-button-x text-caption" />
          </div>
        </Fold>
      )}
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
  count?: number;
  control?: ReactNode;
  children: ReactNode;
}

export function RecordSection({ title, count, control, children }: RecordSectionProps) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="flex min-w-0 flex-col gap-label">
      <div className="flex min-h-control items-center justify-between gap-buttons">
        <div className="flex min-w-0 items-baseline gap-card-hint text-field-label text-faint">
          <h2 id={titleId}>{title}</h2>
          {count !== undefined && <span className="tabular-nums">{count}</span>}
        </div>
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
      {Children.toArray(children).length > 0 ? (
        <div data-slot="record-properties" className="columns-(--spacing-property-min) gap-x-property-columns">
          {children}
        </div>
      ) : (
        !switches && <RecordSectionEmpty>{copy.common.components.record.empty(copy.terms.field)}</RecordSectionEmpty>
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
        "grid min-w-0 break-inside-avoid grid-cols-[var(--spacing-property-label)_minmax(0,1fr)] items-baseline gap-property-gap",
        (wide || stacked) && "[column-span:all]",
        stacked && "grid-cols-1 gap-y-0",
      )}
    >
      <label htmlFor={htmlFor} className="flex min-w-0 py-property-label-y text-field-label text-faint">
        <span className="min-w-0 wrap-break-word">{label}</span>
      </label>
      <div className="flex min-h-property min-w-0 flex-col justify-center">{children}</div>
    </div>
  );
}
