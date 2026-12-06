import { type DrawnZone, type DropPlace, zoneAt } from "@nextrole/shared";

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export type Hit = "slot" | "outside" | { zone: DrawnZone; card: string | null } | null;

export type Arrow = "up" | "down" | "left" | "right";

export function placeAt(hit: Hit, x: number, y: number, boxOf: (id: string) => Box, dragged: string): DropPlace | null {
  if (hit === null || typeof hit === "string") return null;
  const { zone, card } = hit;
  const ids = zone.cards.map((one) => one.widget.id).filter((id) => id !== dragged);
  const end: DropPlace = { home: zone.home, column: zone.column, before: null, joins: "previous" };
  if (card !== null) {
    const box = boxOf(card);
    const after = y > (box.top + box.bottom) / 2;
    return after ? { ...end, before: ids[ids.indexOf(card) + 1] ?? null } : { ...end, before: card, joins: "next" };
  }
  const last = ids.at(-1);
  if (last === undefined) return end;
  const box = boxOf(last);
  return y > box.bottom || (zone.flow && y >= box.top && x > box.right) ? end : null;
}

export function hitAt(root: Element, zones: readonly DrawnZone[], x: number, y: number): Hit {
  const over = document.elementFromPoint(x, y);
  if (!over || !root.contains(over)) return "outside";
  const target = over.closest<HTMLElement>("[data-slot=drop-slot], [data-widget-id], [data-zone]");
  if (!target || !root.contains(target)) return null;
  if (target.dataset.slot === "drop-slot") return "slot";
  const list = target.closest<HTMLElement>("[data-zone]");
  const zone = list && zoneAt(zones, { home: list.dataset.zone ?? "", column: Number(list.dataset.column ?? 0) });
  if (!zone) return null;
  return { zone, card: target === list ? null : (target.dataset.widgetId ?? null) };
}

const none: Box = { left: 0, top: 0, right: 0, bottom: 0 };

export function slideOf(element: Element): { x: number; y: number } {
  const [x = 0, y = 0] = getComputedStyle(element).translate.split(" ").map((part) => Number.parseFloat(part) || 0);
  return { x, y };
}

function placed(element: Element): Box {
  const { left, top, right, bottom } = element.getBoundingClientRect();
  const { x, y } = slideOf(element);
  return { left: left - x, top: top - y, right: right - x, bottom: bottom - y };
}

export function drawnBoxes(root: Element): (id: string) => Box {
  const cells = new Map([...root.querySelectorAll<HTMLElement>("[data-widget-id]")].map((cell) => [cell.dataset.widgetId, cell]));
  const slot = root.querySelector("[data-slot=drop-slot]");
  return (id) => {
    const cell = cells.get(id);
    const shown = cell && !cell.hidden ? cell : slot;
    return shown ? placed(shown) : none;
  };
}

export function drawnColumns(zone: DrawnZone, boxOf: (id: string) => Box): string[][] {
  const ids = zone.cards.map((card) => card.widget.id);
  if (!zone.flow) return [ids];
  const lefts = [...new Set(ids.map((id) => Math.round(boxOf(id).left)))].sort((a, b) => a - b);
  return lefts.map((left) => ids.filter((id) => Math.round(boxOf(id).left) === left || (Math.round(boxOf(id).left) < left && boxOf(id).right > left + 1)).sort((a, b) => boxOf(a).top - boxOf(b).top));
}

const nearest = (count: number, from: number) => Array.from({ length: count }, (_, at) => at).sort((a, b) => Math.abs(a - from) - Math.abs(b - from));

export function keyPlaces(zones: readonly DrawnZone[], boxOf: (id: string) => Box, id: string, key: Arrow): DropPlace[] {
  const at = zones.findIndex((zone) => zone.cards.some((card) => card.widget.id === id));
  const zone = zones[at];
  if (!zone) return [];
  const placeIn = (target: DrawnZone, before: string | null, joins: DropPlace["joins"]): DropPlace => ({ home: target.home, column: target.column, before, joins });
  const after = (target: DrawnZone, card: string | undefined) => {
    const ids = target.cards.map((one) => one.widget.id).filter((one) => one !== id);
    return ids[ids.indexOf(card ?? "") + 1] ?? null;
  };
  const columns = drawnColumns(zone, boxOf);
  const own = columns.filter((column) => column.includes(id));
  const top = boxOf(id).top;
  if (key === "up" || key === "down") {
    const column = own[0] ?? [];
    const index = column.indexOf(id);
    if (key === "up") return column.slice(0, index).reverse().map((card) => placeIn(zone, card, "next"));
    return column.slice(index + 1).map((card) => placeIn(zone, after(zone, card), "previous"));
  }
  const step = key === "left" ? -1 : 1;
  const beside = columns[columns.indexOf(own.at(step < 0 ? 0 : -1) ?? []) + step];
  if (beside) {
    const cards = beside.filter((one) => one !== id);
    const level = cards.findIndex((one) => boxOf(one).bottom > top);
    return nearest(cards.length, level < 0 ? cards.length - 1 : level).map((spot) => (step > 0 ? placeIn(zone, after(zone, cards[spot]), "previous") : placeIn(zone, cards[spot] ?? null, "next")));
  }
  const target = zones[at + step];
  if (!target) return [];
  const cards = (step < 0 ? drawnColumns(target, boxOf).at(-1) : drawnColumns(target, boxOf)[0]) ?? [];
  const level = cards.filter((one) => (boxOf(one).top + boxOf(one).bottom) / 2 < top).length;
  return nearest(cards.length + 1, level).map((spot) => {
    const card = cards[spot];
    return card === undefined ? placeIn(target, cards.length > 0 ? after(target, cards.at(-1)) : null, "previous") : placeIn(target, card, "next");
  });
}
