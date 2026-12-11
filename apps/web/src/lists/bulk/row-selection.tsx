import { bulkLimit, copy } from "@nextrole/shared";
import { type HTMLAttributes, type MouseEvent, type PointerEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { dragStart } from "../../components/drag-start";
import { useBelow } from "../../hooks/use-below";

export interface Selection {
  ids: readonly string[];
  has: (id: string) => boolean;
  toggle: (id: string) => void;
  all: boolean | "some";
  active: boolean;
  start: () => void;
  setAll: (on: boolean) => void;
  clear: () => void;
}

export interface RowPicking<Row> {
  toggle: (id: string) => void;
  name: (row: Row) => string;
  tap: (id: string) => ((event: MouseEvent<HTMLElement>) => void) | undefined;
}

export interface RowSelection<Row> extends Selection {
  picking: RowPicking<Row>;
}

const none: ReadonlySet<string> = new Set();
const noRows: readonly string[] = [];

export function useRowSelection<Row>(shown: readonly string[] | undefined, view: string | null, name: (row: Row) => string): RowSelection<Row> {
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
    if (ids.length !== picked.size) setPicked(new Set(ids));
  }, [ids, picked]);

  const toggle = useCallback((id: string) => {
    setPicked((before) => {
      const after = new Set(before);
      if (after.delete(id)) return after;
      return before.size < bulkLimit ? after.add(id) : before;
    });
  }, []);
  const setAll = useCallback((on: boolean) => setPicked(on ? new Set(order.slice(0, bulkLimit)) : none), [order]);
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

  const phone = useBelow("md");
  const latestActive = useRef(active);
  useLayoutEffect(() => {
    latestActive.current = active;
  });
  const picking = useMemo<RowPicking<Row>>(
    () => ({
      toggle,
      name,
      tap: (id) =>
        phone
          ? (event) => {
              if (!latestActive.current || (event.target as Element).closest("button")) return;
              event.preventDefault();
              toggle(id);
            }
          : undefined,
    }),
    [name, phone, toggle],
  );
  return useMemo(() => ({ ids, has, toggle, all, active, start, setAll, clear, picking }), [ids, has, toggle, all, active, start, setAll, clear, picking]);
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

export function SelectBox({ kind, label, checked, onToggle, disabled }: SelectBoxProps) {
  return <Checkbox data-select={kind} aria-label={label} checked={checked === "some" ? "indeterminate" : checked} disabled={disabled} onClick={onToggle} />;
}

export function SelectAllBox({ selection, disabled }: { selection: Selection; disabled: boolean }) {
  return <SelectBox kind="all" label={copy.common.components.selectAll} checked={selection.all} disabled={disabled} onToggle={() => selection.setAll(selection.all !== true)} />;
}

export function RowBox<Row>({ picking, row, id, checked }: { picking: RowPicking<Row>; row: Row; id: string; checked: boolean }) {
  return <SelectBox kind="row" label={copy.common.components.selectRow(picking.name(row))} checked={checked} onToggle={() => picking.toggle(id)} />;
}

export const holdToPick = 500;

type HoldHandlers = Pick<HTMLAttributes<HTMLElement>, "onPointerDown" | "onPointerMove" | "onPointerUp" | "onPointerCancel" | "onContextMenu">;

export interface RowHold {
  on: (id: string) => HoldHandlers;
  swallowed: (event: MouseEvent<HTMLElement>) => boolean;
}

export function useRowHold(toggle: ((id: string) => void) | undefined): RowHold | undefined {
  const press = useRef<{ id: string; x: number; y: number; timer: number } | null>(null);
  const swallow = useRef(false);
  return useMemo(() => {
    if (!toggle) return undefined;
    const stop = () => {
      if (press.current) window.clearTimeout(press.current.timer);
      press.current = null;
    };
    const pick = () => {
      const id = press.current?.id;
      stop();
      if (id === undefined) return;
      swallow.current = true;
      toggle(id);
    };
    return {
      on: (id) => ({
        onPointerDown: (event: PointerEvent<HTMLElement>) => {
          stop();
          swallow.current = false;
          if (event.pointerType !== "touch" || !event.isPrimary || (event.target as Element).closest("button")) return;
          press.current = { id, x: event.clientX, y: event.clientY, timer: window.setTimeout(pick, holdToPick) };
        },
        onPointerMove: (event: PointerEvent<HTMLElement>) => {
          const at = press.current;
          if (at && Math.hypot(event.clientX - at.x, event.clientY - at.y) > dragStart.tolerance) stop();
        },
        onPointerUp: stop,
        onPointerCancel: stop,
        onContextMenu: (event: MouseEvent<HTMLElement>) => {
          if (!press.current && !swallow.current) return;
          event.preventDefault();
          pick();
        },
      }),
      swallowed: (event) => {
        if (!swallow.current) return false;
        swallow.current = false;
        event.preventDefault();
        event.stopPropagation();
        return true;
      },
    };
  }, [toggle]);
}
