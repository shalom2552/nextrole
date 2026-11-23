import { Popover as PopoverPrimitive, Slot } from "radix-ui";
import { type CSSProperties, createContext, type KeyboardEvent, type ReactElement, type ReactNode, type Ref, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { canHover } from "@/lib/can-hover";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent } from "@/components/ui/popover";
import { useBelow } from "../../hooks/use-below";
import { useBackCloses } from "../history-layers";
import { pageGutter } from "../page-gutter";
import { motionIsReduced } from "../../settings/motion";
import { keepForToast, ResponsiveDialog, useDialogStack } from "../ResponsiveDialog";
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
  turn: (change: () => void) => void;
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
  const pressedInside = useOutsidePressOnlyCloses(open && !sheet, () => onOpenChange(false));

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
          if (touch || !(event.currentTarget instanceof HTMLElement)) return;
          if (canHover()) focusList(event.currentTarget);
          else event.currentTarget.focus();
        }}
        onPointerDownCapture={pressedInside}
        onInteractOutside={keepForToast}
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
          "w-[clamp(var(--spacing-picker-menu),var(--radix-popover-trigger-width),var(--spacing-picker-menu-max))] max-w-(--radix-popover-content-available-width) max-h-[min(var(--menu-room,var(--radix-popover-content-available-height)),var(--spacing-menu-cap))] gap-0 rounded-menu p-menu-pad ring-0",
          className,
        )}
      >
        <SheetPagesContext.Provider value={null}>
          <UncappedLists value={false}>{children(false)}</UncappedLists>
        </SheetPagesContext.Provider>
      </PopoverContent>
    </Popover>
  );
}

type PickerSheetProps = Pick<PickerSurfaceProps, "open" | "onOpenChange" | "title" | "trigger" | "slot"> & { children: ReactNode };

function PickerSheet({ open, onOpenChange, title, trigger, slot, children }: PickerSheetProps) {
  const [page, show] = useState<SheetPage | null>(null);
  const [end, setEnd] = useState<HTMLElement | null>(null);
  const [body, setBody] = useState<HTMLDivElement | null>(null);
  const turn = usePageHeights(body);
  const pages = useMemo(() => ({ show, turn, end }), [turn, end]);

  return (
    <>
      <Slot.Root onClick={() => onOpenChange(true)}>{trigger}</Slot.Root>
      <ResponsiveDialog
        open={open}
        onOpenChange={onOpenChange}
        title={page?.title ?? title}
        onBack={page?.back}
        headEnd={<div ref={setEnd} className="-me-button-x ml-auto flex shrink-0 items-center" />}
        autoFocus={false}
      >
        <SheetPagesContext.Provider value={pages}>
          <SheetBody ref={setBody} slot={slot}>
            {children}
          </SheetBody>
        </SheetPagesContext.Provider>
      </ResponsiveDialog>
    </>
  );
}

interface Heights {
  floor: number;
  moving: Animation | null;
}

function hold(sheet: HTMLElement, heights: Heights) {
  heights.floor = Math.max(heights.floor, sheet.getBoundingClientRect().height);
  sheet.style.minHeight = `min(${heights.floor}px, var(--spacing-drawer-height))`;
}

function usePageHeights(body: HTMLElement | null) {
  const heights = useRef<Heights>({ floor: 0, moving: null });
  const sheet = body?.closest<HTMLElement>("[role=dialog]") ?? null;

  useEffect(() => {
    if (!sheet || typeof ResizeObserver === "undefined") return;
    const held = heights.current;
    held.floor = 0;
    const observer = new ResizeObserver(() => {
      if (!held.moving) hold(sheet, held);
    });
    observer.observe(sheet);
    return () => observer.disconnect();
  }, [sheet]);

  return useCallback(
    (change: () => void) => {
      if (!sheet) return change();
      const held = heights.current;
      const from = sheet.getBoundingClientRect().height;
      held.moving?.cancel();
      held.moving = null;
      held.floor = 0;
      sheet.style.minHeight = "";
      flushSync(change);
      const to = sheet.getBoundingClientRect().height;
      if (Math.abs(to - from) < 1 || motionIsReduced()) return hold(sheet, held);
      const root = getComputedStyle(document.documentElement);
      const moving = sheet.animate({ height: [`${from}px`, `${to}px`] }, { duration: parseFloat(root.getPropertyValue("--duration-surface")) || 0, easing: root.getPropertyValue("--ease-sheet") || "ease-out" });
      held.moving = moving;
      moving.onfinish = () => {
        if (held.moving !== moving) return;
        held.moving = null;
        hold(sheet, held);
      };
    },
    [sheet],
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

function useOutsidePressOnlyCloses(open: boolean, close: () => void) {
  const outside = useRef(false);
  const closes = useRef(close);
  closes.current = close;

  useEffect(() => {
    if (!open) return;
    const start = (event: Event) => {
      outside.current = event.type === "pointerdown" && !(event.target instanceof Element && event.target.closest("[data-sonner-toast]"));
    };
    const swallow = (event: MouseEvent) => {
      if (!outside.current) return;
      outside.current = false;
      event.preventDefault();
      event.stopPropagation();
      closes.current();
    };
    window.addEventListener("pointerdown", start, true);
    window.addEventListener("keydown", start, true);
    window.addEventListener("click", swallow, true);
    return () => {
      window.removeEventListener("pointerdown", start, true);
      window.removeEventListener("keydown", start, true);
      window.removeEventListener("click", swallow, true);
    };
  }, [open]);

  return useCallback(() => {
    outside.current = false;
  }, []);
}

const popoverOffset = 4;

function belowRoom(trigger: HTMLElement | null): CSSProperties | undefined {
  if (!trigger) return undefined;
  const root = getComputedStyle(document.documentElement);
  const rem = parseFloat(root.fontSize) || 0;
  const room = window.innerHeight - trigger.getBoundingClientRect().bottom - popoverOffset - pageGutter();
  const least = (parseFloat(root.getPropertyValue("--spacing-picker-room")) || 0) * rem;
  return room >= least ? ({ "--menu-room": `${room}px` } as CSSProperties) : undefined;
}
