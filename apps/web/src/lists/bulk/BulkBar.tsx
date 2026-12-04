import { bulkLimit, type EntityRecord, type ResolvedEntityType, copy } from "@nextrole/shared";
import { LoaderCircleIcon, type LucideIcon, XIcon } from "lucide-react";
import { type ComponentProps, type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { matchesChord } from "@/lib/chord";
import { isTextEntry } from "@/lib/key-target";
import { cn } from "@/lib/utils";
import { MoreMenu } from "../../components/Actions";
import { ActionRow } from "../../components/page-parts";
import { focusSelectAll, SelectBox } from "../../components/DataTable";
import { IconButton } from "../../components/IconButton";
import { useMarkBulkBarShown } from "../../components/open-sheets";
import type { PickerOpener } from "../../components/picker/PickerSurface";
import { ownChords } from "../../commands/keys";
import { useBelow } from "../../hooks/use-below";
import type { BulkAction, BulkLaunch } from "./registry";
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

export function useBulkSurface(launch: BulkLaunch | undefined, button: ReactElement): { open: boolean; onOpenChange: (open: boolean) => void; opener: PickerOpener | null } {
  const [open, setOpen] = useState(false);
  if (!launch) return { open, onOpenChange: setOpen, opener: { trigger: button } };
  return { open: launch.open, onOpenChange: (next) => !next && launch.close(), opener: launch.at ? { anchor: launch.at } : null };
}

export function useBulkStart(launch: BulkLaunch | undefined, start: () => void) {
  const begin = useRef(start);
  begin.current = start;
  const open = launch?.open ?? false;
  const close = launch?.close;
  useEffect(() => {
    if (!open) return;
    close?.();
    begin.current();
  }, [open, close]);
}

interface Launched {
  key: string;
  at: HTMLElement;
  open: boolean;
}

interface BulkBarProps {
  type: ResolvedEntityType;
  records: readonly EntityRecord[];
  total: number;
  selection: Pick<Selection, "all" | "setAll" | "clear">;
  actions: readonly BulkAction[];
}

export function BulkBar({ type, records, total, selection, actions: every }: BulkBarProps) {
  const actions = every.filter((action) => action.offered?.(records) ?? true);
  const count = records.length;
  const shown = count > 0;
  const amount = count === bulkLimit && total > count ? copy.lists.bulk.of(count, total) : String(count);
  const selected = copy.lists.bulk.selected(amount);
  const { clear, setAll, all } = selection;
  const phone = useBelow("md");
  const inBar = phone ? actions.slice(0, 1) : actions;
  const inMenu = actions.slice(inBar.length);
  const [launched, setLaunched] = useState<Launched | null>(null);
  const closeLaunched = useCallback(() => setLaunched((current) => current && { ...current, open: false }), []);
  useMarkBulkBarShown(shown);

  useEffect(() => {
    if (!shown) return;
    function clearOnEscape(event: KeyboardEvent) {
      if (matchesChord(event, ownChords.clearSelection) && !event.defaultPrevented && !isTextEntry(event.target)) clear();
    }
    window.addEventListener("keydown", clearOnEscape);
    return () => window.removeEventListener("keydown", clearOnEscape);
  }, [shown, clear]);

  const holdsFocus = useRef(false);
  const barRef = useCallback((bar: HTMLDivElement | null) => {
    if (!bar) return;
    return () => {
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
          <ActionRow className="min-w-0 empty:hidden">
            {inBar.map(({ key, Control }) => (
              <Control key={key} type={type} records={records} done={clear} />
            ))}
            {inMenu.length > 0 && (
              <MoreMenu
                look="ghost"
                actions={inMenu.map(({ key, label, icon, destructive }) => ({
                  label,
                  icon,
                  variant: destructive ? "destructive" : "default",
                  afterClose: (at: HTMLElement) => setLaunched({ key, at, open: true }),
                }))}
              />
            )}
          </ActionRow>
          {inMenu.map(({ key, Control }) => (
            <Control
              key={key}
              type={type}
              records={records}
              done={clear}
              launch={{ at: launched?.key === key ? launched.at : null, open: launched?.key === key && launched.open, close: closeLaunched }}
            />
          ))}
          <IconButton label={copy.lists.bulk.clearSelection} icon={XIcon} size="icon" onClick={clear} />
        </div>
      )}
    </>
  );
}
