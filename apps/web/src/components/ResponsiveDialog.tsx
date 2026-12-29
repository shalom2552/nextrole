import { copy } from "@nextrole/shared";
import { ArrowLeftIcon, XIcon } from "lucide-react";
import { createPortal, flushSync } from "react-dom";
import { type AnyRouter, type RouterHistory, useRouter } from "@tanstack/react-router";
import { createContext, type ReactNode, type Ref, useCallback, useContext, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { TooltipProvider } from "@/components/ui/tooltip";
import { focusLost } from "@/lib/focus-lost";
import { cn } from "@/lib/utils";
import { useLast } from "../hooks/use-last";
import { useBelow } from "../hooks/use-below";
import { useExit } from "../hooks/use-exit";
import { DiscardChangesDialog } from "./DiscardChangesDialog";
import { layersAt, useBackCloses } from "./history-layers";
import { TopLayer, useNestedLayer } from "./nested-layer";
import { IconButton } from "./IconButton";
import { slideHeight } from "./height-motion";
import { type Turn, type Unlock, useHeldSheetHeight } from "./held-height";
import { durationOf } from "../settings/motion";
import { focusFirst, openedByKey, pressedOpener, useReturnFocus } from "./return-focus";
import { ActionRow, SectionDescription, useDockFrom, useSidePanelSlot } from "./page-parts";
import { useUnsavedDraft } from "./UnsavedChangesGuard";
import { useMarkSheetOpen } from "./open-sheets";

interface DialogViewContent {
  title: string;
  description?: string;
  heading?: ReactNode;
  titleIcon?: ReactNode;
  label?: string;
  content: ReactNode;
  step?: true;
}

interface DialogStack {
  push: (view: DialogViewContent) => void;
}

interface DialogView {
  markDirty: (key: string, dirty: boolean) => void;
  cancel: () => void;
  close: () => void;
}

const StackContext = createContext<DialogStack | null>(null);
const ViewContext = createContext<DialogView | null>(null);
const TurnContext = createContext<Turn>((change) => change());
const UnlockContext = createContext<Unlock | null>(null);

export function useSheetTurn(): Turn {
  return useContext(TurnContext);
}

export function useSheetFlexible(active: boolean) {
  const unlock = useContext(UnlockContext);
  useLayoutEffect(() => (active ? unlock?.() : undefined), [active, unlock]);
}

export function useHeldWhileDocked<T>(value: T | undefined): T | undefined {
  const slot = useSidePanelSlot();
  const [shown, setShown] = useState(false);
  const last = useLast(value);
  useEffect(() => {
    if (!slot) return;
    const update = () => setShown(slot.childElementCount > 0);
    update();
    const observer = new MutationObserver(update);
    observer.observe(slot, { childList: true });
    return () => observer.disconnect();
  }, [slot]);
  return shown ? last : value;
}

export function useDialogStack(): DialogStack | null {
  const stack = useContext(StackContext);
  return useNestedLayer() ? null : stack;
}

export function useDialogView(): DialogView {
  const view = useContext(ViewContext);
  if (!view) throw new Error("useDialogView must be used inside a ResponsiveDialog");
  return view;
}

export function useDialogDraft(dirty: boolean) {
  const view = useDialogView();
  useEffect(() => view.markDirty("draft", dirty), [view, dirty]);
}

export function DialogViewBody({ footer, note, children }: { footer?: ReactNode; note?: ReactNode; children: ReactNode }) {
  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-dialog-x py-dialog-y">{children}</div>
      {(footer || note) && (
        <ActionRow data-fill-row="" className="shrink-0 justify-end border-t px-dialog-x py-dialog-foot-y">
          {note && <div className="mr-auto min-w-0">{note}</div>}
          {footer}
        </ActionRow>
      )}
    </>
  );
}

export interface DialogDraft {
  unsaved: boolean;
  save: () => boolean;
  discard: () => void;
  sending: boolean;
  sent: () => Promise<boolean>;
}

export interface DialogHandle {
  leave: (go: () => void) => void;
}

