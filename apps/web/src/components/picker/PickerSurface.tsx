import { Popover as PopoverPrimitive, Slot } from "radix-ui";
import { type CSSProperties, type KeyboardEvent, type ReactElement, type ReactNode, useRef } from "react";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent } from "@/components/ui/popover";
import { useBelow } from "../../hooks/use-below";
import { useBackCloses } from "../history-layers";
import { ResponsiveDialog, useDialogStack } from "../ResponsiveDialog";
import { sheetLists, sheetRules } from "./PickerMenu";

export function usePickerSheet() {
  const stack = useDialogStack();
  const touch = useBelow("md");
  return { touch, sheet: touch && !stack };
}

interface PickerSurfaceProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  trigger: ReactElement;
  slot: string;
  align?: "start" | "end";
  className?: string;
  children: (inSheet: boolean) => ReactNode;
}

export function PickerSurface({ open, onOpenChange, title, trigger, slot, align = "start", className, children }: PickerSurfaceProps) {
  const { sheet, touch } = usePickerSheet();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const tabbedOn = useRef(false);
  useBackCloses(open && !sheet ? 1 : 0, () => onOpenChange(false));

  if (sheet) {
    return (
      <>
        <Slot.Root onClick={() => onOpenChange(true)}>{trigger}</Slot.Root>
        <ResponsiveDialog open={open} onOpenChange={onOpenChange} title={title} autoFocus={false}>
          <div data-slot={slot} className={cn("flex min-h-0 flex-1 flex-col overflow-y-auto px-display-x pt-menu-pad pb-dialog-y [--picker-x:var(--spacing-display-x)]", sheetRules, sheetLists)}>
            {children(true)}
          </div>
        </ResponsiveDialog>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverPrimitive.Trigger ref={triggerRef} asChild>
        {trigger}
      </PopoverPrimitive.Trigger>
      <PopoverContent
        data-slot={slot}
        aria-label={title}
        align={align}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          if (!touch && event.currentTarget instanceof HTMLElement) focusList(event.currentTarget);
        }}
        onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
          if (event.key !== "Tab" || event.defaultPrevented || !leavesBy(event.currentTarget, event.shiftKey)) return;
          event.preventDefault();
          tabbedOn.current = !event.shiftKey;
          onOpenChange(false);
        }}
        onCloseAutoFocus={(event) => {
          if (!tabbedOn.current) return;
          tabbedOn.current = false;
          const next = triggerRef.current && tabStops(document.body).find((stop) => follows(triggerRef.current as Node, stop));
          if (!next) return;
          event.preventDefault();
          next.focus();
        }}
        collisionPadding={pageGutter()}
        style={belowRoom(open ? triggerRef.current : null)}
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

const tabStop = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]';

export function tabStops(within: Element): HTMLElement[] {
  return [...within.querySelectorAll<HTMLElement>(tabStop)].filter((stop) => stop.tabIndex >= 0 && stop.checkVisibility?.() !== false);
}

export const follows = (from: Node, node: Node) => (from.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

function leavesBy(content: HTMLElement, back: boolean): boolean {
  const from = document.activeElement;
  if (!from) return false;
  return !tabStops(content).some((stop) => !stop.contains(from) && (back ? follows(stop, from) : follows(from, stop)));
}

export const pickerStart = "[cmdk-input], input:not([tabindex='-1']), [cmdk-list]";

function focusList(content: HTMLElement) {
  (content.querySelector<HTMLElement>(pickerStart) ?? content).focus();
}

const popoverOffset = 4;

function belowRoom(trigger: HTMLElement | null): CSSProperties | undefined {
  if (!trigger) return undefined;
  const root = getComputedStyle(document.documentElement);
  const rem = parseFloat(root.fontSize) || 0;
  const room = window.innerHeight - trigger.getBoundingClientRect().bottom - popoverOffset - pageGutter();
  const least = (parseFloat(root.getPropertyValue("--spacing-picker-room")) || 0) * rem;
  return room >= least ? { maxHeight: `min(var(--radix-popover-content-available-height), ${room}px)` } : undefined;
}

export function pageGutter(): number {
  const root = getComputedStyle(document.documentElement);
  return (parseFloat(root.getPropertyValue("--spacing-edge")) || 0) * (parseFloat(root.fontSize) || 0);
}
