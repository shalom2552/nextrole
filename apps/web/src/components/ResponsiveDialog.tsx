import { copy } from "@nextrole/shared";
import { ArrowLeftIcon, XIcon } from "lucide-react";
import { createPortal, flushSync } from "react-dom";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useBelow } from "../hooks/use-below";
import { ActionRow } from "./Actions";
import { DiscardChangesDialog } from "./DiscardChangesDialog";
import { useBackCloses } from "./history-layers";
import { IconButton } from "./IconButton";
import { focusFirst, pressedOpener, useReturnFocus } from "./return-focus";
import { SectionDescription, useSidePanelSlot } from "./Page";
import { useUnsavedDraft } from "./UnsavedChangesGuard";

interface DialogViewContent {
  title: string;
  description?: string;
  // Shown in place of the title, which then names the view for screen readers only: a title edited in place.
  heading?: ReactNode;
  content: ReactNode;
}

interface DialogStack {
  push: (view: DialogViewContent) => void;
}

interface DialogView {
  // Several forms per view are keyed apart.
  markDirty: (key: string, dirty: boolean) => void;
  cancel: () => void;
  close: () => void;
}

const StackContext = createContext<DialogStack | null>(null);
const ViewContext = createContext<DialogView | null>(null);

// The row a docked panel was opened from stays marked until the panel is gone, its exit included, so the mark does not
// drop while the panel still shows that row's item. Elsewhere it is `value` as is.
export function useHeldWhileDocked<T>(value: T | undefined): T | undefined {
  const slot = useSidePanelSlot();
  const [shown, setShown] = useState(false);
  const [last, setLast] = useState(value);
  if (value !== undefined && value !== last) setLast(value);
  useEffect(() => {
    if (!slot) return;
    const update = () => setShown(slot.childElementCount > 0);
    update();
    const observer = new MutationObserver(update);
    observer.observe(slot, { childList: true });
    return () => observer.disconnect();
  }, [slot]);
  return value ?? (shown ? last : undefined);
}

export function useDialogStack(): DialogStack | null {
  return useContext(StackContext);
}

export function useDialogView(): DialogView {
  const view = useContext(ViewContext);
  if (!view) throw new Error("useDialogView must be used inside a ResponsiveDialog");
  return view;
}

// Marks the view as holding typed text, so leaving it asks before the text is dropped.
export function useDialogDraft(dirty: boolean) {
  const view = useDialogView();
  useEffect(() => view.markDirty("draft", dirty), [view, dirty]);
}

// `note` is footer text before the buttons (a count, a refusal). Header, body and footer share one inset, so the note
// and the last button sit on the body's edges.
export function DialogViewBody({ footer, note, children }: { footer?: ReactNode; note?: ReactNode; children: ReactNode }) {
  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-dialog-x py-dialog-y">{children}</div>
      {(footer || note) && (
        <ActionRow className="shrink-0 justify-end border-t px-dialog-x py-dialog-foot-y">
          {note && <div className="mr-auto min-w-0">{note}</div>}
          {footer}
        </ActionRow>
      )}
    </>
  );
}

interface ResponsiveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  heading?: ReactNode;
  // Docks beside a config page's sections, where the window has the room, instead of covering the page.
  side?: boolean;
  // Opened by its own route, whose history entry Back already steps over; views pushed in it still take one each.
  routed?: boolean;
  // False keeps a phone's keyboard down: nothing inside takes focus on open.
  autoFocus?: boolean;
  // Sits beside the title of the first view only.
  titleIcon?: ReactNode;
  children: ReactNode;
}

interface StackedView extends DialogViewContent {
  id: number;
  // What was pressed to push it, for focus to go back to in the view below.
  opener: HTMLElement[];
}

type Leaving = "back" | "out";

const rootId = 0;

