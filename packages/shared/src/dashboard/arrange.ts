import { type Band, type Columns, type Dashboard, dashboardWidgetLimit, type Heights, type Home, type Sides, type Stack, sameDashboard, sideShown, type Widget, type Width } from "./model.js";

export interface DrawnCard {
  widget: Widget;
  width: Width;
  column: number;
  rank: number;
}

export interface DrawnMain {
  heights: Heights;
  columns: Columns;
  cards: DrawnCard[];
}

export type DrawnLayout = { phone: true; cards: DrawnCard[] } | { phone: false; left: DrawnCard[] | null; right: DrawnCard[] | null; main: DrawnMain };

const mainWidgets = (dashboard: Dashboard): Widget[] => dashboard.widgets.filter((widget) => !sideShown(dashboard.sides, widget.home));

const lastColumn = (columns: number, stack: number): number => Math.min(stack, columns - 1);

export interface GridSpot {
  row: number;
  column: number;
  width: number;
}

export function placeGrid<T extends { width: number; rows: number }>(cards: readonly T[], columns: number, fill: boolean): (GridSpot & { card: T })[] {
  const taken = new Set<string>();
  const free = (row: number, column: number, width: number, rows: number) =>
    Array.from({ length: rows }, (_, down) => row + down).every((line) => Array.from({ length: width }, (_, across) => column + across).every((cell) => !taken.has(`${line}:${cell}`)));
  const spots: (GridSpot & { card: T })[] = [];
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
    const last = spots.at(-1);
    if (fill && last && row > last.row) last.width = columns - last.column;
    spots.push({ card, row, column, width });
    column += width;
  }
  return spots;
}

const packRows = (widgets: readonly Widget[], columns: number, fill: boolean): DrawnCard[] =>
  placeGrid(
    widgets.map((widget) => ({ widget, width: widget.width, rows: 1 })),
    columns,
    fill,
  ).map(({ card, row, column, width }) => ({ widget: card.widget, width: width as Width, column, rank: row }));

function dealStacks(widgets: readonly Widget[], columns: number): DrawnCard[] {
  const stacks: Widget[][] = Array.from({ length: columns }, () => []);
  for (const widget of widgets.toSorted((a, b) => a.stack - b.stack)) stacks[lastColumn(columns, widget.stack)]?.push(widget);
  return stacks.flatMap((stack, column) => stack.map((widget, rank) => ({ widget, width: 1 as const, column, rank })));
}

const columnCards = (widgets: readonly Widget[]): DrawnCard[] => widgets.map((widget, rank) => ({ widget, width: 1, column: 0, rank }));

function desktop(dashboard: Dashboard, columns: Columns): Extract<DrawnLayout, { phone: false }> {
  const home = (side: "left" | "right") => (sideShown(dashboard.sides, side) ? columnCards(dashboard.widgets.filter((widget) => widget.home === side)) : null);
  const own = mainWidgets(dashboard);
  const cards = dashboard.heights === "stacks" ? dealStacks(own, columns) : packRows(own, columns, dashboard.heights === "even");
  return { phone: false, left: home("left"), right: home("right"), main: { heights: dashboard.heights, columns, cards } };
}

const sideCount = (sides: Sides): number => ({ none: 0, left: 1, right: 1, both: 2 })[sides];

const drawnSides = (dashboard: Dashboard, fit: number): Dashboard => (fit >= 2 && fit - sideCount(dashboard.sides) < 1 ? { ...dashboard, sides: "left" } : dashboard);

export function drawnLayout(dashboard: Dashboard, fit: number): DrawnLayout {
  if (fit < 2) return { phone: true, cards: columnCards(phoneOrder(dashboard)) };
  const shown = drawnSides(dashboard, fit);
  return desktop(shown, Math.min(shown.columns, fit - sideCount(shown.sides)) as Columns);
}

export function addCard(dashboard: Dashboard, widget: Widget, to?: { place: DropPlace; fit: number }): Dashboard {
  if (dashboard.widgets.length >= dashboardWidgetLimit) return dashboard;
  const added: Widget = { ...widget, home: "main", stack: dashboard.heights === "stacks" ? fewestStack(mainWidgets(dashboard), dashboard.columns) : 0 };
  const next = { ...dashboard, widgets: [...dashboard.widgets, added] };
  return (to && dropCard(next, added.id, to.place, to.fit)) ?? next;
}

