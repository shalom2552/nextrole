import { Popover as PopoverPrimitive, Slot } from "radix-ui";
import { type CSSProperties, createContext, type KeyboardEvent, type ReactElement, type ReactNode, type RefObject, useCallback, useContext, useMemo, useRef, useState } from "react";
import { canHover } from "@/lib/can-hover";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent } from "@/components/ui/popover";
import { useBelow } from "../../hooks/use-below";
import { slideHeight } from "../height-motion";
import { type Turn, useHeldHeight } from "../held-height";
import { useBackCloses } from "../history-layers";
import { pageGutter } from "../page-gutter";
import { NestedLayer, useNestedLayer } from "../nested-layer";
import { keepForToast, pressedOn, ResponsiveDialog, useDialogStack, useDialogView, useSheetTurn } from "../ResponsiveDialog";
import { bleedVar, sheetRules, UncappedLists } from "./PickerMenu";

export function usePickerSheet() {
  const stack = useDialogStack();
  const nested = useNestedLayer();
  const touch = useBelow("md");
  return { touch, sheet: touch && !stack && !nested };
}

export type PickerOpener = { trigger: ReactElement; anchor?: never } | { anchor: HTMLElement; trigger?: never };

export interface PickerSurfaceBase {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  shortTitle?: string;
  slot: string;
  popup?: "menu";
  align?: "start" | "end";
  className?: string;
  hold?: boolean;
  form?: boolean;
  dialogView?: "list" | "form";
  keepOpenOn?: RefObject<HTMLElement | null>;
  onEscape?: () => void;
  onTabOut?: (back: boolean) => void;
  afterClose?: () => unknown;
  footer?: (inSheet: boolean) => ReactNode;
  children: (inSheet: boolean, close: PickerClose) => ReactNode;
}

export type PickerClose = (then?: () => void) => void;

type PickerSurfaceProps = PickerSurfaceBase & PickerOpener;

export const fitMenu = "w-max min-w-picker-menu max-w-[min(var(--radix-popover-content-available-width),var(--spacing-filter-menu))]";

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
const SurfaceTurnContext = createContext<Turn | null>(null);

export const useSheetPages = () => useContext(SheetPagesContext);

export function useSurfaceTurn(): Turn {
  const sheet = useContext(SheetPagesContext);
  const surface = useContext(SurfaceTurnContext);
  const dialog = useSheetTurn();
  return sheet?.turn ?? surface ?? dialog;
}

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
        className={cn("flex min-h-0 flex-1 flex-col", form ? "px-dialog-x py-dialog-y" : cn("px-display-x pt-menu-pad", sheetPickerX, footer ? "pb-menu-pad" : "pb-dialog-y"), sheetRules)}
      >
        <UncappedLists value>{children}</UncappedLists>
      </div>
      {footer && <div className={cn(surfaceFoot, sheetPickerX)}>{footer}</div>}
    </>
  );
}

function PickerView({ slot, form, footer, children }: Pick<PickerSurfaceBase, "slot" | "form" | "footer" | "children">) {
  const view = useDialogView();
  const close: PickerClose = (then) => {
    view.close();
    then?.();
  };
  return (
    <SheetBody slot={slot} form={form} footer={footer?.(true)}>
      {children(true, close)}
    </SheetBody>
  );
}

