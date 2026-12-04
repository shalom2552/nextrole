import { copy } from "@nextrole/shared";
import { ArrowLeftIcon, ChevronRightIcon, type LucideIcon } from "lucide-react";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { canHover } from "@/lib/can-hover";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { IconButton } from "../components/IconButton";
import { useBackCloses } from "../components/history-layers";
import { CommandItem } from "@/components/ui/command";
import { MenuRule, pickerItem, pickerRow, UncappedLists } from "../components/picker/PickerMenu";
import { pickerStart, useSheetPages } from "../components/picker/PickerSurface";

interface SubViewHeaderProps {
  title: string;
  onBack?: (() => void) | undefined;
  action?: ReactNode;
}

export function SubViewHeader({ title, onBack, action }: SubViewHeaderProps) {
  const sheet = useSheetPages();
  const show = sheet?.show;
  const back = useRef(onBack);
  back.current = onBack;
  const backs = onBack !== undefined;
  useLayoutEffect(() => {
    if (!show) return;
    show({ title, back: backs ? () => back.current?.() : undefined });
    return () => show(null);
  }, [show, title, backs]);

  if (sheet) return sheet.end && action ? createPortal(action, sheet.end) : null;
  return (
    <>
      <div className={cn("flex shrink-0 items-center gap-buttons", !onBack && "px-picker-item-x")}>
        {onBack && <IconButton data-sub-view-back="" label={copy.common.back} icon={ArrowLeftIcon} size="icon" onClick={onBack} />}
        <span className="min-w-0 flex-1 truncate text-row-title">{title}</span>
        {action}
      </div>
      <MenuRule />
    </>
  );
}

const viewStart = `${pickerStart}, [data-slot="line-input"]`;

export const subViewRow = (id: string) => ({ "data-sub-view-row": id });

interface SubViewItemProps {
  id: string;
  label: string;
  value?: ReactNode;
  icon?: LucideIcon;
  faint?: boolean;
  keywords?: string[];
  button?: boolean;
  touch: boolean;
  onOpen: () => void;
}

export function SubViewItem({ id, label, value, icon: Icon, faint = false, keywords, button = false, touch, onOpen }: SubViewItemProps) {
  const content = (
    <>
      {Icon && <Icon aria-hidden className="size-icon shrink-0 opacity-menu-icon" />}
      <span className={cn("min-w-0 truncate", value === undefined ? "flex-1" : "shrink-0", faint && "text-faint")}>{label}</span>
      {value !== undefined && <span className="ml-auto flex min-w-0 items-center justify-end gap-option-dot-gap text-end text-muted-foreground">{value}</span>}
      <ChevronRightIcon aria-hidden className="size-icon shrink-0 opacity-menu-icon" />
    </>
  );
  if (button) {
    return (
      <button type="button" {...subViewRow(id)} onClick={onOpen} className={cn(pickerRow(touch), "shrink-0")}>
        {content}
      </button>
    );
  }
  return (
    <CommandItem value={id} keywords={keywords} {...subViewRow(id)} onSelect={onOpen} className={pickerItem(touch)}>
      {content}
    </CommandItem>
  );
}

interface SubViewsProps<Id extends string> {
  touch: boolean;
  list: (open: (id: Id) => void) => ReactNode;
  children: (id: Id, back: () => void) => ReactNode;
  returnTo?: string;
  onBack?: (id: Id) => void;
  initial?: Id | undefined;
}

export function SubViews<Id extends string>({ touch, list, children, returnTo, onBack, initial }: SubViewsProps<Id>) {
  const [open, setOpen] = useState<Id | null>(initial ?? null);
  const listRoot = useRef<HTMLDivElement>(null);
  const viewRoot = useRef<HTMLDivElement>(null);
  const left = useRef<Id | null>(null);
  const sheet = useSheetPages();
  const view = open === null ? null : children(open, back);
  const shown = view !== null && view !== undefined && view !== false;

  useLayoutEffect(() => {
    if (open !== null) {
      const root = viewRoot.current;
      const start = touch || !canHover() ? null : root?.querySelector<HTMLElement>(viewStart);
      (start ?? root?.querySelector<HTMLElement>("[data-sub-view-back]"))?.focus();
      return;
    }
    const from = left.current;
    left.current = null;
    if (from !== null) listRoot.current?.querySelector<HTMLElement>(returnTo ?? `[data-sub-view-row="${CSS.escape(from)}"]`)?.focus();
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

  const turn = (change: () => void) => (sheet ? sheet.turn(change) : change());

  function back() {
    if (open === null) return;
    const from = open;
    left.current = from;
    turn(() => {
      onBack?.(from);
      setOpen(null);
    });
  }
  const backRef = useRef(back);
  backRef.current = back;
  useBackCloses(touch && shown ? 1 : 0, () => backRef.current());

  function openView(id: Id) {
    turn(() => setOpen(id));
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
