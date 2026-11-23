import { copy } from "@nextrole/shared";
import { Command as CommandPrimitive } from "cmdk";
import { CheckIcon, ChevronsDownIcon, type LucideIcon, PlusIcon, RotateCwIcon } from "lucide-react";
import { type ComponentProps, createContext, type ReactNode, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Command, CommandEmpty, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { errorMessage } from "../../api/client";

const item = "min-h-picker-item gap-icon-label rounded-item px-picker-item-x py-picker-item-y";

export function pickerItem(touch: boolean): string {
  return cn(item, touch && "min-h-picker-item-phone");
}

export function PickerItemName({ name }: { name: string }) {
  return (
    <span className="min-w-0 truncate max-md:whitespace-normal max-md:wrap-break-word" title={name}>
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

export function pickerRow(touch: boolean): string {
  return cn(pickerItem(touch), "flex w-full items-center text-left text-body outline-none hover:bg-muted focus-visible:bg-muted");
}

export function matchesName(_value: string, search: string, keywords?: string[]): number {
  const term = search.trim().toLowerCase();
  return keywords?.some((keyword) => keyword.toLowerCase().includes(term)) ? 1 : 0;
}

export function PickerCommand({ className, ...props }: ComponentProps<typeof Command>) {
  return <Command className={cn("min-h-0 overflow-visible rounded-none! bg-transparent p-0", className)} {...props} />;
}

interface PickerListProps {
  label: string;
  touch: boolean;
  children: ReactNode;
}

function verticalEdges(box: HTMLElement) {
  const end = box.scrollHeight - box.clientHeight - box.scrollTop;
  return [box.scrollTop > 1 && "start", end > 1 && "end"].filter(Boolean).join(" ");
}

export const UncappedLists = createContext(false);

export function PickerList({ label, touch, children }: PickerListProps) {
  const uncapped = useContext(UncappedLists);
  const list = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState("");
  const measure = () => {
    if (list.current) setMore(verticalEdges(list.current));
  };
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
      className={cn("min-h-0 scroll-py-scroll-fade scroll-fade-y", uncapped ? "max-h-none" : !touch && "max-h-picker-list")}
    >
      {children}
    </CommandList>
  );
}

export const bleed = "[--bleed:var(--picker-x,var(--spacing-menu-pad))] -mx-(--bleed) px-(--bleed)";

export const sheetRules = "**:data-[slot=menu-rule]:-mx-display-x";

const note = "px-picker-item-x py-picker-x text-left text-menu-note text-faint";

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

export function PickerMore({ touch, loading, onMore }: { touch: boolean; loading: boolean; onMore: () => void }) {
  return (
    <CommandItem forceMount value="more" onSelect={onMore} aria-disabled={loading || undefined} className={pickerItem(touch)}>
      <ChevronsDownIcon className="size-icon opacity-menu-icon" />
      <span className="min-w-0 truncate">{loading ? copy.common.loading : copy.common.components.picker.showMore}</span>
    </CommandItem>
  );
}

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