export function PickerSurface({
  open,
  onOpenChange,
  title,
  shortTitle,
  trigger,
  anchor,
  slot,
  popup,
  align = "start",
  className,
  hold = false,
  form = false,
  dialogView,
  keepOpenOn,
  onEscape,
  onTabOut,
  afterClose,
  footer,
  children,
}: PickerSurfaceProps) {
  const { sheet, touch } = usePickerSheet();
  const nested = useNestedLayer();
  const stack = useDialogStack();
  const pending = useRef<(() => void) | null>(null);
  const close: PickerClose = (then) => {
    pending.current = then ?? null;
    onOpenChange(false);
  };
  const closed = () => {
    const then = pending.current;
    pending.current = null;
    then?.();
    const handled = afterClose?.() === true;
    return then !== null || handled;
  };
  const triggerRef = useRef<HTMLButtonElement>(null);
  const tabbedOn = useRef(false);
  const outside = useRef(false);
  const [content, setContent] = useState<HTMLDivElement | null>(null);
  const [place, setPlace] = useState<Placement & { open: boolean }>(() => (open ? { open: true, ...placement(anchor ?? null) } : { open: false }));
  const origin = open ? (anchor ?? triggerRef.current) : null;
  if (open !== place.open || (origin && !place.side)) {
    if (open) outside.current = false;
    setPlace(open ? { open, ...placement(origin) } : { ...place, open });
  }
  useHeldHeight(hold && !sheet ? content : null);
  useBackCloses(open && !sheet ? 1 : 0, close);
  const popoverTurn = useCallback<Turn>(
    (change) => {
      if (content && !hold) slideHeight(content, change);
      else change();
    },
    [content, hold],
  );

  if (touch && stack && trigger && dialogView) {
    const content = (
      <PickerView slot={slot} form={dialogView === "form"} footer={footer}>
        {children}
      </PickerView>
    );
    return <Slot.Root onClick={() => stack.push({ title, content })}>{trigger}</Slot.Root>;
  }

  if (sheet) {
    const sheetClosed = () => {
      if (anchor?.isConnected) anchor.focus({ preventScroll: true });
      closed();
    };
    return (
      <PickerSheet open={open} onOpenChange={onOpenChange} title={title} shortTitle={shortTitle} trigger={trigger} slot={slot} form={form} afterClose={sheetClosed} footer={footer?.(true)}>
        {children(true, close)}
      </PickerSheet>
    );
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      {anchor === undefined ? (
        <PopoverPrimitive.Trigger ref={triggerRef} asChild aria-haspopup={popup}>
          {trigger}
        </PopoverPrimitive.Trigger>
      ) : (
        <PopoverPrimitive.Anchor virtualRef={{ current: anchor }} />
      )}
      <PopoverContent
        ref={setContent}
        data-slot={slot}
        data-nested-popover={nested || undefined}
        {...(popup ? { role: "none" } : { "aria-label": title })}
        align={align}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          if (touch || !(event.currentTarget instanceof HTMLElement)) return;
          if (canHover()) focusList(event.currentTarget, form);
          else event.currentTarget.focus();
        }}
        onInteractOutside={(event) => {
          keepForToast(event);
          if (pressedOn(event, keepOpenOn?.current)) event.preventDefault();
          const target = event.target;
          if (!nested && target instanceof Element && target.closest("[data-nested-popover]")) event.preventDefault();
          if (!event.defaultPrevented) outside.current = true;
        }}
        onEscapeKeyDown={onEscape}
        onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
          if (event.key !== "Tab" || event.defaultPrevented || !leavesBy(event.currentTarget, event.shiftKey)) return;
          event.preventDefault();
          tabbedOn.current = !event.shiftKey;
          onTabOut?.(event.shiftKey);
          close();
        }}
        onCloseAutoFocus={(event) => {
          const wasOutside = outside.current;
          outside.current = false;
          const origin = anchor ?? triggerRef.current;
          if (closed()) {
            event.preventDefault();
            return;
          }
          if (tabbedOn.current) {
            tabbedOn.current = false;
            const next = origin && tabStops(document.body).find((stop) => follows(origin, stop));
            if (next) {
              event.preventDefault();
              next.focus();
            }
          } else if (wasOutside) {
            event.preventDefault();
          } else if (anchor) {
            event.preventDefault();
            anchor.focus();
          }
        }}
        collisionPadding={pageGutter()}
        side={place.side}
        style={place.style}
        className={cn(
          "w-[clamp(var(--spacing-picker-menu),var(--radix-popover-trigger-width),var(--spacing-picker-menu-max))] max-w-(--radix-popover-content-available-width) max-h-[min(var(--menu-room,var(--radix-popover-content-available-height)),var(--spacing-menu-cap))] gap-0 rounded-menu p-menu-pad ring-0",
          (footer || form) && "p-0",
          form && "w-max",
          className,
        )}
      >
        <SheetPagesContext.Provider value={null}>
          <SurfaceTurnContext.Provider value={popoverTurn}>
            <NestedLayer>
              <UncappedLists value={false}>
                {footer || form ? (
                  <>
                    <div className={cn("flex min-h-0 flex-1 flex-col", form ? "overflow-y-auto px-dialog-x py-dialog-y" : "p-menu-pad")}>{children(false, close)}</div>
                    {footer && <div className={surfaceFoot}>{footer(false)}</div>}
                  </>
                ) : (
                  children(false, close)
                )}
              </UncappedLists>
            </NestedLayer>
          </SurfaceTurnContext.Provider>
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

type PickerSheetProps = Pick<PickerSurfaceBase, "open" | "onOpenChange" | "title" | "shortTitle" | "slot" | "form" | "afterClose"> & {
  trigger: ReactElement | undefined;
  footer: ReactNode;
  children: ReactNode;
};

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
        heading={
          !page && shortTitle !== undefined && shortTitle !== title ? (
            <span aria-hidden className="min-w-0 truncate font-heading text-dialog-title text-foreground">
              {shortTitle}
            </span>
          ) : undefined
        }
        onBack={page?.back}
        headEnd={<div ref={setEnd} className="flex shrink-0 items-center *:data-[variant=ghost]:-me-button-x" />}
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

const tabStop = "a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]";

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

const chosenRadio = "[role=radio][aria-checked=true]";

function focusList(content: HTMLElement, form: boolean) {
  const start = content.querySelector("[data-picker-start]");
  (
    start?.querySelector<HTMLElement>(chosenRadio) ??
    start?.querySelector<HTMLElement>("[role=radio]") ??
    start?.querySelector<HTMLElement>(":is(input, textarea):not([tabindex='-1'])") ??
    content.querySelector<HTMLElement>(pickerStart) ??
    content.querySelector<HTMLElement>(chosenRadio) ??
    content.querySelector<HTMLElement>("[role=menu] [role^=menuitem]") ??
    (form ? tabStops(content)[0] : undefined) ??
    content
  ).focus();
}

const popoverOffset = 4;

interface Placement {
  side?: "top" | "bottom";
  style?: CSSProperties;
}

function placement(trigger: HTMLElement | null): Placement {
  if (!trigger) return {};
  const root = getComputedStyle(document.documentElement);
  const rem = parseFloat(root.fontSize) || 0;
  const box = trigger.getBoundingClientRect();
  const below = window.innerHeight - box.bottom - popoverOffset - pageGutter();
  const above = box.top - popoverOffset - pageGutter();
  const least = (parseFloat(root.getPropertyValue("--spacing-picker-room")) || 0) * rem;
  if (below >= least) return { side: "bottom", style: { "--menu-room": `${below}px` } as CSSProperties };
  return { side: above > below ? "top" : "bottom" };
}
