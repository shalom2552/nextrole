import { bulkLimit, copy, type EntityType } from "@nextrole/shared";
import { useIsMutating } from "@tanstack/react-query";
import { SquareCheckIcon, SquareMinusIcon } from "lucide-react";
import { type HTMLAttributes, type MouseEvent, type PointerEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { entitiesKey } from "../../api/keys";
import { useConfirmPulse } from "../../components/confirm-pulse";
import { dragStart } from "../../components/drag-start";
import { IconButton } from "../../components/IconButton";
import { useBelow, useMatches } from "../../hooks/use-below";

export interface Selection {
  ids: readonly string[];
  has: (id: string) => boolean;
  toggle: (id: string) => void;
  all: boolean | "some";
  active: boolean;
  touch: boolean;
  start: () => void;
  toggleAll: () => void;
  clear: () => void;
}

type PressHandlers = Pick<HTMLAttributes<HTMLElement>, "onPointerDown" | "onPointerMove" | "onPointerUp" | "onPointerCancel" | "onContextMenu" | "onClickCapture">;

export interface RowPicking<Row> {
  toggle: (id: string) => void;
  name: (row: Row) => string;
  press: (id: string) => PressHandlers;
}

export interface RowSelection<Row> extends Selection {
  picking: RowPicking<Row>;
}

const none: ReadonlySet<string> = new Set();
const noRows: readonly string[] = [];
const noRecords: readonly never[] = [];

export const holdToPick = 500;

const ownButton = "button:not([data-slot=cell-edit])";

export function useBulkWriting(type: EntityType): boolean {
  return useIsMutating({ mutationKey: [...entitiesKey, type.slug], predicate: ({ state }) => Array.isArray(state.variables) }) > 0;
}

function useTouchRows(): boolean {
  const phone = useBelow("md");
  const hover = useMatches("(any-hover: hover)");
  return phone || !hover;
}

export function useRowSelection<Row>(shown: readonly string[] | undefined, view: string | null, name: (row: Row) => string, writing = false): RowSelection<Row> {
  const [picked, setPicked] = useState(none);
  const [started, setStarted] = useState(false);
  const [pickedIn, setPickedIn] = useState(view);
  if (pickedIn !== view) {
    setPickedIn(view);
    setPicked(none);
    setStarted(false);
  }
  const order = shown ?? noRows;
  const ids = useMemo(() => order.filter((id) => picked.has(id)), [order, picked]);
  useEffect(() => {
    if (!writing && ids.length !== picked.size) setPicked(new Set(ids));
  }, [ids, picked, writing]);

  const toggle = useCallback((id: string) => {
    setPicked((before) => {
      const after = new Set(before);
      if (after.delete(id)) return after;
      return before.size < bulkLimit ? after.add(id) : before;
    });
  }, []);
  const toggleAll = useCallback(() => {
    setPicked((before) => {
      if (order.length === 0) return none;
      const count = order.reduce((pickedShown, id) => pickedShown + (before.has(id) ? 1 : 0), 0);
      return count >= Math.min(order.length, bulkLimit) ? none : new Set(order.slice(0, bulkLimit));
    });
  }, [order]);
  const clear = useCallback(() => {
    setPicked(none);
    setStarted(false);
  }, []);
  const start = useCallback(() => setStarted(true), []);
  const has = useMemo(() => {
    const shownPicked = new Set(ids);
    return (id: string) => shownPicked.has(id);
  }, [ids]);
  const all = ids.length === 0 ? false : ids.length >= Math.min(order.length, bulkLimit) || "some";
  const active = started || ids.length > 0;

  const touch = useTouchRows();
  const latestActive = useRef(active);
  useLayoutEffect(() => {
    latestActive.current = active;
  });
  const held = useRef<{ id: string; x: number; y: number; timer: number } | null>(null);
  const swallow = useRef(false);
  const picking = useMemo<RowPicking<Row>>(() => {
    const stop = () => {
      if (held.current) window.clearTimeout(held.current.timer);
      held.current = null;
    };
    const pick = () => {
      const id = held.current?.id;
      stop();
      if (id === undefined) return;
      swallow.current = true;
      toggle(id);
    };
    return {
      toggle,
      name,
      press: (id) => ({
        onPointerDown: (event: PointerEvent<HTMLElement>) => {
          stop();
          swallow.current = false;
          if (event.pointerType !== "touch" || !event.isPrimary || (event.target as Element).closest(ownButton)) return;
          held.current = { id, x: event.clientX, y: event.clientY, timer: window.setTimeout(pick, holdToPick) };
        },
        onPointerMove: (event: PointerEvent<HTMLElement>) => {
          const at = held.current;
          if (at && Math.hypot(event.clientX - at.x, event.clientY - at.y) > dragStart.tolerance) stop();
        },
        onPointerUp: stop,
        onPointerCancel: stop,
        onContextMenu: (event: MouseEvent<HTMLElement>) => {
          if (!held.current && !swallow.current) return;
          event.preventDefault();
          pick();
        },
        onClickCapture: (event: MouseEvent<HTMLElement>) => {
          if (swallow.current) {
            swallow.current = false;
            event.preventDefault();
            event.stopPropagation();
            return;
          }
          if (!touch || !latestActive.current || (event.target as Element).closest(ownButton)) return;
          event.preventDefault();
          event.stopPropagation();
          toggle(id);
        },
      }),
    };
  }, [name, touch, toggle]);
  return useMemo(() => ({ ids, has, toggle, all, active, touch, start, toggleAll, clear, picking }), [ids, has, toggle, all, active, touch, start, toggleAll, clear, picking]);
}

export function usePickedRecords<Row extends { id: string }>(records: readonly Row[] | undefined, ids: readonly string[]): readonly Row[] {
  return useMemo(() => {
    if (ids.length === 0 || !records) return noRecords;
    const byId = new Map(records.map((record) => [record.id, record]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  }, [records, ids]);
}

type SelectBoxKind = "all" | "row" | "bar";

export function focusSelectAll() {
  document.querySelector<HTMLElement>('[data-select="all"], [data-select="row"]')?.focus();
}

interface SelectBoxProps {
  kind: SelectBoxKind;
  label: string;
  checked: boolean | "some";
  onToggle: () => void;
  disabled?: boolean;
}

function SelectBox({ kind, label, checked, onToggle, disabled }: SelectBoxProps) {
  const pulse = useConfirmPulse(checked === true);
  return <Checkbox data-select={kind} {...pulse} aria-label={label} checked={checked === "some" ? "indeterminate" : checked} disabled={disabled} onClick={onToggle} />;
}

export function SelectAllBox({ selection, disabled = false, kind = "all" }: { selection: Pick<Selection, "all" | "toggleAll">; disabled?: boolean; kind?: Exclude<SelectBoxKind, "row"> }) {
  return <SelectBox kind={kind} label={copy.lists.bulk.selectAll} checked={selection.all} disabled={disabled} onToggle={selection.toggleAll} />;
}

export function SelectAllButton({ selection, disabled = false }: { selection: Pick<Selection, "all" | "toggleAll">; disabled?: boolean }) {
  return (
    <IconButton
      data-select="all"
      label={copy.lists.bulk.selectAll}
      icon={selection.all === "some" ? SquareMinusIcon : SquareCheckIcon}
      variant="outline"
      size="icon"
      aria-pressed={selection.all === "some" ? "mixed" : selection.all}
      disabled={disabled}
      onClick={selection.toggleAll}
    />
  );
}

export function StartSelectingButton({ selection, label, disabled = false }: { selection: Pick<Selection, "active" | "start" | "clear">; label: string; disabled?: boolean }) {
  return (
    <IconButton
      data-select="all"
      label={label}
      icon={SquareCheckIcon}
      variant="outline"
      size="icon"
      aria-pressed={selection.active}
      disabled={disabled}
      onClick={selection.active ? selection.clear : selection.start}
    />
  );
}

export function RowBox<Row>({ picking, row, id, checked }: { picking: RowPicking<Row>; row: Row; id: string; checked: boolean }) {
  return <SelectBox kind="row" label={copy.common.components.selectRow(picking.name(row))} checked={checked} onToggle={() => picking.toggle(id)} />;
}
