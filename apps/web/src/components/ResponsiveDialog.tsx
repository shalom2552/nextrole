import { ArrowLeftIcon } from "lucide-react";
import { createContext, type ReactNode, useCallback, useContext, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { useBelow } from "../hooks/use-below";
import { DiscardChangesDialog } from "./DiscardChangesDialog";
import { UnsavedChangesGuard } from "./UnsavedChangesGuard";

export interface DialogViewContent {
  title: string;
  // Usually a `DialogViewBody`.
  content: ReactNode;
}

interface DialogStack {
  // Shows a view on top of the current one; the ones below stay mounted, with their drafts.
  push: (view: DialogViewContent) => void;
}

interface DialogView {
  // Reports a form in this view as having unsaved edits (several forms per view are keyed apart).
  markDirty: (key: string, dirty: boolean) => void;
  // Leaves this view, asking first when it has unsaved edits: back to the view below, or out of the dialog.
  cancel: () => void;
  // Leaves this view without asking, once its edits are saved.
  close: () => void;
}

const StackContext = createContext<DialogStack | null>(null);
const ViewContext = createContext<DialogView | null>(null);

// The dialog this is rendered in, to push a view onto; null outside a dialog.
export function useDialogStack(): DialogStack | null {
  return useContext(StackContext);
}

// The view this is rendered in.
export function useDialogView(): DialogView {
  const view = useContext(ViewContext);
  if (!view) throw new Error("useDialogView must be used inside a ResponsiveDialog");
  return view;
}

// A view's layout: the body scrolls; the footer (the view's buttons) stays visible under it.
export function DialogViewBody({ footer, children }: { footer?: ReactNode; children: ReactNode }) {
  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-dialog-x py-dialog-y">{children}</div>
      {footer && <div className="flex shrink-0 justify-end gap-dialog-buttons border-t px-dialog-foot-x py-dialog-foot-y">{footer}</div>}
    </>
  );
}

interface ResponsiveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  // The first view's content, usually a `DialogViewBody`.
  children: ReactNode;
}

interface StackedView extends DialogViewContent {
  id: number;
}

type Leaving = "back" | "out";

const rootId = 0;

// Every dialog that is not a confirmation: a modal near the top from `md`, a bottom drawer below it, with a fixed header.
// Each opening starts fresh: closing unmounts every view, so drafts kept in them start empty next time.
// Views stack: the header gets a back arrow and the top view's title. Dismissing (Escape, the overlay, a drag down)
// goes back one view, and from the first closes. Unsaved edits in what would go ask first.
export function ResponsiveDialog({ open, onOpenChange, title, children }: ResponsiveDialogProps) {
  const mobile = useBelow("md");
  const [pushed, setPushed] = useState<StackedView[]>([]);
  const [dirty, setDirty] = useState<ReadonlyMap<number, ReadonlySet<string>>>(new Map());
  const [leaving, setLeaving] = useState<Leaving | null>(null);
  const nextId = useRef(rootId + 1);
  const [wasOpen, setWasOpen] = useState(open);

  // A dialog opens on its first view.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (!open) {
      setPushed([]);
      setDirty(new Map());
    }
  }

  const views: StackedView[] = [{ id: rootId, title, content: children }, ...pushed];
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

  const stack = useMemo<DialogStack>(
    () => ({
      push: (view) => {
        const id = nextId.current;
        nextId.current += 1;
        setPushed((current) => [...current, { ...view, id }]);
      },
    }),
    [],
  );

  function leave(kind: Leaving) {
    if (kind === "out") return onOpenChange(false);
    setDirty((current) => {
      const next = new Map(current);
      next.delete(top.id);
      return next;
    });
    setPushed((current) => current.slice(0, -1));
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

  const header = (
    <div className="flex items-center gap-buttons">
      {pushed.length > 0 && (
        <Button ref={focusOnMount} variant="ghost" size="icon-sm" aria-label="Back" onClick={() => request("back")}>
          <ArrowLeftIcon />
        </Button>
      )}
      {mobile ? <DrawerTitle className="text-dialog-title">{top.title}</DrawerTitle> : <DialogTitle className="text-dialog-title">{top.title}</DialogTitle>}
    </div>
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
      {mobile ? (
        // The keyboard resizes the page (`interactive-widget` in index.html), so the drawer needs no repositioning of its own.
        <Drawer open={open} onOpenChange={dismiss} repositionInputs={false}>
          <DrawerContent aria-describedby={undefined} className="max-h-drawer-height pb-safe-bottom data-[vaul-drawer-direction=bottom]:rounded-t-sheet data-[vaul-drawer-direction=bottom]:border-t-0" onEscapeKeyDown={leaveEscapeToField}>
            <DrawerHeader className="h-dialog-head shrink-0 justify-center border-b px-dialog-x py-0 text-left">
              {header}
            </DrawerHeader>
            {content}
          </DrawerContent>
        </Drawer>
      ) : (
        <Dialog open={open} onOpenChange={dismiss}>
          <DialogContent
            aria-describedby={undefined}
            className="flex max-h-dialog-height flex-col gap-0 overflow-hidden p-0 sm:max-w-dialog"
            onEscapeKeyDown={leaveEscapeToField}
          >
            <DialogHeader className="h-dialog-head shrink-0 justify-center border-b pl-dialog-x pr-dialog-close">
              {header}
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
      <UnsavedChangesGuard when={open && anyDirty} />
    </>
  );
}

// Escape in a field holding a draft puts the field back (`InlineField`) instead of dismissing the view.
function leaveEscapeToField(event: KeyboardEvent) {
  if (event.target instanceof Element && event.target.closest("[data-editing]")) event.preventDefault();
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