function fewestStack(widgets: readonly Widget[], columns: number): Stack {
  const counts = Array.from({ length: columns }, (_, column) => widgets.filter((widget) => lastColumn(columns, widget.stack) === column).length);
  return counts.indexOf(Math.min(...counts)) as Stack;
}

export function removeCard(dashboard: Dashboard, id: string): Dashboard {
  const widgets = dashboard.widgets.filter((widget) => widget.id !== id);
  return widgets.length === dashboard.widgets.length ? dashboard : { ...dashboard, widgets };
}

export function setWidth(dashboard: Dashboard, id: string, width: Width): Dashboard {
  const at = dashboard.widgets.findIndex((widget) => widget.id === id);
  const widget = dashboard.widgets[at];
  if (!widget || widget.width === width) return dashboard;
  return { ...dashboard, widgets: dashboard.widgets.with(at, { ...widget, width }) };
}

function withMain(dashboard: Dashboard, ordered: readonly Widget[], stackOf: (widget: Widget, at: number) => Stack): Widget[] {
  let at = 0;
  return dashboard.widgets.map((widget) => {
    if (sideShown(dashboard.sides, widget.home)) return widget;
    const next = ordered[at] ?? widget;
    const stack = stackOf(next, at);
    at += 1;
    return next.stack === stack ? next : { ...next, stack };
  });
}

function evenColumns(dashboard: Dashboard): Map<Widget, number> {
  return new Map(packRows(mainWidgets(dashboard), dashboard.columns, true).map((card) => [card.widget, card.column]));
}

const stacksOrder = (dashboard: Dashboard, columns: Columns): Widget[] =>
  dealStacks(mainWidgets(dashboard), columns)
    .toSorted((a, b) => a.rank - b.rank || a.column - b.column)
    .map((card) => card.widget);

const filled = (dashboard: Dashboard, columns: Columns): boolean => new Set(mainWidgets(dashboard).map((widget) => lastColumn(columns, widget.stack))).size === columns;

function stacksReading(dashboard: Dashboard): Widget[] {
  const own = mainWidgets(dashboard);
  const even = evenColumns(dashboard);
  if (own.every((widget) => widget.stack === even.get(widget))) return own;
  return stacksOrder(dashboard, dashboard.columns);
}

function setHeights(dashboard: Dashboard, heights: Heights): Dashboard {
  if (heights === "stacks") {
    const own = mainWidgets(dashboard);
    if (filled(dashboard, dashboard.columns) && stacksOrder(dashboard, dashboard.columns).every((widget, at) => widget === own[at])) return { ...dashboard, heights };
    const even = evenColumns(dashboard);
    return { ...dashboard, heights, widgets: withMain(dashboard, own, (widget) => (even.get(widget) ?? 0) as Stack) };
  }
  if (dashboard.heights === "stacks") return { ...dashboard, heights, widgets: withMain(dashboard, stacksReading(dashboard), (widget) => widget.stack) };
  return { ...dashboard, heights };
}

function setColumns(dashboard: Dashboard, columns: Columns): Dashboard {
  if (dashboard.heights !== "stacks" || filled(dashboard, columns)) return { ...dashboard, columns };
  return { ...dashboard, columns, widgets: withMain(dashboard, stacksOrder(dashboard, dashboard.columns), (_, at) => (at % columns) as Stack) };
}

function setBand(dashboard: Dashboard, change: Partial<Band>): Dashboard {
  const band = { ...dashboard.band, ...change };
  const same = band.show === dashboard.band.show && band.look === dashboard.band.look && band.buttons === dashboard.band.buttons;
  return same ? dashboard : { ...dashboard, band };
}

function setSides(dashboard: Dashboard, sides: Sides): Dashboard {
  const next = { ...dashboard, sides };
  if (dashboard.heights !== "stacks") return next;
  const dealt = mainWidgets(dashboard);
  const widgets = dashboard.widgets.map((widget) => {
    if (dealt.includes(widget) || sideShown(sides, widget.home)) return widget;
    const stack = fewestStack(dealt, dashboard.columns);
    const folded = widget.stack === stack ? widget : { ...widget, stack };
    dealt.push(folded);
    return folded;
  });
  return { ...next, widgets };
}

