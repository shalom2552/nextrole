import { copy } from "@nextrole/shared";
import { type MouseEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { useBelow } from "../../hooks/use-below";
import { type Selection, useSelection } from "./use-selection";

export interface RowPicking<Row> {
  toggle: (id: string) => void;
  name: (row: Row) => string;
  tap: (id: string) => ((event: MouseEvent<HTMLElement>) => void) | undefined;
}

export interface RowSelection<Row> extends Selection {
  picking: RowPicking<Row>;
  room: { "data-bar-room"?: "" };
}

export function useRowSelection<Row>(shown: readonly string[] | undefined, view: string | null, name: (row: Row) => string): RowSelection<Row> {
  const selection = useSelection(shown, view);
  const phone = useBelow("md");
  const latest = useRef(selection);
  useLayoutEffect(() => {
    latest.current = selection;
  });
  const picking = useMemo<RowPicking<Row>>(
    () => ({
      toggle: (id) => latest.current.toggle(id),
      name,
      tap: (id) =>
        phone
          ? (event) => {
              if (latest.current.all === false || (event.target as Element).closest("button")) return;
              event.preventDefault();
              latest.current.toggle(id);
            }
          : undefined,
    }),
    [name, phone],
  );
  const [roomIn, setRoomIn] = useState<{ view: string | null } | null>(null);
  if (selection.all !== false && roomIn?.view !== view) setRoomIn({ view });
  const room = roomIn?.view === view ? withRoom : noRoom;
  return useMemo(() => ({ ...selection, picking, room }), [selection, picking, room]);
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
