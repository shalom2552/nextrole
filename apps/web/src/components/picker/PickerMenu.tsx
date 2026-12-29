import { copy } from "@nextrole/shared";
import { Command as CommandPrimitive } from "cmdk";
import { CheckIcon, ChevronsDownIcon, type LucideIcon, PlusIcon, RotateCwIcon } from "lucide-react";
import { type ComponentProps, type FormEvent, createContext, type KeyboardEvent, type ReactNode, type RefObject, useContext, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Command, CommandEmpty, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { errorReason } from "../../api/client";
import { SegmentedControl, segmentedFill } from "../SegmentedControl";
import { useScrollEdges } from "../scroll-edges";
import { pickerValues } from "./picker-highlight";

const item = "min-h-picker-item gap-icon-label rounded-item px-picker-item-x py-picker-item-y";

export function pickerItem(touch: boolean): string {
  return cn(item, touch && "min-h-picker-item-phone");
}

export const pickerTwoLines = "max-md:min-h-linked-row-min";

export function PickerItemName({ name }: { name: string }) {
  return (
    <span className="min-w-0 max-w-full truncate max-md:whitespace-normal max-md:wrap-break-word" title={name}>
      {name}
    </span>
  );
}

export function PickerItemLines({ name, detail, stacked = false }: { name: string; detail: ReactNode; stacked?: boolean }) {
  return (
    <span className={cn("flex min-w-0 flex-1", stacked ? "flex-col items-start" : "items-center gap-icon-label max-md:flex-col max-md:items-start max-md:gap-0")}>
      <PickerItemName name={name} />
      <span className={cn("min-w-0 max-w-full truncate text-muted-foreground", stacked ? "w-full text-caption" : "flex-1 max-md:text-caption")}>{detail}</span>
    </span>
  );
}

function PickerLead({ className, children }: { className?: string; children?: ReactNode }) {
  return (
    <span aria-hidden data-slot="picker-lead" className={cn("flex size-icon shrink-0 items-center justify-center", className)}>
      {children}
    </span>
  );
}

export function PickerCheckBox({ checked }: { checked: boolean }) {
  return (
    <span aria-hidden data-slot="checkbox" data-state={checked ? "checked" : "unchecked"} className="flex size-control-icon shrink-0 items-center justify-center text-primary-foreground">
      {checked && (
        <span data-slot="checkbox-indicator" className="grid place-content-center">
          <CheckIcon />
        </span>
      )}
    </span>
  );
}

const groupGap = "[:is([cmdk-group]:not([hidden]),[cmdk-item],[data-slot=picker-segment])~&]:mt-group-gap [[data-slot=menu-rule]+&]:mt-0!";

export const pickerGroup = cn(
  "p-0 **:[[cmdk-group-heading]]:px-picker-item-x **:[[cmdk-group-heading]]:pt-picker-item-y **:[[cmdk-group-heading]]:pb-0 **:[[cmdk-group-heading]]:text-menu-note **:[[cmdk-group-heading]]:text-faint",
  groupGap,
);

interface PickerSegmentProps<V extends string> {
  label: string;
  options: readonly { value: V; label: string }[];
  value: V;
  onChange: (value: V) => void;
}

export function PickerSegment<V extends string>({ label, options, value, onChange }: PickerSegmentProps<V>) {
  return (
    <div data-slot="picker-segment" className={cn("flex flex-col gap-menu-pad px-picker-item-x pb-menu-pad", groupGap)}>
      <span aria-hidden className="pt-picker-item-y text-menu-note text-faint">
        {label}
      </span>
      <SegmentedControl label={label} options={options} value={value} onChange={onChange} className={segmentedFill} />
    </div>
  );
}

export function pickerRow(touch: boolean): string {
  return cn(pickerItem(touch), "flex w-full items-center text-start text-body outline-none hover:bg-muted focus-visible:bg-muted");
}

export function matchesName(_value: string, search: string, keywords: readonly string[] = []): number {
  const lower = keywords.map((keyword) => keyword.toLowerCase());
  const words = search.trim().toLowerCase().split(/\s+/);
  return words.every((word) => lower.some((keyword) => keyword.includes(word))) ? 1 : 0;
}

interface SearchBoxState {
  shown: boolean;
  setShown: (shown: boolean) => void;
}

const SearchBox = createContext<SearchBoxState>({ shown: false, setShown: () => {} });

export function useSearchBox() {
  const { setShown } = useContext(SearchBox);
  useLayoutEffect(() => {
    setShown(true);
    return () => setShown(false);
  }, [setShown]);
}

function useHighlightedRow(root: RefObject<HTMLDivElement | null>, value: string | undefined, picked: RefObject<string | undefined>) {
  useLayoutEffect(() => {
    const box = root.current;
    if (!box) return;
    const row = [...box.querySelectorAll("[cmdk-item]")].find((item) => item.getAttribute("data-value") === value);
    for (const owner of box.querySelectorAll("[cmdk-input], [cmdk-list]")) {
      if (row?.id) owner.setAttribute("aria-activedescendant", row.id);
      else owner.removeAttribute("aria-activedescendant");
    }
    if (!row || value === picked.current) return;
    picked.current = value;
    row.scrollIntoView({ block: "nearest" });
  });
}

const noRow = " ";

function holdWidth({ currentTarget: root, target }: FormEvent<HTMLElement>) {
  if (!(target as Element).matches("[cmdk-input]") || root.closest("[data-vaul-drawer]")) return;
  root.style.minWidth = (target as HTMLTextAreaElement).value === "" ? "" : `${root.offsetWidth}px`;
}

export function PickerCommand({ className, onValueChange, unlit = false, ...props }: ComponentProps<typeof Command> & { unlit?: boolean }) {
  const [shown, setShown] = useState(false);
  const searchBox = useMemo(() => ({ shown, setShown }), [shown]);
  const root = useRef<HTMLDivElement>(null);
  const picked = useRef<string | undefined>(undefined);
  useHighlightedRow(root, props.value, picked);
  return (
    <SearchBox.Provider value={searchBox}>
      <Command
        ref={root}
        className={cn("min-h-0 overflow-visible rounded-none! bg-transparent p-0", className)}
        onValueChange={(value) => {
          picked.current = value;
          onValueChange?.(value);
        }}
        onInput={holdWidth}
        {...(unlit && { defaultValue: noRow })}
        {...props}
      />
    </SearchBox.Provider>
  );
}

interface PickerListProps {
  label: string;
  touch: boolean;
  children: ReactNode;
}

export const UncappedLists = createContext(false);

const menuScroll = { "data-menu-scroll": "" };

export function PickerList({ label, touch, children }: PickerListProps) {
  const uncapped = useContext(UncappedLists);
  const list = useRef<HTMLDivElement>(null);
  const { more, measure } = useScrollEdges(list, "y");
  const searchBox = useContext(SearchBox);
  useLayoutEffect(() => {
    if (list.current) list.current.tabIndex = searchBox.shown ? -1 : 0;
  }, [searchBox.shown]);
  return (
    <CommandList
      ref={list}
      {...menuScroll}
      label={label}
      data-more={more || undefined}
      onScroll={measure}
      className={cn(bleed, "min-h-0 scroll-py-scroll-fade edge-fade-y", uncapped ? "max-h-none" : !touch && "max-h-picker-list")}
    >
      {children}
    </CommandList>
  );
}

export function MenuScroller({ className, children }: { className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const { more, measure } = useScrollEdges(box, "y");
  return (
    <div
      ref={box}
      {...menuScroll}
      data-more={more || undefined}
      onScroll={measure}
      className={cn("flex min-h-0 min-w-0 flex-col overflow-x-hidden overflow-y-auto scroll-py-scroll-fade edge-fade-y", className)}
    >
      {children}
    </div>
  );
}

export const bleedVar = "[--bleed:var(--picker-x,var(--spacing-menu-pad))]";

export const bleed = cn(bleedVar, "-mx-(--bleed) px-(--bleed)");

export const sheetRules = "**:data-[slot=menu-rule]:-mx-display-x";

const pickerNoteBox = "px-picker-item-x py-picker-x text-start";

export const pickerNote = `${pickerNoteBox} text-body text-faint`;

export function PickerEmpty({ children = copy.common.noMatches }: { children?: ReactNode }) {
  return (
    <CommandEmpty className={cn(pickerNote, "flex items-center gap-icon-label")}>
      <PickerLead className="hidden [[cmdk-list]:has([cmdk-item]:not([data-value=none])>:is(svg:first-child,[data-slot=picker-lead]))_&]:flex" />
      <span className="min-w-0">{children}</span>
    </CommandEmpty>
  );
}

export function PickerLoading({ label }: { label: string }) {
  return (
    <CommandPrimitive.Loading label={label} className={cn(pickerNote, "[&:has(~[cmdk-item]:not([data-value=none]),~[cmdk-group]_[cmdk-item])]:sr-only")}>
      {label}
    </CommandPrimitive.Loading>
  );
}

export function PickerError({ error, title }: { error: unknown; title: string }) {
  const reason = errorReason(error);
  return (
    <div role="alert" className={cn(pickerNoteBox, "flex flex-col gap-rows")}>
      <p className="text-row-title">{title}</p>
      {reason && <p className="text-body text-faint">{reason}</p>}
    </div>
  );
}

export function PickerRetry({ touch, onRetry }: { touch: boolean; onRetry: () => void }) {
  return (
    <CommandItem forceMount value={pickerValues.retry} onSelect={onRetry} className={pickerItem(touch)}>
      <RotateCwIcon className="size-icon opacity-menu-icon" />
      <span className="min-w-0 truncate">{copy.common.retry}</span>
    </CommandItem>
  );
}

export function PickerMore({ touch, loading, onMore }: { touch: boolean; loading: boolean; onMore: () => void }) {
  return (
    <CommandItem
      forceMount
      value={pickerValues.more}
      onSelect={() => {
        if (!loading) onMore();
      }}
      aria-disabled={loading || undefined}
      className={pickerItem(touch)}
    >
      <ChevronsDownIcon className="size-icon opacity-menu-icon" />
      <span className="min-w-0 truncate">{loading ? copy.common.loading : copy.common.components.picker.showMore}</span>
    </CommandItem>
  );
}

interface PickerChoiceItemProps {
  value: string;
  checked?: boolean | undefined;
  disabled?: boolean;
  box?: boolean;
  keywords?: string[];
  lead?: ReactNode;
  name?: string;
  touch: boolean;
  className?: string;
  onSelect: () => void;
  children?: ReactNode;
}

export function PickerChoiceItem({ value, checked, disabled, box = false, keywords, lead, name, touch, className, onSelect, children }: PickerChoiceItemProps) {
  return (
    <CommandItem value={value} disabled={disabled} keywords={keywords} aria-checked={checked} onSelect={onSelect} className={cn(pickerItem(touch), className)}>
      {box && <PickerCheckBox checked={checked === true} />}
      {lead !== undefined && <PickerLead>{lead}</PickerLead>}
      {name !== undefined && <PickerItemName name={name} />}
      {children}
      {!box && checked !== undefined && <CheckIcon aria-hidden className={cn("ml-auto", !checked && "opacity-0")} />}
    </CommandItem>
  );
}

export function PickerNoneItem({ touch, checked, onSelect }: { touch: boolean; checked: boolean; onSelect: () => void }) {
  return (
    <PickerChoiceItem value={pickerValues.none} checked={checked} touch={touch} onSelect={onSelect}>
      <PickerLead className="hidden [[cmdk-list]:has([cmdk-item]:not([data-value=none])_[data-slot=picker-lead])_&]:flex" />
      <span className="min-w-0 truncate text-faint">{copy.common.none}</span>
    </PickerChoiceItem>
  );
}

interface PickerCreateItemProps {
  label: string;
  touch: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export function PickerCreateItem({ label, touch, disabled, onSelect }: PickerCreateItemProps) {
  return (
    <CommandItem forceMount value={pickerValues.create} onSelect={onSelect} disabled={disabled} className={cn(pickerItem(touch), "text-primary-ink data-selected:text-primary-ink")}>
      <PlusIcon className="size-icon opacity-menu-icon" />
      <PickerItemName name={label} />
    </CommandItem>
  );
}

const InMenu = createContext(false);

const menuItems = "[role=menuitem], [role=menuitemradio]";

function moveInMenu(event: KeyboardEvent<HTMLDivElement>) {
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>(menuItems)];
  const at = items.indexOf(document.activeElement as HTMLElement);
  const last = items.length - 1;
  const steps: Record<string, number> = { ArrowDown: at + 1, ArrowUp: at < 0 ? last : at - 1, Home: 0, End: last };
  const next = steps[event.key];
  if (next === undefined || items.length === 0) return;
  event.preventDefault();
  items[(next + items.length) % items.length]?.focus();
}

export function MenuRows({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="menu" aria-label={label} onKeyDown={moveInMenu} className="flex min-h-0 flex-col">
      <InMenu.Provider value>{children}</InMenu.Provider>
    </div>
  );
}

export function menuRow(touch: boolean): string {
  return cn(pickerRow(touch), "shrink-0");
}

export const menuHeading = "px-picker-item-x pt-picker-item-y text-menu-note text-faint";

export function MenuRowIcon({ icon: Icon }: { icon: LucideIcon }) {
  return <Icon aria-hidden className="size-icon shrink-0 opacity-menu-icon" />;
}

interface PickerActionProps {
  label: string;
  icon: LucideIcon;
  touch: boolean;
  disabled?: boolean;
  destructive?: boolean;
  note?: string | undefined;
  className?: string;
  onSelect: (pressed: HTMLButtonElement) => unknown;
}

export function PickerAction({ label, icon, touch, disabled = false, destructive = false, note, className, onSelect }: PickerActionProps) {
  const running = useRef(false);
  const inMenu = useContext(InMenu);
  const labelId = useId();
  const noteId = useId();
  const dim = disabled && "opacity-disabled";
  return (
    <button
      type="button"
      role={inMenu ? "menuitem" : undefined}
      data-slot="picker-action"
      aria-disabled={disabled || undefined}
      aria-labelledby={note ? labelId : undefined}
      aria-describedby={note ? noteId : undefined}
      onClick={(event) => {
        if (disabled || running.current) return;
        const ran = onSelect(event.currentTarget);
        if (!(ran instanceof Promise)) return;
        running.current = true;
        const release = () => {
          running.current = false;
        };
        ran.then(release, release);
      }}
      className={cn(menuRow(touch), "aria-disabled:cursor-default aria-disabled:hover:bg-transparent", destructive && "text-destructive", className)}
    >
      <span className={cn("flex shrink-0", dim)}>
        <MenuRowIcon icon={icon} />
      </span>
      {note ? (
        <span className="flex min-w-0 flex-col">
          <span id={labelId} className={cn("min-w-0 truncate", dim)}>
            {label}
          </span>
          <span id={noteId} className="text-menu-note text-faint">
            {note}
          </span>
        </span>
      ) : (
        <span className={cn("min-w-0 truncate", dim)}>{label}</span>
      )}
    </button>
  );
}

export function MenuRule({ className }: { className?: string }) {
  return <hr data-slot="menu-rule" className={cn("-mx-menu-pad my-menu-pad shrink-0 border-0 border-t", className)} />;
}

export function PickerFooterAction(props: PickerActionProps) {
  return (
    <>
      <MenuRule />
      <PickerAction {...props} />
    </>
  );
}