export function setLayout(dashboard: Dashboard, change: { sides?: Sides; columns?: Columns; heights?: Heights; band?: Partial<Band> }): Dashboard {
  let next = change.band ? setBand(dashboard, change.band) : dashboard;
  if (change.sides !== undefined && change.sides !== next.sides) next = setSides(next, change.sides);
  if (change.heights !== undefined && change.heights !== next.heights) next = setHeights(next, change.heights);
  if (change.columns !== undefined && change.columns !== next.columns) next = setColumns(next, change.columns);
  return next;
}

export interface DrawnZone {
  home: Home;
  column: number;
  columns: number;
  cards: DrawnCard[];
}

export function zonesOf(layout: DrawnLayout): DrawnZone[] {
  if (layout.phone) return [{ home: "main", column: 0, columns: 1, cards: layout.cards }];
  const side = (home: Home, cards: DrawnCard[] | null): DrawnZone[] => (cards ? [{ home, column: 0, columns: 1, cards }] : []);
  const { main } = layout;
  const mains: DrawnZone[] =
    main.heights !== "stacks"
      ? [{ home: "main", column: 0, columns: main.columns, cards: main.cards }]
      : Array.from({ length: main.columns }, (_, column) => ({ home: "main", column, columns: 1, cards: main.cards.filter((card) => card.column === column) }));
  return [...side("left", layout.left), ...mains, ...side("right", layout.right)];
}

export const drawnOrder = (layout: DrawnLayout): DrawnCard[] => zonesOf(layout).flatMap((zone) => zone.cards);

export function phoneOrder(dashboard: Dashboard): Widget[] {
  return drawnOrder(desktop(dashboard, dashboard.columns)).map((card) => card.widget);
}

export interface DropPlace {
  home: Home;
  column: number;
  before: string | null;
  joins: "previous" | "next";
}

export const samePlace = (a: DropPlace, b: DropPlace): boolean => a.home === b.home && a.column === b.column && a.before === b.before && a.joins === b.joins;

export const zoneAt = (zones: readonly DrawnZone[], at: { home: string; column: number }): DrawnZone | undefined => zones.find((zone) => zone.home === at.home && zone.column === at.column);

const sameLane = (a: Widget | undefined, b: Widget): boolean => a !== undefined && a.home === b.home && a.stack === b.stack;

export function placeOf(layout: DrawnLayout, id: string): DropPlace | null {
  for (const zone of zonesOf(layout)) {
    const cards = zone.cards.map((card) => card.widget);
    const at = cards.findIndex((widget) => widget.id === id);
    const own = cards[at];
    if (!own) continue;
    const next = cards[at + 1];
    const joins = !sameLane(cards[at - 1], own) && sameLane(next, own) ? "next" : "previous";
    return { home: zone.home, column: zone.column, before: next?.id ?? null, joins };
  }
  return null;
}

export function dropCard(dashboard: Dashboard, id: string, place: DropPlace, fit: number): Dashboard | null {
  const zone = zoneAt(zonesOf(drawnLayout(dashboard, fit)), place);
  const own = dashboard.widgets.find((widget) => widget.id === id);
  const others = zone?.cards.map((card) => card.widget).filter((widget) => widget !== own) ?? [];
  const at = place.before === null ? others.length : others.findIndex((widget) => widget.id === place.before);
  if (!zone || !own || at < 0) return null;
  const previous = others[at - 1];
  const next = others[at];
  const beside = (place.joins === "next" ? next : previous) ?? next ?? previous;
  const intoMain = beside ? !sideShown(dashboard.sides, beside.home) : zone.home === "main";
  const home = !intoMain ? (beside?.home ?? zone.home) : sideShown(dashboard.sides, own.home) ? "main" : own.home;
  const stack = beside?.stack ?? (zone.column as Stack);
  const placed = home === own.home && stack === own.stack ? own : { ...own, home, stack };
  const rest = dashboard.widgets.filter((widget) => widget !== own);
  const index = beside === undefined ? dashboard.widgets.indexOf(own) : rest.indexOf(beside) + (beside === next ? 0 : 1);
  const moved = { ...dashboard, widgets: rest.toSpliced(index, 0, placed) };
  const landed = zoneAt(zonesOf(drawnLayout(moved, fit)), place)?.cards.map((card) => card.widget.id) ?? [];
  if (
    landed.join() !==
    others
      .map((widget) => widget.id)
      .toSpliced(at, 0, id)
      .join()
  )
    return null;
  return sameDashboard(moved, dashboard) ? dashboard : moved;
}
