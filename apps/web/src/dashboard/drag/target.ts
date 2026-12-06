import { type DrawnZone, type DropPlace, zoneAt } from "@nextrole/shared";
import { dashboardScrollerSelector } from "../../components/page-scroller";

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
  return y > box.bottom || (zone.columns > 1 && y >= box.top && x > box.right) ? end : null;
}

const landings = "[data-slot=drop-slot], [data-widget-id]:not([hidden])";

export function hitAt(root: Element, zones: readonly DrawnZone[], x: number, y: number): Hit {
  const over = document.elementFromPoint(x, y);
  const onBoard = over !== null && root.contains(over);
  if (!onBoard && !over?.closest(dashboardScrollerSelector)?.contains(root)) return "outside";
  const target = onBoard ? over.closest<HTMLElement>(`${landings}, [data-zone]`) : nearestLanding(root, x, y);
  if (!target || !root.contains(target)) return null;
  if (target.dataset.slot === "drop-slot") return "slot";
  const list = target.closest<HTMLElement>("[data-zone]");
  const zone = list && zoneAt(zones, { home: list.dataset.zone ?? "", column: Number(list.dataset.column ?? 0) });
  if (!zone) return null;
  return { zone, card: target === list ? null : (target.dataset.widgetId ?? null) };
}

function nearestLanding(root: Element, x: number, y: number): HTMLElement | null {
  const list = closestTo(root.querySelectorAll<HTMLElement>("[data-zone]"), x, y);
  return list && (closestTo(list.querySelectorAll<HTMLElement>(landings), x, y) ?? list);
}

function closestTo<T extends Element>(elements: Iterable<T>, x: number, y: number): T | null {
  let best: T | null = null;
  let least = Number.POSITIVE_INFINITY;
  for (const element of elements) {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    const away = Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom));
    if (away < least) {
      best = element;
      least = away;
    }
  }
  return best;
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

export function drawnRows(root: Element): (id: string) => number {
  const cells = new Map([...root.querySelectorAll<HTMLElement>("[data-widget-id]")].map((cell) => [cell.dataset.widgetId, cell]));
  return (id) => Number(cells.get(id)?.style.getPropertyValue("--card-rows")) || 1;
}

interface Spot {
  row: number;
  column: number;
  width: number;
}

function gridSpots(cards: readonly { id: string; width: number; rows: number }[], columns: number): Map<string, Spot> {
  const taken = new Set<string>();
  const free = (row: number, column: number, width: number, rows: number) =>
    Array.from({ length: rows }, (_, down) => row + down).every((line) => Array.from({ length: width }, (_, across) => column + across).every((cell) => !taken.has(`${line}:${cell}`)));
  const spots = new Map<string, Spot>();
  let row = 0;
  let column = 0;
  for (const card of cards) {
    const width = Math.min(card.width, columns);
    while (column + width > columns || !free(row, column, width, card.rows)) {
      column += 1;
      if (column + width > columns) {
        row += 1;
        column = 0;
      }
    }
    for (let down = 0; down < card.rows; down += 1) for (let across = 0; across < width; across += 1) taken.add(`${row + down}:${column + across}`);
    spots.set(card.id, { row, column, width });
    column += width;
  }
  return spots;
}

function gridPlaces(zone: DrawnZone, rowsOf: (id: string) => number, id: string, step: number): DropPlace[] {
  const cards = zone.cards.map((card) => ({ id: card.widget.id, width: card.widget.width, rows: rowsOf(card.widget.id) }));
  const own = cards.find((card) => card.id === id);
  const from = gridSpots(cards, zone.columns).get(id);
  if (!own || !from) return [];
  const goal = step < 0 ? from.column - 1 : from.column + from.width;
  const others = cards.filter((card) => card !== own);
  return Array.from({ length: others.length + 1 }, (_, at) => others.toSpliced(at, 0, own))
    .flatMap((order, at) => {
      const to = gridSpots(order, zone.columns).get(id);
      const lands = to && to.column !== from.column && to.column <= goal && goal < to.column + to.width;
      return lands ? [{ at, off: Math.abs(to.row - from.row) }] : [];
    })
    .sort((a, b) => a.off - b.off)
    .map(({ at }) => {
      const before = others[at]?.id ?? null;
      return { home: zone.home, column: zone.column, before, joins: before === null ? "previous" : "next" };
    });
}

export function drawnColumns(zone: DrawnZone, boxOf: (id: string) => Box): string[][] {
  const ids = zone.cards.map((card) => card.widget.id);
  if (zone.columns < 2) return [ids];
  const lefts = [...new Set(ids.map((id) => Math.round(boxOf(id).left)))].sort((a, b) => a - b);
  return lefts.map((left) => ids.filter((id) => Math.round(boxOf(id).left) === left || (Math.round(boxOf(id).left) < left && boxOf(id).right > left + 1)).sort((a, b) => boxOf(a).top - boxOf(b).top));
}

const nearest = (count: number, from: number) => Array.from({ length: count }, (_, at) => at).sort((a, b) => Math.abs(a - from) - Math.abs(b - from));

export function keyPlaces(zones: readonly DrawnZone[], boxOf: (id: string) => Box, rowsOf: (id: string) => number, id: string, key: Arrow): DropPlace[] {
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
  const inZone = zone.columns > 1 ? gridPlaces(zone, rowsOf, id, step) : [];
  if (inZone.length > 0) return inZone;
  const target = zones[at + step];
  if (!target) return [];
  const cards = (step < 0 ? drawnColumns(target, boxOf).at(-1) : drawnColumns(target, boxOf)[0]) ?? [];
  const level = cards.filter((one) => (boxOf(one).top + boxOf(one).bottom) / 2 < top).length;
  return nearest(cards.length + 1, level).map((spot) => {
    const card = cards[spot];
    return card === undefined ? placeIn(target, cards.length > 0 ? after(target, cards.at(-1)) : null, "previous") : placeIn(target, card, "next");
  });
}
