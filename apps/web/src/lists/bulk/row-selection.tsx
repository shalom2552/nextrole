import { bulkLimit, copy } from "@nextrole/shared";
import { type MouseEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { useBelow } from "../../hooks/use-below";

export interface Selection {
  ids: readonly string[];
  has: (id: string) => boolean;
  toggle: (id: string) => void;
  all: boolean | "some";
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
  room: { "data-bar-room"?: "" };
}

const none: ReadonlySet<string> = new Set();
const noRows: readonly string[] = [];

export function useRowSelection<Row>(shown: readonly string[] | undefined, view: string | null, name: (row: Row) => string): RowSelection<Row> {
  const [picked, setPicked] = useState(none);
  const [pickedIn, setPickedIn] = useState(view);
  if (pickedIn !== view) {
    setPickedIn(view);
    setPicked(none);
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
  const clear = useCallback(() => setPicked(none), []);
  const has = useMemo(() => {
    const shownPicked = new Set(ids);
    return (id: string) => shownPicked.has(id);
  }, [ids]);
  const all = ids.length === 0 ? false : ids.length >= Math.min(order.length, bulkLimit) || "some";

  const phone = useBelow("md");
  const latestAll = useRef(all);
  useLayoutEffect(() => {
    latestAll.current = all;
  });
  const picking = useMemo<RowPicking<Row>>(
    () => ({
      toggle,
      name,
      tap: (id) =>
        phone
          ? (event) => {
              if (latestAll.current === false || (event.target as Element).closest("button")) return;
              event.preventDefault();
              toggle(id);
            }
          : undefined,
    }),
    [name, phone, toggle],
  );
  const [roomIn, setRoomIn] = useState<{ view: string | null } | null>(null);
  if (all !== false && roomIn?.view !== view) setRoomIn({ view });
  const room = roomIn?.view === view ? withRoom : noRoom;
  return useMemo(() => ({ ids, has, toggle, all, setAll, clear, picking, room }), [ids, has, toggle, all, setAll, clear, picking, room]);
}

const withRoom = { "data-bar-room": "" } as const;
const noRoom = {};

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
