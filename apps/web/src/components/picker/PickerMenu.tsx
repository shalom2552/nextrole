import { copy } from "@nextrole/shared";
import { Command as CommandPrimitive } from "cmdk";
import { CheckIcon, ChevronsDownIcon, type LucideIcon, PlusIcon, RotateCwIcon } from "lucide-react";
import { type ComponentProps, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Command, CommandEmpty, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { errorMessage } from "../../api/client";

const item = "min-h-picker-item gap-icon-label rounded-item px-picker-item-x py-picker-item-y";

export function pickerItem(touch: boolean): string {
  return cn(item, touch && "min-h-picker-item-phone");
}

// On a phone, where no hover shows the title, a long name wraps in full: a picker row is a choice, and two names alike
// to their last words must still tell apart.
export function PickerItemName({ name }: { name: string }) {
  return (
    <span className="min-w-0 truncate max-md:whitespace-normal max-md:wrap-break-word" title={name}>
      {name}
    </span>
  );
}

// A row of a list where several can be picked starts with a check box, as the Display panel's Columns do; drawn, not a
// control, since the row is the control. A list where one is picked marks it with a check at the end instead.
export function PickerCheckBox({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden
      data-slot="checkbox"
      data-state={checked ? "checked" : "unchecked"}
      className="flex size-control-icon shrink-0 items-center justify-center text-primary-foreground"
    >
      {checked && (
        <span data-slot="checkbox-indicator" className="grid place-content-center">
          <CheckIcon />
        </span>
      )}
    </span>
  );
}

// A row that is a button, not a cmdk item: a way on from the menu ("Edit list") or into one of its views.
export function pickerRow(touch: boolean): string {
  return cn(pickerItem(touch), "flex w-full items-center text-left text-body outline-none hover:bg-muted focus-visible:bg-muted");
}

// Rows are found by their name only: cmdk's default also matches the value each row is keyed by, an id.
export function matchesName(_value: string, search: string, keywords?: string[]): number {
  const term = search.trim().toLowerCase();
  return keywords?.some((keyword) => keyword.toLowerCase().includes(term)) ? 1 : 0;
}

// Unclipped, so its search row reaches the surface's edges; its list scrolls on its own.
export function PickerCommand({ className, ...props }: ComponentProps<typeof Command>) {
  return <Command className={cn("min-h-0 overflow-visible rounded-none! bg-transparent p-0", className)} {...props} />;
}

interface PickerListProps {
  // What a screen reader calls the list; cmdk's own is "Suggestions".
  label: string;
  touch: boolean;
  children: ReactNode;
}

// Which ends of a list scrolling up and down have more past them, for its `data-more`; a rounded pixel does not count.
function verticalEdges(box: HTMLElement) {
  const end = box.scrollHeight - box.clientHeight - box.scrollTop;
  return [box.scrollTop > 1 && "start", end > 1 && "end"].filter(Boolean).join(" ");
}

// A popover's list scrolls past a dozen rows; a sheet's fills the sheet.
// Its scrollbar is hidden, so an end with more past it fades out (`scroll-fade-y`); the scroll padding keeps the row
// brought into view (the current option on open, the active one on arrow keys) clear of that fade.
export function PickerList({ label, touch, children }: PickerListProps) {
  const list = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState("");
  const measure = () => {
    if (list.current) setMore(verticalEdges(list.current));
  };
  // Rows come and go with the search, and a sheet or popover grows into place, so measure after each render and resize.
  useLayoutEffect(measure);
  useEffect(() => {
    const box = list.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (list.current) setMore(verticalEdges(list.current));
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  return (
    <CommandList
      ref={list}
      label={label}
      data-more={more || undefined}
      onScroll={measure}
      className={cn("min-h-0 scroll-py-scroll-fade scroll-fade-y", !touch && "max-h-picker-list")}
    >
      {children}
    </CommandList>
  );
}

// Lifts the list's cap on a sheet that holds one, so the sheet shows every row. The list cannot tell itself: `touch` is
// also true for a phone's picker inside a dialog, which stays a popover and keeps its cap.
export const sheetLists = "**:data-[slot=command-list]:max-h-none";

// A sheet's rows sit in from its edge by `--spacing-display-x`; a rule between them still runs edge to edge.
export const sheetRules = "**:data-[slot=menu-rule]:-mx-display-x";

const note = "px-picker-item-x py-picker-x text-left text-menu-note text-faint";

// Only once the choices are known: while they load or after they failed, "No matches" (and a Create row) would be a
// guess, and creating on it can duplicate a record that exists.
export function PickerEmpty({ children = copy.common.noMatches }: { children?: ReactNode }) {
  return <CommandEmpty className={note}>{children}</CommandEmpty>;
}

export function PickerLoading({ label }: { label: string }) {
  return (
    <CommandPrimitive.Loading label={label} className={note}>
      {label}
    </CommandPrimitive.Loading>
  );
}

// Choices that failed to load: why, above the list (a listbox holds only options), then a Retry row in the list, which
// Enter reaches from the search.
export function PickerError({ error, fallback }: { error: unknown; fallback: string }) {
  return (
    <p role="alert" className={cn(note, "text-destructive")}>
      {errorMessage(error, fallback)}
    </p>
  );
}

export function PickerRetry({ touch, onRetry }: { touch: boolean; onRetry: () => void }) {
  return (
    <CommandItem forceMount value="retry" onSelect={onRetry} className={pickerItem(touch)}>
      <RotateCwIcon className="size-icon opacity-menu-icon" />
      <span className="min-w-0 truncate">{copy.common.retry}</span>
    </CommandItem>
  );
}

// The list holds a page of choices at a time; this fetches the next onto its end and keeps the menu open.
export function PickerMore({ touch, loading, onMore }: { touch: boolean; loading: boolean; onMore: () => void }) {
  return (
    <CommandItem forceMount value="more" onSelect={onMore} aria-disabled={loading || undefined} className={pickerItem(touch)}>
      <ChevronsDownIcon className="size-icon opacity-menu-icon" />
      <span className="min-w-0 truncate">{loading ? copy.common.loading : copy.common.components.picker.showMore}</span>
    </CommandItem>
  );
}

// A single picker's way to clear its value, first in the list while nothing is searched; an empty value reads the same word.
export function PickerNoneItem({ touch, checked, onSelect }: { touch: boolean; checked: boolean; onSelect: () => void }) {
  return (
    <CommandItem value="none" data-checked={checked} onSelect={onSelect} className={pickerItem(touch)}>
      <span className="min-w-0 truncate text-faint">{copy.common.none}</span>
    </CommandItem>
  );
}

interface PickerCreateItemProps {
  label: string;
  touch: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

// Force-mounted so cmdk's filter never hides it; give it no group (a force-mounted group shows every item in it).
export function PickerCreateItem({ label, touch, disabled, onSelect }: PickerCreateItemProps) {
  return (
    <CommandItem forceMount value="create" onSelect={onSelect} disabled={disabled} className={cn(pickerItem(touch), "text-primary-ink data-selected:text-primary-ink")}>
      <PlusIcon className="size-icon opacity-menu-icon" />
      <PickerItemName name={label} />
    </CommandItem>
  );
}

interface PickerActionProps {
  label: string;
  icon: LucideIcon;
  touch: boolean;
  disabled?: boolean;
  destructive?: boolean;
  onSelect: () => void;
}

export function PickerAction({ label, icon: Icon, touch, disabled = false, destructive = false, onSelect }: PickerActionProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onSelect}
      className={cn(pickerRow(touch), "shrink-0 disabled:opacity-disabled", destructive && "text-destructive")}
    >
      <Icon aria-hidden className="size-icon shrink-0 opacity-menu-icon" />
      <span className="min-w-0 truncate">{label}</span>
    </button>
  );
}

// Edge to edge, as a sheet's rules are too (`sheetRules`).
export function MenuRule() {
  return <div data-slot="menu-rule" className="-mx-menu-pad my-menu-pad h-px shrink-0 bg-border" />;
}

// A way on from the menu, ruled off below its choices ("Edit list").
export function PickerFooterAction(props: PickerActionProps) {
  return (
    <>
      <MenuRule />
      <PickerAction {...props} />
    </>
  );
}