interface ResponsiveDialogProps {
  ref?: Ref<DialogHandle>;
  draft?: DialogDraft;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  heading?: ReactNode;
  label?: string;
  side?: boolean;
  wide?: boolean;
  tall?: boolean;
  routed?: boolean;
  autoFocus?: boolean;
  titleIcon?: ReactNode;
  onBack?: (() => void) | undefined;
  headEnd?: ReactNode;
  afterClose?: () => void;
  bare?: boolean;
  backToField?: boolean;
  focusFirstOnPhone?: boolean;
  children: ReactNode;
}

interface StackedView extends DialogViewContent {
  id: number;
  opener: HTMLElement[];
}

type Leaving = "back" | "out";

interface Leave {
  kind: Leaving;
  go: () => void;
}

const rootId = 0;

export function ResponsiveDialog({
  ref,
  draft,
  open,
  onOpenChange,
  title,
  description,
  heading,
  label,
  side = false,
  wide = false,
  tall = false,
  routed = false,
  autoFocus = true,
  titleIcon,
  onBack,
  headEnd,
  afterClose,
  bare = false,
  backToField = false,
  focusFirstOnPhone = false,
  children,
}: ResponsiveDialogProps) {
  const mobile = useBelow("md");
  const narrow = useBelow(useDockFrom());
  const slot = useSidePanelSlot();
  const dock = side && !narrow ? slot : null;
  const titleId = useId();
  const descriptionId = useId();
  const [pushed, setPushed] = useState<StackedView[]>([]);
  const [dirty, setDirty] = useState<ReadonlyMap<number, ReadonlySet<string>>>(new Map());
  const [leaving, setLeaving] = useState<Leave | null>(null);
  const nextId = useRef(rootId + 1);
  const [wasOpen, setWasOpen] = useState(open);
  const focus = useReturnFocus(open);
  const exit = useExit(open || null);
  const contentNode = exit.node;
  const exitRef = exit.props.ref;
  const [surface, setSurface] = useState<HTMLElement | null>(null);
  const contentRef = useCallback(
    (node: HTMLElement | null) => {
      exitRef(node);
      setSurface(node);
      focus.ref(node);
    },
    [exitRef, focus.ref],
  );
  const sheet = open && mobile && !dock ? surface : null;
  const desktopDialog = open && !mobile && !dock && !tall ? surface : null;
  useMarkSheetOpen(open && mobile && !dock);
  const { turn, unlock } = useHeldSheetHeight(sheet);
  const turnView = useCallback<Turn>(
    (change) => {
      if (sheet) turn(change);
      else if (desktopDialog) slideHeight(desktopDialog, change);
      else change();
    },
    [sheet, desktopDialog, turn],
  );
  const onCloseAutoFocus = (event: Event) => {
    event.preventDefault();
    if (open) return;
    focus.restore(backToField);
    afterClose?.();
  };

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setPushed([]);
      setDirty(new Map());
    }
  }

  const views: StackedView[] = [{ id: rootId, title, description, heading, titleIcon, label, content: children, opener: [] }, ...pushed];
  const top = views.at(-1) as StackedView;
  const isDirty = (id: number) => (dirty.get(id)?.size ?? 0) > 0;
  const viewsDirty = views.some((view) => isDirty(view.id));
  const unsaved = open && (viewsDirty || draft?.unsaved === true);
  const saveToLeave = () => !viewsDirty && (!draft?.unsaved || draft.save());

  const markDirty = useCallback((id: number, key: string, value: boolean) => {
    setDirty((current) => {
      const keys = current.get(id) ?? new Set<string>();
      if (keys.has(key) === value) return current;
      const changed = new Set(keys);
      if (value) changed.add(key);
      else changed.delete(key);
      return new Map(current).set(id, changed);
    });
  }, []);

  useUnsavedDraft({ unsaved: () => unsaved || draft?.sending === true, save: async () => saveToLeave() && (!draft || (await draft.sent())), asks: true });

  const stack = useMemo<DialogStack>(
    () => ({
      push: (view) => {
        const id = nextId.current;
        nextId.current += 1;
        const opener = pressedOpener();
        const add = () => setPushed((current) => [...current, { ...view, id, opener }]);
        if (view.step) add();
        else turnView(add);
      },
    }),
    [turnView],
  );

  function leave(kind: Leaving) {
    if (kind === "out") {
      flushSync(() => setDirty(new Map()));
      return onOpenChange(false);
    }
    const pop = () => {
      setDirty((current) => {
        const next = new Map(current);
        next.delete(top.id);
        return next;
      });
      setPushed((current) => current.slice(0, -1));
    };
    if (sheet || desktopDialog) turnView(pop);
    else flushSync(pop);
    focusFirst([...top.opener, contentNode.current]);
  }

  function request(kind: Leaving, go = () => leave(kind)) {
    const free = kind === "back" ? !isDirty(top.id) : saveToLeave();
    if (free) go();
    else setLeaving({ kind, go });
  }

  function discard({ kind, go }: Leave) {
    if (kind === "out") {
      draft?.discard();
      flushSync(() => setDirty(new Map()));
    }
    go();
  }

  useImperativeHandle(ref, () => ({ leave: (go) => request("out", go) }));

  const history: RouterHistory | undefined = (useRouter({ warn: false }) as AnyRouter | undefined)?.history;
  const [held, setHeld] = useState<((stay: boolean) => void) | null>(null);
  const leaveSaved = useRef(saveToLeave);
  leaveSaved.current = saveToLeave;
  const asking = useRef<((stay: boolean) => void) | null>(null);
  useEffect(() => () => asking.current?.(true), []);
  useEffect(() => {
    if (!history || !routed || !unsaved) return;
    return history.block({
      enableBeforeUnload: false,
      blockerFn: ({ currentLocation, nextLocation, action }) => {
        if (action === "PUSH" || action === "REPLACE" || currentLocation.pathname !== nextLocation.pathname || layersAt(nextLocation).length < layersAt(currentLocation).length || leaveSaved.current())
          return false;
        return new Promise<boolean>((resolve) => {
          const answer = (stay: boolean) => {
            asking.current = null;
            resolve(stay);
          };
          asking.current = answer;
          setHeld(() => answer);
        });
      },
    });
  }, [history, routed, unsaved]);

  const actions = useRef({ request, leave, depth: pushed.length });
  actions.current = { request, leave, depth: pushed.length };
  const viewAction = useCallback((how: "cancel" | "close") => {
    const { request, leave, depth } = actions.current;
    const kind = depth > 0 ? "back" : "out";
    if (how === "cancel") request(kind);
    else leave(kind);
  }, []);

  useBackCloses(open ? pushed.length + (routed ? 0 : 1) : 0, () => viewAction("cancel"));

  const area = open ? dock?.parentElement : null;
  useEffect(() => {
    if (!area) return;
    let fromDraft = false;
    function noteField(event: KeyboardEvent) {
      fromDraft = event.target instanceof Element && event.target.closest("[data-editing]") !== null;
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented || fromDraft) return;
      viewAction("cancel");
    }
    area.addEventListener("keydown", noteField, true);
    area.addEventListener("keydown", closeOnEscape);
    return () => {
      area.removeEventListener("keydown", noteField, true);
      area.removeEventListener("keydown", closeOnEscape);
    };
  }, [area, viewAction]);

  useLayoutEffect(() => {
    if (!sheet) return;
    sheet.dataset.entering = "";
    const timer = window.setTimeout(() => delete sheet.dataset.entering, durationOf(getComputedStyle(sheet), "--duration-sheet"));
    return () => {
      window.clearTimeout(timer);
      delete sheet.dataset.entering;
    };
  }, [sheet]);

  useLayoutEffect(() => {
    const active = document.activeElement;
    if (!open && active instanceof HTMLElement && active.closest("[data-editing]") && contentNode.current?.contains(active)) active.blur();
  }, [open, contentNode]);

  const restoreFocus = focus.restore;
  const dockClosed = useRef(afterClose);
  dockClosed.current = afterClose;
  const docked = useRef(false);
  useEffect(() => {
    const wasDocked = docked.current;
    docked.current = open && dock !== null;
    const active = document.activeElement;
    if (open && dock && !wasDocked && openedByKey() && !contentNode.current?.contains(active)) contentNode.current?.focus();
    if (!open && dock && (focusLost(active) || contentNode.current?.contains(active))) restoreFocus();
    if (!open && dock && wasDocked) dockClosed.current?.();
  }, [open, dock, restoreFocus, contentNode]);

  const back = pushed.length > 0 ? () => request("back") : onBack;
  const drawer = mobile && !dock;
  const labelled = top.label !== undefined;
  const header = (
    <div className="flex min-h-control min-w-0 flex-1 items-center gap-buttons">
      {back && (
        <TooltipProvider>
          <IconButton ref={focusOnMount} label={copy.common.back} icon={ArrowLeftIcon} tone="default" size="icon" data-edge="start" onFocus={(event) => event.preventDefault()} onClick={back} />
        </TooltipProvider>
      )}
      <ViewTitle
        id={titleId}
        kind={dock ? "side" : mobile ? "drawer" : "dialog"}
        className={top.heading || labelled ? "sr-only" : cn("min-w-0 text-start text-dialog-title", (onBack || headEnd) && !drawer ? "truncate" : "wrap-break-word")}
      >
        {top.title}
      </ViewTitle>
      {top.heading}
      {labelled && <p className="min-w-0 truncate text-field-label text-faint">{top.label}</p>}
      {top.titleIcon}
      {headEnd && <div className="ms-auto flex shrink-0 items-center gap-buttons">{headEnd}</div>}
    </div>
  );

  const describedBy = top.description ? descriptionId : undefined;
  const described = (row: ReactNode) =>
    top.description ? (
      <>
        <div className={cn("flex shrink-0 items-center justify-between gap-buttons", !drawer && "min-h-dialog-head")}>{row}</div>
        <SectionDescription id={descriptionId} className={cn("text-start", !drawer && "-mt-card-hint")}>
          {top.description}
        </SectionDescription>
      </>
    ) : (
      row
    );

  const content = (
    <StackContext.Provider value={stack}>
      <TopLayer>
        <TurnContext.Provider value={turnView}>
          <UnlockContext.Provider value={unlock}>
            {views.map((view) => (
              <ViewScope key={view.id} id={view.id} markDirty={markDirty} action={viewAction}>
                <div hidden={view !== top} className="flex min-h-0 flex-1 flex-col">
                  {view.content}
                </div>
              </ViewScope>
            ))}
          </UnlockContext.Provider>
        </TurnContext.Provider>
      </TopLayer>
    </StackContext.Provider>
  );

  function dismiss(next: boolean) {
    if (!next) request(pushed.length > 0 && !top.step ? "back" : "out");
  }

  function escapeKeyDown(event: KeyboardEvent) {
    leaveEscapeToField(event);
    if (event.defaultPrevented || !top.step) return;
    event.preventDefault();
    request("back");
  }

  return (
    <>
      {dock ? (
        exit.value &&
        createPortal(
          <section
            {...exit.props}
            ref={contentRef}
            tabIndex={-1}
            role="dialog"
            data-slot="side-panel"
            aria-labelledby={titleId}
            aria-describedby={describedBy}
            className="flex min-h-0 w-side-panel flex-1 flex-col outline-none"
          >
            {top.description ? (
              <div className="flex shrink-0 flex-col border-b px-dialog-x pb-dialog-y">
                {described(
                  <>
                    {header}
                    <IconButton label={copy.common.close} icon={XIcon} size="icon" data-edge="end" onClick={() => dismiss(false)} />
                  </>,
                )}
              </div>
            ) : (
              <div className={cn("flex shrink-0 items-center justify-between gap-buttons px-dialog-x", labelled ? "pt-panel-head-top" : "h-dialog-head border-b")}>
                {header}
                <IconButton label={copy.common.close} icon={XIcon} size="icon" data-edge="end" onClick={() => dismiss(false)} />
              </div>
            )}
            {content}
          </section>,
          dock,
        )
      ) : mobile ? (
        <Drawer open={open} onOpenChange={dismiss} closeThreshold={1 / 8} scrollLockTimeout={0} repositionInputs={false} autoFocus={focusFirstOnPhone}>
          <DrawerContent
            ref={contentRef}
            aria-describedby={describedBy}
            className="pb-safe-bottom data-[vaul-drawer-direction=bottom]:max-h-drawer-height data-[vaul-drawer-direction=bottom]:rounded-t-sheet data-[vaul-drawer-direction=bottom]:border-t-0"
            onEscapeKeyDown={escapeKeyDown}
            onInteractOutside={keepForToast}
            onOpenAutoFocus={autoFocus && focusFirstOnPhone ? undefined : focusDialog}
            onCloseAutoFocus={onCloseAutoFocus}
          >
            <DrawerHeader className={cn("shrink-0 px-dialog-x pt-0 text-start", top.description ? "gap-0 pb-dialog-y" : "pb-grabber-bottom", !labelled && "border-b")}>
              {described(header)}
            </DrawerHeader>
            {content}
          </DrawerContent>
        </Drawer>
      ) : (
        <Dialog open={open} onOpenChange={dismiss}>
          <DialogContent
            ref={contentRef}
            aria-describedby={describedBy}
            className={cn("flex max-h-dialog-height flex-col gap-0 overflow-hidden p-0", wide ? "sm:max-w-dialog-wide" : "sm:max-w-dialog", tall && "h-dialog-tall")}
            onEscapeKeyDown={escapeKeyDown}
            onInteractOutside={keepForToast}
            onOpenAutoFocus={autoFocus ? undefined : focusDialog}
            onCloseAutoFocus={onCloseAutoFocus}
            showCloseButton={!bare}
          >
            {bare ? (
              <DialogTitle className="sr-only">{top.title}</DialogTitle>
            ) : (
              <DialogHeader className={cn("shrink-0 pl-dialog-x pr-dialog-close", top.description ? "gap-0 pb-dialog-y" : "h-dialog-head justify-center", !labelled && "border-b")}>
                {described(header)}
              </DialogHeader>
            )}
            {content}
          </DialogContent>
        </Dialog>
      )}
      <DiscardChangesDialog
        open={leaving !== null || held !== null}
        onKeepEditing={() => {
          setLeaving(null);
          setHeld(null);
          held?.(true);
        }}
        onDiscard={() => {
          setLeaving(null);
          setHeld(null);
          if (leaving) discard(leaving);
          else if (held) discard({ kind: "out", go: () => held(false) });
        }}
      />
    </>
  );
}

