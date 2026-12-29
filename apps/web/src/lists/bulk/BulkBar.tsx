import { bulkLimit, type EntityRecord, type ResolvedEntityType, copy } from "@nextrole/shared";
import { LoaderCircleIcon, type LucideIcon, XIcon } from "lucide-react";
import { type ComponentProps, type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { matchesChord } from "@/lib/chord";
import { isTextEntry } from "@/lib/key-target";
import { cn } from "@/lib/utils";
import { MoreMenu } from "../../components/Actions";
import { ActionRow } from "../../components/page-parts";
import { IconButton } from "../../components/IconButton";
import { BottomBar } from "../../components/BottomBar";
import { useWidthSlide } from "../../components/height-motion";
import type { PickerOpener } from "../../components/picker/PickerSurface";
import { ownChords } from "../../commands/keys";
import { useBelow } from "../../hooks/use-below";
import { useExit } from "../../hooks/use-exit";
import type { BulkAction, BulkLaunch } from "./registry";
import { focusSelectAll, SelectAllBox, type Selection } from "./row-selection";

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
  selection: Pick<Selection, "all" | "active" | "toggleAll" | "clear">;
  actions: readonly BulkAction[];
}

export function BulkBar({ type, records, total, selection, actions: every }: BulkBarProps) {
  const exit = useExit(records.length > 0 || selection.active ? records : null);
  const shown = exit.shown;
  const held = exit.value ?? records;
  const actions = held.length === 0 ? [] : every.filter((action) => action.offered?.(held, type) ?? true);
  const count = held.length;
  const amount = count === bulkLimit && total > count ? copy.lists.bulk.of(count, total) : String(count);
  const selected = copy.lists.bulk.selected(amount);
  const { clear } = selection;
  const phone = useBelow("md");
  const inBar = phone ? actions.slice(0, 1) : actions;
  const inMenu = actions.slice(inBar.length);
  const [launched, setLaunched] = useState<Launched | null>(null);
  const closeLaunched = useCallback(() => setLaunched((current) => current && { ...current, open: false }), []);

  useEffect(() => {
    if (!shown) return;
    function clearOnEscape(event: KeyboardEvent) {
      if (matchesChord(event, ownChords.clearSelection) && !event.defaultPrevented && !isTextEntry(event.target)) clear();
    }
    window.addEventListener("keydown", clearOnEscape);
    return () => window.removeEventListener("keydown", clearOnEscape);
  }, [shown, clear]);

  const holdsFocus = useRef(false);
  const bar = exit.node;
  const widthSlide = useWidthSlide<HTMLDivElement>(shown ? `${inBar.map((action) => action.key).join(",")}|${inMenu.length > 0}` : "");
  useEffect(() => {
    if (shown || (!holdsFocus.current && !bar.current?.contains(document.activeElement))) return;
    holdsFocus.current = false;
    setTimeout(() => {
      const active = document.activeElement;
      if (!active || active === document.body || bar.current?.contains(active)) focusSelectAll();
    });
  }, [shown, bar]);

  return (
    <>
      <span role="status" className="sr-only">
        {shown ? selected : ""}
      </span>
      <BottomBar
        exit={exit}
        barRef={widthSlide}
        role="toolbar"
        aria-label={selected}
        data-slot="bulk-bar"
        onFocus={() => {
          holdsFocus.current = true;
        }}
        onBlur={() => {
          holdsFocus.current = false;
        }}
        className="gap-buttons"
      >
        {phone && (
          <div className="flex size-control shrink-0 items-center justify-center">
            <SelectAllBox selection={selection} kind="bar" />
          </div>
        )}
        <span aria-hidden className={cn("shrink-0 whitespace-nowrap text-button text-foreground", !phone && "ps-button-x")}>
          {phone ? amount : selected}
        </span>
        <ActionRow className="min-w-0 empty:hidden">
          {inBar.map(({ key, Control }) => (
            <Control key={key} type={type} records={held} done={clear} />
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
          <Control key={key} type={type} records={held} done={clear} launch={{ at: launched?.key === key ? launched.at : null, open: launched?.key === key && launched.open, close: closeLaunched }} />
        ))}
        <IconButton label={copy.lists.bulk.clearSelection} icon={XIcon} size="icon" onClick={clear} />
      </BottomBar>
    </>
  );
}
