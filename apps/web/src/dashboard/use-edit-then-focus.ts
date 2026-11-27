import type { DashboardEdit } from "@nextrole/shared";
import { useLayoutEffect, useRef } from "react";
import { focusLost, focusLostOrOnToast, focusPastToast } from "@/lib/focus-lost";
import { useSameItems } from "../hooks/use-same-items";
import { useDashboardEdit } from "./api";
import { opensOnAdd } from "./kinds";
import type { EditControl } from "./WidgetEditControls";

type Pending = { from: readonly string[] } & ({ moved: string; control: EditControl } | { removedAt: number } | { added: true; opens: boolean });

const cellOf = (id: string) => document.querySelector<HTMLElement>(`[data-slot=dashboard-widget][data-widget-id="${id}"]`);
const bodyText = "[data-slot=widget-body] :is([contenteditable=true], input, textarea)";
const controlIn = (cell: HTMLElement | undefined | null, control: EditControl) => cell?.querySelector<HTMLElement>(`[data-edit-control=${control}]`);

function focusPastDialog(target: HTMLElement, tries = 60) {
  if (!document.querySelector("[role=dialog]")) target.focus({ preventScroll: true });
  if (document.activeElement === target || tries === 0 || !target.isConnected) return;
  requestAnimationFrame(() => focusPastDialog(target, tries - 1));
}

function reveal(cell: HTMLElement) {
  const tall = cell.getBoundingClientRect().height > window.innerHeight;
  cell.scrollIntoView({ block: tall ? "start" : "nearest" });
}

export function useEditThenFocus(ids: readonly string[], toggleId: string) {
  const edit = useDashboardEdit();
  const pending = useRef<Pending | null>(null);
  const removed = useRef(new Map<string, boolean>());
  const order = useSameItems(ids);

  useLayoutEffect(() => {
    let back: string | undefined;
    for (const [id, gone] of removed.current) {
      const shown = order.includes(id);
      if (!gone && !shown) removed.current.set(id, true);
      if (gone && shown) {
        removed.current.delete(id);
        back ??= id;
      }
    }
    if (back !== undefined && focusLostOrOnToast()) {
      const cell = cellOf(back);
      if (cell) {
        focusPastToast(controlIn(cell, "remove") ?? cell);
        reveal(cell);
      }
    }
    const after = pending.current;
    if (!after || after.from === order) return;
    pending.current = null;
    if ("added" in after) {
      const cell = cellOf(order.findLast((id) => !after.from.includes(id)) ?? "");
      if (!cell) return;
      focusPastDialog((after.opens && cell.querySelector<HTMLElement>(bodyText)) || cell);
      reveal(cell);
      return;
    }
    if ("moved" in after) {
      const cell = cellOf(after.moved);
      if (!cell || !(focusLost() || cell.contains(document.activeElement))) return;
      controlIn(cell, after.control)?.focus({ preventScroll: true });
      reveal(cell);
      return;
    }
    if (!focusLost()) return;
    const cells = [...document.querySelectorAll<HTMLElement>("[data-slot=dashboard-widget]")];
    (controlIn(cells[Math.min(after.removedAt, cells.length - 1)], "remove") ?? document.getElementById(toggleId))?.focus();
  }, [order, toggleId]);

  return (change: DashboardEdit, control?: EditControl) => {
    const after: Pending | null =
      "add" in change
        ? { from: order, added: true, opens: opensOnAdd(change.add.kind) }
        : "remove" in change
          ? { from: order, removedAt: order.indexOf(change.remove) }
          : "move" in change && control
            ? { from: order, moved: change.move.id, control }
            : null;
    if ("remove" in change) removed.current.set(change.remove, false);
    pending.current = after;
    edit.mutateAsync(change).catch(() => {
      if (pending.current === after) pending.current = null;
    });
  };
}