// Each opening starts fresh: closing unmounts every view, so drafts kept in them start empty next time.
export function ResponsiveDialog({ open, onOpenChange, title, description, heading, side = false, routed = false, autoFocus = true, titleIcon, children }: ResponsiveDialogProps) {
  const mobile = useBelow("md");
  const narrow = useBelow("xl");
  const slot = useSidePanelSlot();
  const dock = side && !narrow ? slot : null;
  const titleId = useId();
  const descriptionId = useId();
  const [pushed, setPushed] = useState<StackedView[]>([]);
  const [dirty, setDirty] = useState<ReadonlyMap<number, ReadonlySet<string>>>(new Map());
  const [leaving, setLeaving] = useState<Leaving | null>(null);
  const nextId = useRef(rootId + 1);
  const [wasOpen, setWasOpen] = useState(open);
  const focus = useReturnFocus(open);
  const contentNode = useRef<HTMLElement | null>(null);
  const contentRef = useCallback(
    (node: HTMLElement | null) => {
      contentNode.current = node;
      focus.ref(node);
    },
    [focus.ref],
  );

  // A docked panel stays while its exit plays; a modal's and a drawer's own parts keep theirs.
  const [docked, setDocked] = useState(open);
  if (open && !docked) setDocked(true);

  if (open !== wasOpen) {
    setWasOpen(open);
    if (!open) {
      setPushed([]);
      setDirty(new Map());
    }
  }

  const views: StackedView[] = [{ id: rootId, title, description, heading, content: children, opener: [] }, ...pushed];
  const top = views.at(-1) as StackedView;
  const isDirty = (id: number) => (dirty.get(id)?.size ?? 0) > 0;
  const anyDirty = views.some((view) => isDirty(view.id));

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

  // Leaving the page (a link, Back, closing the tab) with typed text in a view asks first, through the page's guard, so
  // a dialog never stacks a second prompt on it.
  useUnsavedDraft({ unsaved: () => open && anyDirty, save: async () => false });

  const stack = useMemo<DialogStack>(
    () => ({
      push: (view) => {
        const id = nextId.current;
        nextId.current += 1;
        const opener = pressedOpener();
        setPushed((current) => [...current, { ...view, id, opener }]);
      },
    }),
    [],
  );

  function leave(kind: Leaving) {
    if (kind === "out") {
      // A view often navigates right after closing; the edits are dealt with, so the page guard must be down by then.
      flushSync(() => setDirty(new Map()));
      return onOpenChange(false);
    }
    flushSync(() => {
      setDirty((current) => {
        const next = new Map(current);
        next.delete(top.id);
        return next;
      });
      setPushed((current) => current.slice(0, -1));
    });
    // The view gone back from hid the control that had focus: focus goes to what pushed it, else to the dialog.
    focusFirst([...top.opener, contentNode.current]);
  }

  function request(kind: Leaving) {
    const losing = kind === "back" ? isDirty(top.id) : anyDirty;
    if (losing) setLeaving(kind);
    else leave(kind);
  }

  // Views call these through stable handles, so they read the latest state from here.
  const actions = useRef({ request, leave, depth: pushed.length });
  actions.current = { request, leave, depth: pushed.length };
  const viewAction = useCallback((how: "cancel" | "close") => {
    const { request, leave, depth } = actions.current;
    const kind = depth > 0 ? "back" : "out";
    if (how === "cancel") request(kind);
    else leave(kind);
  }, []);

  // On a phone Back goes back one view, then closes the sheet, as the header's Back and dismissing do.
  useBackCloses(open ? pushed.length + (routed ? 0 : 1) : 0, () => viewAction("cancel"));

  // A docked panel closes on Escape from the page beside it too, as a modal would. Popovers opened from either are
  // portaled outside this area and keep their own Escape; a React handler would still get theirs, through the portal.
  const area = open ? dock?.parentElement : null;
  // Whether the field the Escape came from held a draft is read on the way down: the field's own handler clears the
  // draft, and with it `data-editing`, before the key bubbles up here.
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

  // With no exit to play (reduced motion, no CSS) the panel leaves at once.
  useEffect(() => {
    if (!open && docked && !contentNode.current?.getAnimations?.().length) setDocked(false);
  }, [open, docked]);

  // A docked panel is no Radix dialog, so nothing hands focus back when it closes.
  const restoreFocus = focus.restore;
  useEffect(() => {
    // Focus still in the panel is in its exit, which takes no focus.
    const active = document.activeElement;
    if (!open && dock && (active === document.body || contentNode.current?.contains(active))) restoreFocus();
  }, [open, dock, restoreFocus]);

  const header = (
    <div className="flex min-w-0 flex-1 items-center gap-buttons">
      {pushed.length > 0 && (
        // Its own provider, as the dialog may render outside the shell's (`AppShell`). Its tip shows on hover only: focus
        // lands here as a view opens, and an open tip would take the Escape that goes back.
        <TooltipProvider>
          <IconButton
            ref={focusOnMount}
            label={copy.common.back}
            icon={ArrowLeftIcon}
            tone="default"
            size="icon"
            data-edge="start"
            onFocus={(event) => event.preventDefault()}
            onClick={() => request("back")}
          />
        </TooltipProvider>
      )}
      {/* A record's name can outrun two lines, and no hover shows the rest on a phone, so the title wraps in full. */}
      <ViewTitle id={titleId} kind={dock ? "side" : mobile ? "drawer" : "dialog"} className={top.heading ? "sr-only" : "min-w-0 wrap-break-word text-dialog-title"}>
        {top.title}
      </ViewTitle>
      {top.heading}
      {pushed.length === 0 && titleIcon}
    </div>
  );

  const describedBy = top.description ? descriptionId : undefined;
  // With a description the head grows under the title's row, which keeps the head's height so the close button, placed
  // for that height, stays beside the title. The pull up closes the row's room under the title to a section's gap, and
  // `text-left` beats the drawer head's centering.
  const described = (row: ReactNode) =>
    top.description ? (
      <>
        <div className="flex h-dialog-head shrink-0 items-center justify-between gap-buttons">{row}</div>
        <SectionDescription id={descriptionId} className="-mt-card-hint text-left">
          {top.description}
        </SectionDescription>
      </>
    ) : (
      row
    );

  const content = (
    <StackContext.Provider value={stack}>
      {views.map((view) => (
        <ViewScope key={view.id} id={view.id} markDirty={markDirty} action={viewAction}>
          <div hidden={view !== top} className="flex min-h-0 flex-1 flex-col">
            {view.content}
          </div>
        </ViewScope>
      ))}
    </StackContext.Provider>
  );

  function dismiss(next: boolean) {
    if (!next) request(pushed.length > 0 ? "back" : "out");
  }


  return (
    <>
      {dock ? (
        docked &&
        createPortal(
          <section
            ref={contentRef}
            data-slot="side-panel"
            data-state={open ? "open" : "closed"}
            inert={!open}
            aria-labelledby={titleId}
            aria-describedby={describedBy}
            className="flex min-h-0 flex-1 flex-col"
            onAnimationEnd={(event) => {
              if (!open && event.target === event.currentTarget) setDocked(false);
            }}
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
              <div className="flex h-dialog-head shrink-0 items-center justify-between gap-buttons border-b px-dialog-x">
                {header}
                <IconButton label={copy.common.close} icon={XIcon} size="icon" data-edge="end" onClick={() => dismiss(false)} />
              </div>
            )}
            {content}
          </section>,
          dock,
        )
      ) : mobile ? (
        // The keyboard resizes the page (`interactive-widget` in index.html), so the drawer needs no repositioning of its own.
        <Drawer open={open} onOpenChange={dismiss} repositionInputs={false}>
          <DrawerContent ref={contentRef} aria-describedby={describedBy} className="pb-safe-bottom data-[vaul-drawer-direction=bottom]:max-h-drawer-height data-[vaul-drawer-direction=bottom]:rounded-t-sheet data-[vaul-drawer-direction=bottom]:border-t-0" onEscapeKeyDown={leaveEscapeToField} onInteractOutside={keepForToast} onOpenAutoFocus={autoFocus ? undefined : focusDialog} onCloseAutoFocus={focus.onCloseAutoFocus}>
            <DrawerHeader className={top.description ? "shrink-0 gap-0 border-b px-dialog-x pt-0 pb-dialog-y text-left" : "h-dialog-head shrink-0 justify-center border-b px-dialog-x py-0 text-left"}>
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
            className="flex max-h-dialog-height flex-col gap-0 overflow-hidden p-0 sm:max-w-dialog"
            onEscapeKeyDown={leaveEscapeToField}
            onInteractOutside={keepForToast}
            onOpenAutoFocus={autoFocus ? undefined : focusDialog}
            onCloseAutoFocus={focus.onCloseAutoFocus}
          >
            <DialogHeader className={top.description ? "shrink-0 gap-0 border-b pb-dialog-y pl-dialog-x pr-dialog-close" : "h-dialog-head shrink-0 justify-center border-b pl-dialog-x pr-dialog-close"}>
              {described(header)}
            </DialogHeader>
            {content}
          </DialogContent>
        </Dialog>
      )}
      <DiscardChangesDialog
        open={leaving !== null}
        onKeepEditing={() => setLeaving(null)}
        onDiscard={() => {
          if (leaving) leave(leaving);
          setLeaving(null);
        }}
      />
    </>
  );
}

// Escape in a field holding a draft puts the field back (InlineField) instead of dismissing the view.
function leaveEscapeToField(event: KeyboardEvent) {
  if (event.target instanceof Element && event.target.closest("[data-editing]")) event.preventDefault();
}

// Pressing Undo on a toast is outside the sheet but must not dismiss it.
function keepForToast(event: Event) {
  const target = (event as CustomEvent<{ originalEvent?: Event }>).detail?.originalEvent?.target ?? event.target;
  if (target instanceof Element && target.closest("[data-sonner-toast]")) event.preventDefault();
}

// The dialog itself takes focus, so Escape and the focus trap still work.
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
  // Only the top view can act: the ones below are hidden.
  action: (how: "cancel" | "close") => void;
  children: ReactNode;
}

function ViewScope({ id, markDirty, action, children }: ViewScopeProps) {
  const view = useMemo<DialogView>(
    () => ({ markDirty: (key, value) => markDirty(id, key, value), cancel: () => action("cancel"), close: () => action("close") }),
    [id, markDirty, action],
  );
  return <ViewContext.Provider value={view}>{children}</ViewContext.Provider>;
}
