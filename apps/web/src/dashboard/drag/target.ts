import { type DrawnLayout, type DrawnZone, type DropPlace, zonesOf } from "@nextrole/shared";

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export type Hit = "slot" | { zone: DrawnZone; card: string | null } | null;

export const samePlace = (a: DropPlace, b: DropPlace): boolean => a.home === b.home && a.column === b.column && a.before === b.before;

export function placeOf(layout: Extract<DrawnLayout, { phone: false }>, id: string): DropPlace | null {
  for (const zone of zonesOf(layout)) {
    const at = zone.cards.findIndex((card) => card.widget.id === id);
    if (at >= 0) return { home: zone.home, column: zone.stack, before: zone.cards[at + 1]?.widget.id ?? null };
  }
  return null;
}

export function placeAt(hit: Hit, x: number, y: number, boxOf: (id: string) => Box, dragged: string): DropPlace | null {
  if (hit === null || hit === "slot") return null;
  const { zone, card } = hit;
  const ids = zone.cards.map((one) => one.widget.id).filter((id) => id !== dragged);
  const end = { home: zone.home, column: zone.stack, before: null };
  if (card !== null) {
    const box = boxOf(card);
    const after = zone.flow ? x > (box.left + box.right) / 2 : y > (box.top + box.bottom) / 2;
    return { ...end, before: after ? (ids[ids.indexOf(card) + 1] ?? null) : card };
  }
  const last = ids.at(-1);
  if (last === undefined) return end;
  const box = boxOf(last);
  return y > box.bottom || (zone.flow && y >= box.top && x > box.right) ? end : null;
}

export function hitAt(root: Element, zones: readonly DrawnZone[], x: number, y: number): Hit {
  const target = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-slot=drop-slot], [data-widget-id], [data-zone]");
  if (!target || !root.contains(target)) return null;
  if (target.dataset.slot === "drop-slot") return "slot";
  const list = target.closest<HTMLElement>("[data-zone]");
  const zone = list && zones.find((one) => one.home === list.dataset.zone && one.stack === Number(list.dataset.column ?? 0));
  if (!zone) return null;
  return { zone, card: target === list ? null : (target.dataset.widgetId ?? null) };
}
