import { Popover as PopoverPrimitive, Slot } from "radix-ui";
import type { ReactElement, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent } from "@/components/ui/popover";
import { useBelow } from "../../hooks/use-below";
import { ResponsiveDialog, useDialogStack } from "../ResponsiveDialog";

export function usePickerSheet() {
  const stack = useDialogStack();
  const touch = useBelow("md");
  // Inside a dialog the menu stays a popover: a sheet would stack a second overlay on the first.
  return { touch, sheet: touch && !stack };
}

interface PickerSurfaceProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  trigger: ReactElement;
  slot: string;
  className?: string;
  children: (inSheet: boolean) => ReactNode;
}

export function PickerSurface({ open, onOpenChange, title, trigger, slot, className, children }: PickerSurfaceProps) {
  const { sheet, touch } = usePickerSheet();

  if (sheet) {
    return (
      <>
        <Slot.Root onClick={() => onOpenChange(true)}>{trigger}</Slot.Root>
        <ResponsiveDialog open={open} onOpenChange={onOpenChange} title={title} autoFocus={false}>
          <div className="flex min-h-0 flex-1 flex-col p-menu-pad">{children(true)}</div>
        </ResponsiveDialog>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      {/* The generated PopoverTrigger would replace the trigger's own slot, which `index.css` styles. */}
      <PopoverPrimitive.Trigger asChild>{trigger}</PopoverPrimitive.Trigger>
      <PopoverContent
        data-slot={slot}
        align="start"
        onOpenAutoFocus={touch ? (event) => event.preventDefault() : undefined}
        collisionPadding={pageGutter()}
        className={cn(
          "w-[clamp(var(--spacing-picker-menu),var(--radix-popover-trigger-width),var(--spacing-picker-menu-max))] max-w-(--radix-popover-content-available-width) max-h-(--radix-popover-content-available-height) gap-0 rounded-menu p-menu-pad ring-0",
          className,
        )}
      >
        {children(false)}
      </PopoverContent>
    </Popover>
  );
}

// Radix takes the gap kept from the screen's edge in pixels, so it is read from the page's own padding.
export function pageGutter(): number {
  const root = getComputedStyle(document.documentElement);
  return (parseFloat(root.getPropertyValue("--spacing-page")) || 0) * (parseFloat(root.fontSize) || 0);
}
