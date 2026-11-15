import { type LucideIcon, PlusIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Command, CommandEmpty, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";

const item = "min-h-picker-item gap-icon-label rounded-item px-picker-item-x py-picker-item-y";

export function pickerItem(touch: boolean): string {
  return cn(item, touch && "min-h-picker-item-phone");
}

export function PickerCommand({ className, ...props }: ComponentProps<typeof Command>) {
  return <Command className={cn("min-h-0 rounded-none! bg-transparent p-0", className)} {...props} />;
}

// A popover's list scrolls past a few rows unless it is short and fixed (`capped={false}`); a sheet's fills the sheet.
export function PickerList({ touch, capped = true, children }: { touch: boolean; capped?: boolean; children: ReactNode }) {
  return <CommandList className={cn("min-h-0 scroll-py-0", capped && !touch && "max-h-picker-list")}>{children}</CommandList>;
}

export function PickerEmpty() {
  return <CommandEmpty className="px-picker-item-x py-picker-x text-left text-menu-note text-faint">No matches</CommandEmpty>;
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
      <span className="min-w-0 truncate">{label}</span>
    </CommandItem>
  );
}

interface PickerFooterActionProps {
  label: string;
  icon: LucideIcon;
  touch: boolean;
  onSelect: () => void;
}

// A way on from the menu, ruled off below its choices ("Edit list").
export function PickerFooterAction({ label, icon: Icon, touch, onSelect }: PickerFooterActionProps) {
  return (
    <>
      <div className="-mx-menu-pad my-menu-pad h-px bg-border" />
      <button type="button" onClick={onSelect} className={cn(pickerItem(touch), "flex w-full items-center text-left text-body outline-none hover:bg-muted focus-visible:bg-muted")}>
        <Icon className="size-icon opacity-menu-icon" />
        <span className="min-w-0 truncate">{label}</span>
      </button>
    </>
  );
}
