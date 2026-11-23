import { Popover as PopoverPrimitive, Slot } from "radix-ui";
import { type CSSProperties, createContext, type KeyboardEvent, type ReactElement, type ReactNode, type Ref, useCallback, useContext, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent } from "@/components/ui/popover";
import { useBelow } from "../../hooks/use-below";
import { useBackCloses } from "../history-layers";
import { pageGutter } from "../page-gutter";
import { ResponsiveDialog, useDialogStack } from "../ResponsiveDialog";
import { sheetRules, UncappedLists } from "./PickerMenu";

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

interface SheetPage {
  title: string;
  back: (() => void) | undefined;
}

interface SheetPages {
  show: (page: SheetPage | null) => void;
  hold: () => void;
  end: HTMLElement | null;
}

const SheetPagesContext = createContext<SheetPages | null>(null);

export const useSheetPages = () => useContext(SheetPagesContext);

export function SheetBody({ slot, ref, children }: { slot: string; ref?: Ref<HTMLDivElement>; children: ReactNode }) {
  return (
    <div ref={ref} data-slot={slot} className={cn("flex min-h-0 flex-1 flex-col px-display-x pt-menu-pad pb-dialog-y [--picker-x:var(--spacing-display-x)]", sheetRules)}>
      <UncappedLists value>{children}</UncappedLists>
    </div>
  );
}

export function PickerSurface({ open, onOpenChange, title, trigger, slot, align = "start", className, children }: PickerSurfaceProps) {
  const { sheet, touch } = usePickerSheet();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const tabbedOn = useRef(false);
  useBackCloses(open && !sheet ? 1 : 0, () => onOpenChange(false));

  if (sheet) {
    return (
      <PickerSheet open={open} onOpenChange={onOpenChange} title={title} trigger={trigger} slot={slot}>
        {children(true)}
      </PickerSheet>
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
          "w-[clamp(var(--spacing-picker-menu),var(--radix-popover-trigger-width),var(--spacing-picker-menu-max))] max-w-(--radix-popover-content-available-width) max-h-[min(var(--radix-popover-content-available-height),var(--spacing-menu-cap))] gap-0 rounded-menu p-menu-pad ring-0",
          className,
        )}
      >
        {children(false)}
      </PopoverContent>
    </Popover>
  );
}

type PickerSheetProps = Pick<PickerSurfaceProps, "open" | "onOpenChange" | "title" | "trigger" | "slot"> & { children: ReactNode };

function PickerSheet({ open, onOpenChange, title, trigger, slot, children }: PickerSheetProps) {
  const [page, show] = useState<SheetPage | null>(null);
  const [end, setEnd] = useState<HTMLElement | null>(null);
  const [held, setHeld] = useState<number>();
  const body = useRef<HTMLDivElement>(null);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setHeld(undefined);
  }
  const hold = useCallback(() => setHeld((current) => current ?? body.current?.closest<HTMLElement>("[role=dialog]")?.offsetHeight), []);
  const pages = useMemo(() => ({ show, hold, end }), [hold, end]);

  return (
    <>
      <Slot.Root onClick={() => onOpenChange(true)}>{trigger}</Slot.Root>
      <ResponsiveDialog
        open={open}
        onOpenChange={onOpenChange}
        title={page?.title ?? title}
        onBack={page?.back}
        headEnd={<div ref={setEnd} className="-me-button-x ml-auto flex shrink-0 items-center" />}
        height={held}
        autoFocus={false}
      >
        <SheetPagesContext.Provider value={pages}>
          <SheetBody ref={body} slot={slot}>
            {children}
          </SheetBody>
        </SheetPagesContext.Provider>
      </ResponsiveDialog>
    </>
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
  return room >= least ? { maxHeight: `min(var(--radix-popover-content-available-height), var(--spacing-menu-cap), ${room}px)` } : undefined;
}

