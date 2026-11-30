import { Popover as PopoverPrimitive, Slot } from "radix-ui";
import { type CSSProperties, createContext, type KeyboardEvent, type ReactElement, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { canHover } from "@/lib/can-hover";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent } from "@/components/ui/popover";
import { useBelow } from "../../hooks/use-below";
import { useBackCloses } from "../history-layers";
import { pageGutter } from "../page-gutter";
import { useHeldHeight } from "../held-height";
import { keepForToast, ResponsiveDialog, useDialogStack, useSheetTurn } from "../ResponsiveDialog";
import { InDialog } from "./in-dialog";
import { bleedVar, sheetRules, UncappedLists } from "./PickerMenu";

export function usePickerSheet() {
  const stack = useDialogStack();
  const inDialog = useContext(InDialog);
  const touch = useBelow("md");
  return { touch, sheet: touch && !stack && !inDialog };
}

export type PickerOpener = { trigger: ReactElement; anchor?: never } | { anchor: HTMLElement; trigger?: never };

export interface PickerSurfaceBase {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  shortTitle?: string;
  slot: string;
  align?: "start" | "end";
  className?: string;
  hold?: boolean;
  form?: boolean;
  afterClose?: () => unknown;
  footer?: (inSheet: boolean) => ReactNode;
  children: (inSheet: boolean) => ReactNode;
}

type PickerSurfaceProps = PickerSurfaceBase & PickerOpener;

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

interface SheetBodyProps {
  slot: string;
  form?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}

const sheetPickerX = "[--picker-x:var(--spacing-display-x)]";

const surfaceFoot = cn("flex shrink-0 items-center border-t px-(--bleed) py-dialog-foot-y", bleedVar);

export function SheetBody({ slot, form = false, footer, children }: SheetBodyProps) {
  return (
    <>
      <div
        data-slot={slot}
        className={cn(
          "flex min-h-0 flex-1 flex-col",
          form ? "px-dialog-x py-dialog-y" : cn("px-display-x pt-menu-pad", sheetPickerX, footer ? "pb-menu-pad" : "pb-dialog-y"),
          sheetRules,
        )}
      >
        <UncappedLists value>{children}</UncappedLists>
      </div>
      {footer && <div className={cn(surfaceFoot, sheetPickerX)}>{footer}</div>}
    </>
  );
}

export function PickerSurface({ open, onOpenChange, title, shortTitle, trigger, anchor, slot, align = "start", className, hold = false, form = false, afterClose, footer, children }: PickerSurfaceProps) {
  const { sheet, touch } = usePickerSheet();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const tabbedOn = useRef(false);
  const [content, setContent] = useState<HTMLDivElement | null>(null);
  useHeldHeight(hold && !sheet ? content : null);
  useBackCloses(open && !sheet ? 1 : 0, () => onOpenChange(false));
  const pressedInside = useOutsidePressOnlyCloses(open && !sheet, () => onOpenChange(false));

  if (sheet) {
    const closed = () => {
      if (anchor?.isConnected) anchor.focus({ preventScroll: true });
      afterClose?.();
    };
    return (
      <PickerSheet open={open} onOpenChange={onOpenChange} title={title} shortTitle={shortTitle} trigger={trigger} slot={slot} form={form} afterClose={closed} footer={footer?.(true)}>
        {children(true)}
      </PickerSheet>
    );
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      {anchor === undefined ? (
        <PopoverPrimitive.Trigger ref={triggerRef} asChild>
          {trigger}
        </PopoverPrimitive.Trigger>
      ) : (
        <PopoverPrimitive.Anchor virtualRef={{ current: anchor }} />
      )}
      <PopoverContent
        ref={setContent}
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
          const origin = anchor ?? triggerRef.current;
          if (tabbedOn.current) {
            tabbedOn.current = false;
            const next = origin && tabStops(document.body).find((stop) => follows(origin, stop));
            if (next) {
              event.preventDefault();
              next.focus();
            }
          } else if (anchor) {
            event.preventDefault();
            anchor.focus();
          }
          if (afterClose?.() === true) event.preventDefault();
        }}
        collisionPadding={pageGutter()}
        style={belowRoom(open ? (anchor ?? triggerRef.current) : null)}
        className={cn(
          "w-[clamp(var(--spacing-picker-menu),var(--radix-popover-trigger-width),var(--spacing-picker-menu-max))] max-w-(--radix-popover-content-available-width) max-h-[min(var(--menu-room,var(--radix-popover-content-available-height)),var(--spacing-menu-cap))] gap-0 rounded-menu p-menu-pad ring-0",
          (footer || form) && "p-0",
          form && "w-max",
          className,
        )}
      >
        <SheetPagesContext.Provider value={null}>
          <UncappedLists value={false}>
            {footer || form ? (
              <>
                <div className={cn("flex min-h-0 flex-1 flex-col", form ? "px-dialog-x py-dialog-y" : "p-menu-pad")}>{children(false)}</div>
                {footer && <div className={surfaceFoot}>{footer(false)}</div>}
              </>
            ) : (
              children(false)
            )}
          </UncappedLists>
        </SheetPagesContext.Provider>
      </PopoverContent>
    </Popover>
  );
}

function PickerSheetPages({ show, end, children }: Pick<SheetPages, "show" | "end"> & { children: ReactNode }) {
  const turn = useSheetTurn();
  const pages = useMemo(() => ({ show, turn, end }), [show, turn, end]);
  return <SheetPagesContext.Provider value={pages}>{children}</SheetPagesContext.Provider>;
}

type PickerSheetProps = Pick<PickerSurfaceBase, "open" | "onOpenChange" | "title" | "shortTitle" | "slot" | "form" | "afterClose"> & { trigger: ReactElement | undefined; footer: ReactNode; children: ReactNode };

function PickerSheet({ open, onOpenChange, title, shortTitle, trigger, slot, form, afterClose, footer, children }: PickerSheetProps) {
  const [page, show] = useState<SheetPage | null>(null);
  const [end, setEnd] = useState<HTMLElement | null>(null);

  return (
    <>
      {trigger && <Slot.Root onClick={() => onOpenChange(true)}>{trigger}</Slot.Root>}
      <ResponsiveDialog
        open={open}
        onOpenChange={onOpenChange}
        title={page?.title ?? title}
        heading={!page && shortTitle !== undefined && shortTitle !== title ? <span aria-hidden className="min-w-0 truncate font-heading text-dialog-title text-foreground">{shortTitle}</span> : undefined}
        onBack={page?.back}
        headEnd={<div ref={setEnd} className="ml-auto flex shrink-0 items-center *:data-[variant=ghost]:-me-button-x" />}
        autoFocus={false}
        afterClose={afterClose}
      >
        <PickerSheetPages show={show} end={end}>
          <SheetBody slot={slot} form={form} footer={footer}>
            {children}
          </SheetBody>
        </PickerSheetPages>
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
  (
    content.querySelector<HTMLElement>(pickerStart) ??
    content.querySelector<HTMLElement>("[role=radio][aria-checked=true]") ??
    content.querySelector<HTMLElement>("[role=menu] [role^=menuitem]") ??
    content
  ).focus();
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
