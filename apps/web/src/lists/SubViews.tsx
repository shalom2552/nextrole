import { copy } from "@nextrole/shared";
import { ArrowLeftIcon } from "lucide-react";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { IconButton } from "../components/IconButton";
import { useBackCloses } from "../components/history-layers";
import { MenuRule, UncappedLists } from "../components/picker/PickerMenu";
import { pickerStart } from "../components/picker/PickerSurface";

interface SubViewHeaderProps {
  title: string;
  onBack?: () => void;
  action?: ReactNode;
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

const pageScrollers = (page: HTMLElement | null) => [...(page?.querySelectorAll<HTMLElement>("[data-menu-scroll]") ?? [])];

const viewStart = `${pickerStart}, [data-slot="line-input"]`;

export const subViewRow = (id: string) => ({ "data-sub-view-row": id });

interface SubViewsProps<Id extends string> {
  touch: boolean;
  list: (open: (id: Id) => void) => ReactNode;
  children: (id: Id, back: () => void) => ReactNode;
  returnTo?: string;
  onBack?: (id: Id) => void;
}

export function SubViews<Id extends string>({ touch, list, children, returnTo, onBack }: SubViewsProps<Id>) {
  const [open, setOpen] = useState<Id | null>(null);
  const listRoot = useRef<HTMLDivElement>(null);
  const viewRoot = useRef<HTMLDivElement>(null);
  const left = useRef<Id | null>(null);
  const scrolled = useRef<number[]>([]);
  const view = open === null ? null : children(open, back);
  const shown = view !== null && view !== undefined && view !== false;

  useLayoutEffect(() => {
    if (open !== null) {
      const root = viewRoot.current;
      const start = touch ? null : root?.querySelector<HTMLElement>(viewStart);
      (start ?? root?.querySelector<HTMLElement>("[data-sub-view-back]"))?.focus();
      return;
    }
    const from = left.current;
    left.current = null;
    if (from === null) return;
    const scrollers = pageScrollers(listRoot.current);
    scrolled.current.forEach((top, at) => {
      const scroller = scrollers[at];
      if (scroller) scroller.scrollTop = top;
    });
    listRoot.current?.querySelector<HTMLElement>(returnTo ?? `[data-sub-view-row="${CSS.escape(from)}"]`)?.focus();
  }, [open, touch, returnTo]);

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
  useBackCloses(touch && shown ? 1 : 0, () => backRef.current());

  function openView(id: Id) {
    scrolled.current = pageScrollers(listRoot.current).map((scroller) => scroller.scrollTop);
    setOpen(id);
  }

  return (
    <UncappedLists value>
      <div ref={listRoot} hidden={shown} className="flex min-h-0 flex-1 flex-col">
        {list(openView)}
      </div>
      {shown && (
        <div ref={viewRoot} className="flex min-h-0 flex-1 flex-col">
          {view}
        </div>
      )}
    </UncappedLists>
  );
}
