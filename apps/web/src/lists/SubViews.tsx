import { copy } from "@nextrole/shared";
import { ArrowLeftIcon } from "lucide-react";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { IconButton } from "../components/IconButton";
import { useBackCloses } from "../components/history-layers";
import { MenuRule } from "../components/picker/PickerMenu";
import { pickerStart } from "../components/picker/PickerSurface";

interface SubViewHeaderProps {
  title: string;
  // Absent where the view is opened on its own (a filter from its chip), with no list to go back to.
  onBack?: () => void;
  action?: ReactNode;
  // In a phone's sheet the view's Back and title stand in for the sheet's own head (`index.css` hides it), as a pushed
  // view does on iOS, so the sheet has one head, not two.
  sheet?: boolean;
}

export function SubViewHeader({ title, onBack, action, sheet = false }: SubViewHeaderProps) {
  return (
    <>
      <div
        data-sub-view-header={sheet ? "sheet" : ""}
        className={cn("flex shrink-0 items-center gap-buttons", sheet && "-mx-display-x -mt-menu-pad mb-menu-pad h-dialog-head border-b px-display-x")}
      >
        {onBack && <IconButton data-sub-view-back="" label={copy.common.back} icon={ArrowLeftIcon} size="icon" onClick={onBack} />}
        <span className={cn("min-w-0 flex-1 truncate", !onBack && "px-picker-item-x", sheet ? "text-dialog-title" : "text-row-title")}>{title}</span>
        {action}
      </div>
      {!sheet && <MenuRule />}
    </>
  );
}

// Spread on the list row that opens a view, so Back lands on it.
export const subViewRow = (id: string) => ({ "data-sub-view-row": id });

interface SubViewsProps<Id extends string> {
  touch: boolean;
  list: (open: (id: Id) => void) => ReactNode;
  // The open view, under a `SubViewHeader` given `back`; null when the id names nothing any more.
  children: (id: Id, back: () => void) => ReactNode;
  // For a list whose rows take no focus (a cmdk list): where Back lands instead of the row, after `onBack` has made
  // the row the active one.
  returnTo?: string;
  onBack?: (id: Id) => void;
  // A view opens at the list's height, scrolling inside it if longer.
  holdHeight?: boolean;
}

// A menu's list with one view opened over it at a time (a field's filter, Sort inside Display). A view opens on its
// first box on a desktop, or on Back on a phone so the keyboard stays down; Back lands where the list was left. The
// list stays mounted while hidden, so its search and scroll survive the visit.
export function SubViews<Id extends string>({ touch, list, children, returnTo, onBack, holdHeight = false }: SubViewsProps<Id>) {
  const [open, setOpen] = useState<Id | null>(null);
  const [height, setHeight] = useState<number>();
  const listRoot = useRef<HTMLDivElement>(null);
  const viewRoot = useRef<HTMLDivElement>(null);
  const left = useRef<Id | null>(null);
  const view = open === null ? null : children(open, back);
  const shown = view !== null && view !== undefined && view !== false;

  useLayoutEffect(() => {
    if (open !== null) {
      const root = viewRoot.current;
      const start = touch ? null : root?.querySelector<HTMLElement>(pickerStart);
      (start ?? root?.querySelector<HTMLElement>("[data-sub-view-back]"))?.focus();
      return;
    }
    const from = left.current;
    left.current = null;
    if (from !== null) listRoot.current?.querySelector<HTMLElement>(returnTo ?? `[data-sub-view-row="${CSS.escape(from)}"]`)?.focus();
  }, [open, touch, returnTo]);

  // Escape goes back one view before it closes the menu or sheet. Radix listens on the document in the capture phase,
  // so only a window listener runs first; it marks the key handled, and Radix then leaves the surface open.
  useEffect(() => {
    if (open === null) return;
    function goBackOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const surface = viewRoot.current?.closest("[role=dialog]");
      if (!(event.target instanceof Node) || !surface?.contains(event.target)) return;
      event.preventDefault();
      backRef.current();
    }
    window.addEventListener("keydown", goBackOnEscape, true);
    return () => window.removeEventListener("keydown", goBackOnEscape, true);
  }, [open]);

  function back() {
    if (open === null) return;
    left.current = open;
    onBack?.(open);
    setOpen(null);
  }
  const backRef = useRef(back);
  backRef.current = back;
  // In a phone's sheet a view is one more step for Back, as a view pushed on the sheet is.
  useBackCloses(touch && shown ? 1 : 0, () => backRef.current());

  function openView(id: Id) {
    if (holdHeight) setHeight(listRoot.current?.offsetHeight);
    setOpen(id);
  }

  return (
    <>
      <div ref={listRoot} hidden={shown} className="flex min-h-0 flex-1 flex-col">
        {list(openView)}
      </div>
      {shown && (
        <div ref={viewRoot} className="flex min-h-0 flex-1 flex-col" style={holdHeight && height ? { flexBasis: height, flexGrow: 0 } : undefined}>
          {view}
        </div>
      )}
    </>
  );
}
