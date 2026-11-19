import type { EntityRecord, ResolvedEntityType } from "@nextrole/shared";
import { type LucideIcon, XIcon } from "lucide-react";
import { type ComponentProps, useCallback, useEffect, useLayoutEffect, useRef } from "react";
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
};

// The one look of a bulk action's trigger: a labeled ghost button, icon only on a narrow phone, where the bar has room
// for little more than the count. Pass it any trigger's props (a menu's, a picker's).
export function BulkButton({ label, icon: Icon, destructive = false, className, ...props }: BulkButtonProps) {
  const narrow = useBelow("sm");
  // Marked important to win over the unlayered ghost color in `index.css`.
  const tone = destructive && "text-destructive!";
  if (narrow) return <IconButton label={label} icon={Icon} size="icon" className={cn(tone, className)} {...props} />;
  return (
    <Button variant="ghost" className={cn("shrink-0", tone, className)} {...props}>
      <Icon />
      {label}
    </Button>
  );
}

interface BulkBarProps {
  type: ResolvedEntityType;
  // The picked records, in the order shown; the bar shows while there are any.
  records: readonly EntityRecord[];
  selection: Pick<Selection, "all" | "setAll" | "clear">;
  actions: readonly BulkAction[];
}

// Floats where toasts do while rows are picked: the count, the type's actions, and Clear selection. Escape clears too.
export function BulkBar({ type, records, selection, actions }: BulkBarProps) {
  const count = records.length;
  const shown = count > 0;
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
        {shown ? `${count} selected` : ""}
      </span>
      {shown && (
        // On a narrow phone its icon buttons sit as close as a toolbar's, so three actions fit beside the count at 360.
        <div
          ref={barRef}
          role="toolbar"
          aria-label={`${count} selected`}
          data-slot="bulk-bar"
          onFocus={() => {
            holdsFocus.current = true;
          }}
          onBlur={() => {
            holdsFocus.current = false;
          }}
          className="fixed z-30 flex w-max items-center gap-buttons rounded-menu max-sm:gap-toolbar-gap bg-popover px-bulk-bar-x py-bulk-bar-y text-popover-foreground shadow-lg"
        >
          {phone && (
            <div className="flex size-control shrink-0 items-center justify-center">
              <SelectBox kind="bar" label="Select all" checked={all} onToggle={() => setAll(all !== true)} />
            </div>
          )}
          <span aria-hidden className={cn("shrink-0 whitespace-nowrap text-button text-foreground", !phone && "ps-button-x")}>
            {`${count} selected`}
          </span>
          {/* Reaches over the bar's padding and gaps, so the actions' phone tap areas and focus outlines are not cut, and
              a tap area past the last action does not make the row scroll. */}
          <ActionRow
            ref={row}
            data-more={more}
            onScroll={measure}
            className="scroll-fade -mx-bulk-bar-reach -my-bulk-bar-y min-w-0 max-sm:gap-toolbar-gap overflow-x-auto overflow-y-hidden px-bulk-bar-reach py-bulk-bar-y [scrollbar-width:none] empty:hidden"
          >
            {actions.map(({ key, Control }) => (
              <Control key={key} type={type} records={records} done={clear} />
            ))}
          </ActionRow>
          <IconButton label="Clear selection" icon={XIcon} size="icon" onClick={clear} />
        </div>
      )}
    </>
  );
}
