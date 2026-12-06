import { type DrawnLayout, type DrawnZone, type DropPlace, type GridSpot, placeGrid, zoneAt, zonesOf } from "@nextrole/shared";
import { dashboardScrollerSelector } from "../../components/page-scroller";

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export type Hit = { zone: DrawnZone; card: string | null } | null;

export type Arrow = "up" | "down" | "left" | "right";

export function placeAt(hit: Hit, x: number, y: number, boxOf: (id: string) => Box, dragged: string): DropPlace | null {
  if (hit === null) return null;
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

const landings = "[data-drop-slot], [data-widget-id]";

export function overBoard(root: Element, x: number, y: number): boolean {
  const over = document.elementFromPoint(x, y);
  const page = root.closest(dashboardScrollerSelector);
  return over !== null && page !== null && (page.contains(over) || over.contains(page));
}

export interface Scrolled {
  scrollTop: number;
  clientHeight: number;
  scrollHeight: number;
}

export function scrollsToward(y: number, span: { top: number; bottom: number }, scroller: Scrolled): boolean {
  if (y < span.top) return scroller.scrollTop > 0;
  return y >= span.bottom && scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 1;
}

export function hitAt(root: Element, zones: readonly DrawnZone[], x: number, y: number): Hit {
  const over = document.elementFromPoint(x, y);
  const target = over && root.contains(over) ? over.closest<HTMLElement>(`${landings}, [data-zone]`) : nearestLanding(root, x, y);
  if (!target || !root.contains(target)) return null;
  if (target.dataset.dropSlot !== undefined) return null;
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
  const slot = root.querySelector("[data-drop-slot]");
  return (id) => {
    const shown = cells.get(id) ?? slot;
    return shown ? placed(shown) : none;
  };
}

export type RowsOf = (id: string) => number;

export function drawnRows(root: Element): RowsOf {
  const cells = new Map([...root.querySelectorAll<HTMLElement>("[data-widget-id]")].map((cell) => [cell.dataset.widgetId, cell]));
  const slot = root.querySelector<HTMLElement>("[data-drop-slot]");
  return (id) => {
    const shown = cells.get(id) ?? slot;
    return Number(shown?.style.getPropertyValue("--card-rows")) || 1;
  };
}

const fills = (layout: DrawnLayout): boolean => !layout.phone && layout.main.heights === "even";

function spotsIn(zone: DrawnZone, ids: readonly string[], rowsOf: RowsOf, fill: boolean): Map<string, GridSpot> {
  const widths = new Map(zone.cards.map((card) => [card.widget.id, card.widget.width]));
  return new Map(placeGrid(ids.map((id) => ({ id, width: widths.get(id) ?? 1, rows: rowsOf(id) })), zone.columns, fill).map((spot) => [spot.card.id, spot]));
}

const idsOf = (zone: DrawnZone): string[] => zone.cards.map((card) => card.widget.id);

export function drawnColumns(zone: DrawnZone, rowsOf: RowsOf, fill: boolean): string[][] {
  const ids = idsOf(zone);
  if (zone.columns < 2) return [ids];
  const spots = spotsIn(zone, ids, rowsOf, fill);
  const covers = (id: string, column: number) => {
    const spot = spots.get(id);
    return spot !== undefined && spot.column <= column && column < spot.column + spot.width;
  };
  return Array.from({ length: zone.columns }, (_, column) => ids.filter((id) => covers(id, column)).sort((a, b) => (spots.get(a)?.row ?? 0) - (spots.get(b)?.row ?? 0)));
}

function gridPlaces(zone: DrawnZone, rowsOf: RowsOf, fill: boolean, id: string, key: Arrow): DropPlace[] {
  const ids = idsOf(zone);
  const from = spotsIn(zone, ids, rowsOf, fill).get(id);
  if (!from) return [];
  const goal = key === "left" ? from.column - 1 : from.column + from.width;
  const rows = rowsOf(id);
  const vertical = key === "up" || key === "down";
  if (!vertical && (goal < 0 || goal >= zone.columns)) return [];
  const fits = (to: GridSpot) => {
    const kept = to.column === from.column;
    if (key === "up") return kept ? to.row < from.row : to.row + rows <= from.row;
    if (key === "down") return kept ? to.row > from.row : to.row >= from.row + rows;
    return key === "left" ? to.column < from.column : to.column > from.column;
  };
  const others = ids.filter((one) => one !== id);
  const moved = (to: GridSpot) => Number(to.column !== from.column);
  const misses = (to: GridSpot) => Number(!vertical && !(to.column <= goal && goal < to.column + to.width));
  const away = (to: GridSpot) => Math.abs(to.row - from.row);
  return Array.from({ length: others.length + 1 }, (_, at) => ({ at, to: spotsIn(zone, others.toSpliced(at, 0, id), rowsOf, fill).get(id) }))
    .flatMap(({ at, to }) => (to && fits(to) ? [{ at, to }] : []))
    .sort((a, b) => moved(a.to) - moved(b.to) || misses(a.to) - misses(b.to) || away(a.to) - away(b.to) || Math.abs(a.to.column - from.column) - Math.abs(b.to.column - from.column))
    .map(({ at }) => {
      const before = others[at] ?? null;
      return { home: zone.home, column: zone.column, before, joins: before === null ? "previous" : "next" };
    });
}

const nearest = (count: number, from: number) => Array.from({ length: count }, (_, at) => at).sort((a, b) => Math.abs(a - from) - Math.abs(b - from));

export function keyPlaces(layout: DrawnLayout, boxOf: (id: string) => Box, rowsOf: RowsOf, id: string, key: Arrow): DropPlace[] {
  const zones = zonesOf(layout);
  const fill = fills(layout);
  const at = zones.findIndex((zone) => zone.cards.some((card) => card.widget.id === id));
  const zone = zones[at];
  if (!zone) return [];
  const placeIn = (target: DrawnZone, before: string | null, joins: DropPlace["joins"]): DropPlace => ({ home: target.home, column: target.column, before, joins });
  const after = (target: DrawnZone, card: string | undefined) => {
    const ids = idsOf(target).filter((one) => one !== id);
    return ids[ids.indexOf(card ?? "") + 1] ?? null;
  };
  const vertical = key === "up" || key === "down";
  if (zone.columns > 1) {
    const inZone = gridPlaces(zone, rowsOf, fill, id, key);
    if (inZone.length > 0 || vertical) return inZone;
  } else if (vertical) {
    const column = idsOf(zone);
    const index = column.indexOf(id);
    if (key === "up") return column.slice(0, index).reverse().map((card) => placeIn(zone, card, "next"));
    return column.slice(index + 1).map((card) => placeIn(zone, after(zone, card), "previous"));
  }
  const step = key === "left" ? -1 : 1;
  const target = zones[at + step];
  if (!target) return [];
  const columns = drawnColumns(target, rowsOf, fill);
  const cards = (step < 0 ? columns.at(-1) : columns[0]) ?? [];
  const top = boxOf(id).top;
  const level = cards.filter((one) => (boxOf(one).top + boxOf(one).bottom) / 2 < top).length;
  return nearest(cards.length + 1, level).map((spot) => {
    const card = cards[spot];
    return card === undefined ? placeIn(target, cards.length > 0 ? after(target, cards.at(-1)) : null, "previous") : placeIn(target, card, "next");
  });
}

export function columnOf(layout: DrawnLayout, id: string, rowsOf: RowsOf): { zone: DrawnZone; column: number; ids: string[] } | null {
  for (const zone of zonesOf(layout)) {
    if (!zone.cards.some((card) => card.widget.id === id)) continue;
    const columns = drawnColumns(zone, rowsOf, fills(layout));
    const column = columns.findIndex((one) => one.includes(id));
    return { zone, column, ids: columns[column] ?? [] };
  }
  return null;
}