function leaveEscapeToField(event: KeyboardEvent) {
  if (event.target instanceof Element && event.target.closest("[data-editing]")) event.preventDefault();
}

const pressedAt = (event: Event) => (event as CustomEvent<{ originalEvent?: Event }>).detail?.originalEvent?.target ?? event.target;

export function pressedOn(event: Event, element: Element | null | undefined): boolean {
  const target = pressedAt(event);
  return target instanceof Node && element?.contains(target) === true;
}

export function keepForToast(event: Event) {
  const target = pressedAt(event);
  if (target instanceof Element && target.closest("[data-sonner-toast]")) event.preventDefault();
}

function focusDialog(event: Event) {
  event.preventDefault();
  if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus();
}

function ViewTitle({ id, kind, className, children }: { id: string; kind: "side" | "drawer" | "dialog"; className: string; children: ReactNode }) {
  if (kind === "drawer") return <DrawerTitle className={className}>{children}</DrawerTitle>;
  if (kind === "dialog") return <DialogTitle className={className}>{children}</DialogTitle>;
  return (
    <h2 id={id} className={className}>
      {children}
    </h2>
  );
}

const focusOnMount = (button: HTMLButtonElement | null) => button?.focus();

interface ViewScopeProps {
  id: number;
  markDirty: (id: number, key: string, dirty: boolean) => void;
  action: (how: "cancel" | "close") => void;
  children: ReactNode;
}

function ViewScope({ id, markDirty, action, children }: ViewScopeProps) {
  const view = useMemo<DialogView>(() => ({ markDirty: (key, value) => markDirty(id, key, value), cancel: () => action("cancel"), close: () => action("close") }), [id, markDirty, action]);
  return <ViewContext.Provider value={view}>{children}</ViewContext.Provider>;
}
