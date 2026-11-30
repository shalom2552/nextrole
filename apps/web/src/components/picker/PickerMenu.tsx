import { copy } from "@nextrole/shared";
import { Command as CommandPrimitive } from "cmdk";
import { CheckIcon, ChevronsDownIcon, type LucideIcon, PlusIcon, RotateCwIcon } from "lucide-react";
import { type ComponentProps, createContext, type ReactNode, useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Command, CommandEmpty, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { errorMessage } from "../../api/client";
import { useScrollEdges } from "../scroll-edges";
import { pickerValues } from "./picker-highlight";

const item = "min-h-picker-item gap-icon-label rounded-item px-picker-item-x py-picker-item-y";

export function pickerItem(touch: boolean): string {
  return cn(item, touch && "min-h-picker-item-phone");
}

export const pickerTwoLines = "max-md:min-h-linked-row-min";

export function PickerItemName({ name }: { name: string }) {
  return (
    <span className="min-w-0 truncate normal-nums max-md:whitespace-normal max-md:wrap-break-word" title={name}>
      {name}
    </span>
  );
}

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

export const pickerGroup =
  "p-0 **:[[cmdk-group-heading]]:px-picker-item-x **:[[cmdk-group-heading]]:pt-picker-item-y **:[[cmdk-group-heading]]:pb-0 **:[[cmdk-group-heading]]:text-menu-note **:[[cmdk-group-heading]]:text-faint";

export function pickerRow(touch: boolean): string {
  return cn(pickerItem(touch), "flex w-full items-center text-left text-body outline-none hover:bg-muted focus-visible:bg-muted");
}

export function matchesName(_value: string, search: string, keywords?: string[]): number {
  const term = search.trim().toLowerCase();
  return keywords?.some((keyword) => keyword.toLowerCase().includes(term)) ? 1 : 0;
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

export function PickerCommand({ className, ...props }: ComponentProps<typeof Command>) {
  const [shown, setShown] = useState(false);
  const searchBox = useMemo(() => ({ shown, setShown }), [shown]);
  return (
    <SearchBox.Provider value={searchBox}>
      <Command className={cn("min-h-0 overflow-visible rounded-none! bg-transparent p-0", className)} {...props} />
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
      className={cn("min-h-0 scroll-py-scroll-fade scroll-fade-y", uncapped ? "max-h-none" : !touch && "max-h-picker-list")}
    >
      {children}
    </CommandList>
  );
}

export function MenuScroller({ className, children }: { className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const { more, measure } = useScrollEdges(box, "y");
  return (
    <div ref={box} {...menuScroll} data-more={more || undefined} onScroll={measure} className={cn("flex min-h-0 min-w-0 flex-col overflow-x-hidden overflow-y-auto scroll-py-scroll-fade scroll-fade-y", className)}>
      {children}
    </div>
  );
}

export const bleedVar = "[--bleed:var(--picker-x,var(--spacing-menu-pad))]";

export const bleed = cn(bleedVar, "-mx-(--bleed) px-(--bleed)");

export const sheetRules = "**:data-[slot=menu-rule]:-mx-display-x";

export const pickerNote = "px-picker-item-x py-picker-x text-left text-menu-note text-faint";

export function PickerEmpty({ children = copy.common.noMatches }: { children?: ReactNode }) {
  return <CommandEmpty className={pickerNote}>{children}</CommandEmpty>;
}

export function PickerLoading({ label }: { label: string }) {
  return (
    <CommandPrimitive.Loading label={label} className={pickerNote}>
      {label}
    </CommandPrimitive.Loading>
  );
}

export function PickerError({ error, fallback }: { error: unknown; fallback: string }) {
  return (
    <p role="alert" className={cn(pickerNote, "text-destructive")}>
      {errorMessage(error, fallback)}
    </p>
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
    <CommandItem forceMount value={pickerValues.more} onSelect={onMore} aria-disabled={loading || undefined} className={pickerItem(touch)}>
      <ChevronsDownIcon className="size-icon opacity-menu-icon" />
      <span className="min-w-0 truncate">{loading ? copy.common.loading : copy.common.components.picker.showMore}</span>
    </CommandItem>
  );
}

interface PickerChoiceItemProps {
  value: string;
  checked?: boolean | undefined;
  box?: boolean;
  keywords?: string[];
  lead?: ReactNode;
  name?: string;
  touch: boolean;
  className?: string;
  onSelect: () => void;
  children?: ReactNode;
}

export function PickerChoiceItem({ value, checked, box = false, keywords, lead, name, touch, className, onSelect, children }: PickerChoiceItemProps) {
  return (
    <CommandItem
      value={value}
      keywords={keywords}
      data-checked={!box && checked}
      aria-checked={checked}
      onSelect={onSelect}
      className={cn(pickerItem(touch), className)}
    >
      {box && <PickerCheckBox checked={checked === true} />}
      {lead}
      {name !== undefined && <PickerItemName name={name} />}
      {children}
    </CommandItem>
  );
}

export function PickerNoneItem({ touch, checked, onSelect }: { touch: boolean; checked: boolean; onSelect: () => void }) {
  return (
    <PickerChoiceItem value={pickerValues.none} checked={checked} touch={touch} onSelect={onSelect}>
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

interface PickerActionProps {
  label: string;
  icon: LucideIcon;
  touch: boolean;
  disabled?: boolean;
  destructive?: boolean;
  className?: string;
  onSelect: (pressed: HTMLButtonElement) => unknown;
}

export function PickerAction({ label, icon: Icon, touch, disabled = false, destructive = false, className, onSelect }: PickerActionProps) {
  const running = useRef(false);
  return (
    <button
      type="button"
      data-slot="picker-action"
      aria-disabled={disabled || undefined}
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
      className={cn(
        pickerRow(touch),
        "shrink-0 aria-disabled:cursor-default aria-disabled:opacity-disabled aria-disabled:hover:bg-transparent",
        destructive && "text-destructive",
        className,
      )}
    >
      <Icon aria-hidden className="size-icon shrink-0 opacity-menu-icon" />
      <span className="min-w-0 truncate">{label}</span>
    </button>
  );
}

export function MenuRule() {
  return <div data-slot="menu-rule" className="-mx-menu-pad my-menu-pad h-px shrink-0 bg-border" />;
}

export function PickerFooterAction(props: PickerActionProps) {
  return (
    <>
      <MenuRule />
      <PickerAction {...props} />
    </>
  );
}
