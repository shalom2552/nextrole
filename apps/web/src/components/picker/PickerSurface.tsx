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
  // Inside a dialog the menu stays a popover: a sheet would stack a second overlay on the first.
  return { touch, sheet: touch && !stack };
}

interface PickerSurfaceProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  trigger: ReactElement;
  slot: string;
  // "end" for a trigger at a row's right end, so the popover stays over its card instead of hanging past it.
  align?: "start" | "end";
  className?: string;
  children: (inSheet: boolean) => ReactNode;
}

export function PickerSurface({ open, onOpenChange, title, trigger, slot, align = "start", className, children }: PickerSurfaceProps) {
  const { sheet, touch } = usePickerSheet();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const tabbedOn = useRef(false);
  // The sheet takes its own entry; a popover over a phone's sheet takes one here.
  useBackCloses(open && !sheet ? 1 : 0, () => onOpenChange(false));

  if (sheet) {
    return (
      <>
        <Slot.Root onClick={() => onOpenChange(true)}>{trigger}</Slot.Root>
        <ResponsiveDialog open={open} onOpenChange={onOpenChange} title={title} autoFocus={false}>
          {/* A list inside scrolls on its own; content that does not shrink (the Display panel) scrolls the sheet. */}
          <div data-slot={slot} className={cn("flex min-h-0 flex-1 flex-col overflow-y-auto px-display-x pt-menu-pad pb-dialog-y [--picker-x:var(--spacing-display-x)]", sheetRules, sheetLists)}>
            {children(true)}
          </div>
        </ResponsiveDialog>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      {/* The generated PopoverTrigger would replace the trigger's own slot, which `index.css` styles. */}
      <PopoverPrimitive.Trigger ref={triggerRef} asChild>
        {trigger}
      </PopoverPrimitive.Trigger>
      <PopoverContent
        data-slot={slot}
        aria-label={title}
        align={align}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          // On touch the keyboard stays down until the user taps the search. Else the search or the first input takes
          // focus, or with neither the list, so arrows and Enter work: cmdk's parts are not tabbable, and Radix would
          // focus the box itself.
          if (!touch && event.currentTarget instanceof HTMLElement) focusList(event.currentTarget);
        }}
        // The popover sits at the end of the page, so Tab past either of its ends would land far from the trigger.
        // Leaving it closes it instead, and Shift+Tab goes back to the trigger as Escape does, Tab on past it.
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

// True when the browser's next stop for this Tab lies outside the content: no stop of its own on that side of focus.
// A stop holding focus is skipped: it is a roving group (the segmented control) that steps aside on Shift+Tab.
function leavesBy(content: HTMLElement, back: boolean): boolean {
  const from = document.activeElement;
  if (!from) return false;
  return !tabStops(content).some((stop) => !stop.contains(from) && (back ? follows(stop, from) : follows(from, stop)));
}

// Where a picker's keys start: its search, else its first box (a radio group's hidden input excepted), else its list.
export const pickerStart = "[cmdk-input], input:not([tabindex='-1']), [cmdk-list]";

function focusList(content: HTMLElement) {
  (content.querySelector<HTMLElement>(pickerStart) ?? content).focus();
}

// Radix opens a popover above its trigger whenever its full height does not fit below, even where a picker has ample
// room below and would cover what it is picking for above (a record's Details). With `picker-room` or more below, it stays
// below, capped to that room, its list scrolling; with less it may still go above.
// The generated PopoverContent's own gap to its trigger.
const popoverOffset = 4;

function belowRoom(trigger: HTMLElement | null): CSSProperties | undefined {
  if (!trigger) return undefined;
  const root = getComputedStyle(document.documentElement);
  const rem = parseFloat(root.fontSize) || 0;
  const room = window.innerHeight - trigger.getBoundingClientRect().bottom - popoverOffset - pageGutter();
  const least = (parseFloat(root.getPropertyValue("--spacing-picker-room")) || 0) * rem;
  return room >= least ? { maxHeight: `min(var(--radix-popover-content-available-height), ${room}px)` } : undefined;
}

// Radix takes the gap kept from the screen's edge in pixels, so it is read from the page's own padding.
export function pageGutter(): number {
  const root = getComputedStyle(document.documentElement);
  return (parseFloat(root.getPropertyValue("--spacing-edge")) || 0) * (parseFloat(root.fontSize) || 0);
}
