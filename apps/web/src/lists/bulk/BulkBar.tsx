import { bulkLimit, type EntityRecord, type ResolvedEntityType, copy } from "@nextrole/shared";
import { LoaderCircleIcon, type LucideIcon, XIcon } from "lucide-react";
import { type ComponentProps, createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ActionRow } from "../../components/Actions";
import { focusSelectAll, SelectBox } from "../../components/DataTable";
import { IconButton } from "../../components/IconButton";
import { useMarkBulkBarShown } from "../../components/open-sheets";
import { useScrollEdges, useSidewaysWheel } from "../../components/scroll-edges";
import { useBelow } from "../../hooks/use-below";
import { isTextEntry, placeOnMainPanel } from "../../undo/undo";
import type { BulkAction } from "./registry";
import type { Selection } from "./use-selection";

type BulkButtonProps = Omit<ComponentProps<typeof Button>, "children" | "variant" | "size" | "asChild"> & {
  label: string;
  icon: LucideIcon;
  destructive?: boolean;
  // Waiting on its write: it stays focusable and ignores presses.
  busy?: boolean;
};

// Set while more rows are picked than one action takes, so every action's button is off without the action knowing.
const OverLimit = createContext(false);

export function BulkButton({ label, icon: Icon, destructive = false, busy = false, className, disabled, onClick, ...props }: BulkButtonProps) {
  const overLimit = useContext(OverLimit);
  return (
    <Button
      variant="ghost"
      // Marked important to win over the unlayered ghost color in `index.css`.
      className={cn("shrink-0", destructive && "text-destructive!", className)}
      disabled={overLimit || disabled}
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

interface BulkBarProps {
  type: ResolvedEntityType;
  records: readonly EntityRecord[];
  // How many rows the list shows.
  total: number;
  selection: Pick<Selection, "all" | "setAll" | "clear">;
  actions: readonly BulkAction[];
}

export function BulkBar({ type, records, total, selection, actions }: BulkBarProps) {
  const count = records.length;
  const shown = count > 0;
  const overLimit = count > bulkLimit;
  // The list holds more than one action takes and the pick has reached that, so the bar says why it stops there.
  const atLimit = count >= bulkLimit && total > bulkLimit;
  const selected = atLimit ? copy.lists.bulk.selectedOf(count, total) : copy.lists.bulk.selected(count);
  const { clear, setAll, all } = selection;
  const phone = useBelow("md");
  const row = useRef<HTMLDivElement>(null);
  const { more, measure } = useScrollEdges(row);
  useSidewaysWheel(row);
  useMarkBulkBarShown(shown);

  useLayoutEffect(() => {
    if (!shown) return;
    placeOnMainPanel();
    const main = document.querySelector("[data-slot=sidebar-inset]");
    if (!main || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(placeOnMainPanel);
    observer.observe(main);
    return () => observer.disconnect();
  }, [shown]);

  useEffect(() => {
    if (!shown) return;
    // A menu, sheet or dialog takes its own Escape first (Radix marks it handled), and a text box keeps it.
    function clearOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented && !isTextEntry(event.target)) clear();
    }
    window.addEventListener("keydown", clearOnEscape);
    return () => window.removeEventListener("keydown", clearOnEscape);
  }, [shown, clear]);

  // Whether focus is in the bar, or in a menu or dialog one of its actions opened (React's focus events come up through
  // portals), so focus can go to Select all as the bar leaves rather than fall to the page.
  const holdsFocus = useRef(false);
  const barRef = useCallback((bar: HTMLDivElement | null) => {
    if (!bar) return;
    return () => {
      if (!holdsFocus.current && !bar.contains(document.activeElement)) return;
      holdsFocus.current = false;
      // After a closing menu or dialog has tried to hand focus back to its trigger, which left with the bar.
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
        // From `md` it sits in the table's header cell (`DataTable` `bar`), so it sets the type it would inherit.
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
            {selected}
          </span>
          {/* Reaches over the bar's padding and gaps, so the actions' phone tap areas and focus outlines are not cut, and
              a tap area past the last action does not make the row scroll. */}
          <ActionRow
            ref={row}
            data-more={more}
            onScroll={measure}
            className="scroll-fade -mx-bulk-bar-reach -my-bulk-bar-y min-w-0 overflow-x-auto overflow-y-hidden px-bulk-bar-reach py-bulk-bar-y [scrollbar-width:none] empty:hidden"
          >
            {/* First in the row, so a phone shows it while the actions it turns off scroll after it. */}
            {atLimit && <span className="shrink-0 whitespace-nowrap px-button-x text-button text-muted-foreground">{copy.lists.bulk.atMost(bulkLimit)}</span>}
            <OverLimit value={overLimit}>
              {actions.map(({ key, Control }) => (
                <Control key={key} type={type} records={records} done={clear} />
              ))}
            </OverLimit>
          </ActionRow>
          <IconButton label={copy.lists.bulk.clearSelection} icon={XIcon} size="icon" onClick={clear} />
        </div>
      )}
    </>
  );
}
