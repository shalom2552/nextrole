import { bulkLimit, type EntityRecord, type ResolvedEntityType, copy } from "@nextrole/shared";
import { LoaderCircleIcon, type LucideIcon, XIcon } from "lucide-react";
import { type ComponentProps, useCallback, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ActionRow } from "../../components/page-parts";
import { focusSelectAll, SelectBox } from "../../components/DataTable";
import { IconButton } from "../../components/IconButton";
import { useMarkBulkBarShown } from "../../components/open-sheets";
import { useScrollEdges, useSidewaysWheel } from "../../components/scroll-edges";
import { useBelow } from "../../hooks/use-below";
import { isTextEntry } from "../../undo/undo";
import type { BulkAction } from "./registry";
import type { Selection } from "./use-selection";

type BulkButtonProps = Omit<ComponentProps<typeof Button>, "children" | "variant" | "size" | "asChild"> & {
  label: string;
  icon: LucideIcon;
  destructive?: boolean;
  busy?: boolean;
};

export function BulkButton({ label, icon: Icon, destructive = false, busy = false, className, onClick, ...props }: BulkButtonProps) {
  return (
    <Button
      variant="ghost"
      className={cn("shrink-0", destructive && "text-destructive!", className)}
      aria-disabled={busy || undefined}
      onClick={(event) => {
        if (busy) event.preventDefault();
        else onClick?.(event);
      }}
      {...props}
    >
      {busy ? <LoaderCircleIcon aria-hidden className="animate-spin" /> : <Icon />}
      {label}
    </Button>
  );
}

function placeOnMainPanel(bar: HTMLElement): () => void {
  const main = document.querySelector("[data-slot=sidebar-inset]");
  if (!main) return () => {};
  const place = () => {
    const panel = main.getBoundingClientRect();
    bar.style.setProperty("--bulk-bar-center", `${panel.left + panel.width / 2}px`);
    bar.style.setProperty("--bulk-bar-room", `${panel.width}px`);
  };
  place();
  if (typeof ResizeObserver === "undefined") return () => {};
  const observer = new ResizeObserver(place);
  observer.observe(main);
  return () => observer.disconnect();
}

interface BulkBarProps {
  type: ResolvedEntityType;
  records: readonly EntityRecord[];
  total: number;
  selection: Pick<Selection, "all" | "setAll" | "clear">;
  actions: readonly BulkAction[];
}

export function BulkBar({ type, records, total, selection, actions }: BulkBarProps) {
  const count = records.length;
  const shown = count > 0;
  const amount = count === bulkLimit && total > count ? copy.lists.bulk.of(count, total) : String(count);
  const selected = copy.lists.bulk.selected(amount);
  const { clear, setAll, all } = selection;
  const phone = useBelow("md");
  const row = useRef<HTMLDivElement>(null);
  const { more, measure } = useScrollEdges(row);
  useSidewaysWheel(row);
  useMarkBulkBarShown(shown);

  useEffect(() => {
    if (!shown) return;
    function clearOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented && !isTextEntry(event.target)) clear();
    }
    window.addEventListener("keydown", clearOnEscape);
    return () => window.removeEventListener("keydown", clearOnEscape);
  }, [shown, clear]);

  const holdsFocus = useRef(false);
  const barRef = useCallback((bar: HTMLDivElement | null) => {
    if (!bar) return;
    const stopPlacing = placeOnMainPanel(bar);
    return () => {
      stopPlacing();
      if (!holdsFocus.current && !bar.contains(document.activeElement)) return;
      holdsFocus.current = false;
      setTimeout(() => {
        if (!document.activeElement || document.activeElement === document.body) focusSelectAll();
      });
    };
  }, []);

  return (
    <>
      <span role="status" className="sr-only">
        {shown ? selected : ""}
      </span>
      {shown && (
        <div
          ref={barRef}
          role="toolbar"
          aria-label={selected}
          data-slot="bulk-bar"
          onFocus={() => {
            holdsFocus.current = true;
          }}
          onBlur={() => {
            holdsFocus.current = false;
          }}
          className="fixed z-30 flex w-max items-center text-body gap-buttons rounded-menu bg-popover px-bulk-bar-x py-bulk-bar-y text-popover-foreground shadow-lg"
        >
          {phone && (
            <div className="flex size-control shrink-0 items-center justify-center">
              <SelectBox kind="bar" label={copy.lists.bulk.selectAll} checked={all} onToggle={() => setAll(all !== true)} />
            </div>
          )}
          <span aria-hidden className={cn("shrink-0 whitespace-nowrap text-button text-foreground", !phone && "ps-button-x")}>
            {phone ? amount : selected}
          </span>
          <ActionRow
            ref={row}
            data-more={more}
            onScroll={measure}
            className="scroll-fade -mx-bulk-bar-reach -my-bulk-bar-y min-w-0 overflow-x-auto overflow-y-hidden overscroll-x-contain px-bulk-bar-reach py-bulk-bar-y [scrollbar-width:none] empty:hidden"
          >
            {actions.map(({ key, Control }) => (
              <Control key={key} type={type} records={records} done={clear} />
            ))}
          </ActionRow>
          <IconButton label={copy.lists.bulk.clearSelection} icon={XIcon} size="icon" onClick={clear} />
        </div>
      )}
    </>
  );
}
