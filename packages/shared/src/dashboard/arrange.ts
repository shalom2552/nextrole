import { type Band, type Columns, type Dashboard, dashboardWidgetLimit, type Heights, type Home, type Sides, type Stack, sameDashboard, stackChoices, type Widget } from "./model.js";

export interface DrawnCard {
  widget: Widget;
  width: 1 | 2 | 3;
  column: number;
  rank: number;
}

export interface DrawnMain {
  heights: Heights;
  columns: Columns;
  cards: DrawnCard[];
}

export type DrawnLayout =
  | { phone: true; cards: DrawnCard[] }
  | { phone: false; left: DrawnCard[] | null; right: DrawnCard[] | null; main: DrawnMain };

type Anchor = { before: string } | { after: string } | null;

const shownSides = (sides: Sides): { left: boolean; right: boolean } => ({
  left: sides === "left" || sides === "both",
  right: sides === "right" || sides === "both",
});

const isShown = (dashboard: Dashboard, home: Home): boolean => home === "main" || shownSides(dashboard.sides)[home];

const mainWidgets = (dashboard: Dashboard): Widget[] => dashboard.widgets.filter((widget) => widget.home === "main");

const lastColumn = (columns: number, stack: number): number => Math.min(stack, columns - 1);

function packRows(widgets: readonly Widget[], columns: number): DrawnCard[] {
  const cards: DrawnCard[] = [];
  let row = 0;
  let at = 0;
  for (const widget of widgets) {
    const width = Math.min(widget.width, columns) as DrawnCard["width"];
    const last = cards.at(-1);
    if (at + width > columns) {
      if (last) last.width = (last.width + columns - at) as DrawnCard["width"];
      row += 1;
      at = 0;
    }
    cards.push({ widget, width, column: at, rank: row });
    at += width;
    if (at === columns) {
      row += 1;
      at = 0;
    }
  }
  return cards;
}

function dealStacks(widgets: readonly Widget[], folded: readonly Widget[], columns: number): DrawnCard[] {
  const stacks: Widget[][] = Array.from({ length: columns }, () => []);
  for (const widget of widgets.toSorted((a, b) => a.stack - b.stack)) stacks[lastColumn(columns, widget.stack)]?.push(widget);
  for (const widget of folded) {
    const fewest = stacks.reduce((best, stack, at) => (stack.length < (stacks[best]?.length ?? 0) ? at : best), 0);
    stacks[fewest]?.push(widget);
  }
  return stacks.flatMap((stack, column) => stack.map((widget, rank) => ({ widget, width: 1 as const, column, rank })));
}

const columnCards = (widgets: readonly Widget[]): DrawnCard[] => widgets.map((widget, rank) => ({ widget, width: 1, column: 0, rank }));

function desktop(dashboard: Dashboard, columns: Columns): Extract<DrawnLayout, { phone: false }> {
  const sides = shownSides(dashboard.sides);
  const home = (side: "left" | "right") => (sides[side] ? columnCards(dashboard.widgets.filter((widget) => widget.home === side)) : null);
  const folded = dashboard.widgets.filter((widget) => !isShown(dashboard, widget.home));
  const own = mainWidgets(dashboard);
  const cards = dashboard.heights === "stacks" ? dealStacks(own, folded, columns) : packRows([...own, ...folded], columns);
  return { phone: false, left: home("left"), right: home("right"), main: { heights: dashboard.heights, columns, cards } };
}

const sideCount = (sides: Sides): number => ({ none: 0, left: 1, right: 1, both: 2 })[sides];

function readingOrder(layout: Extract<DrawnLayout, { phone: false }>): Widget[] {
  const zones = [layout.left ?? [], ...Array.from({ length: layout.main.columns }, (_, column) => layout.main.cards.filter((card) => card.column === column)), layout.right ?? []];
  return zones
    .flatMap((cards, zone) => cards.map((card) => ({ card, zone })))
    .sort((a, b) => a.card.rank - b.card.rank || a.zone - b.zone)
    .map(({ card }) => card.widget);
}

export function phoneOrder(dashboard: Dashboard): Widget[] {
  return readingOrder(desktop(dashboard, dashboard.columns));
}

const readsAsPhone = (main: DrawnMain): boolean => main.columns === 1 && main.heights === "stacks";

const drawnSides = (dashboard: Dashboard, fit: number): Dashboard => (fit >= 2 && fit - sideCount(dashboard.sides) < 1 ?{ ...dashboard, sides: "left" } : dashboard);

export function drawnLayout(dashboard: Dashboard, fit: number): DrawnLayout {
  if (fit < 2) return { phone: true, cards: columnCards(phoneOrder(dashboard)) };
  const shown = drawnSides(dashboard, fit);
  const layout = desktop(shown, Math.min(shown.columns, fit - sideCount(shown.sides)) as Columns);
  if (!readsAsPhone(layout.main)) return layout;
  const inMain = new Set(layout.main.cards.map((card) => card.widget));
  return { ...layout, main: { ...layout.main, cards: columnCards(phoneOrder(dashboard).filter((widget) => inMain.has(widget))) } };
}

function drawnStack(dashboard: Dashboard, widget: Widget): Stack {
  if (dashboard.heights !== "stacks") return 0;
  return (desktop(dashboard, dashboard.columns).main.cards.find((card) => card.widget.id === widget.id)?.column ?? 0) as Stack;
}

function stackFor(dashboard: Dashboard, widget: Widget, home: Home, stack: number): Stack {
  if (home !== "main") return 0;
  if (dashboard.heights !== "stacks") return widget.home === "main" ? widget.stack : 0;
  return Math.min(Math.max(0, Math.trunc(stack)), stackChoices.length - 1) as Stack;
}

function relocate(dashboard: Dashboard, id: string, home: Home, stack: number, anchor: Anchor): Dashboard {
  const widget = dashboard.widgets.find((other) => other.id === id);
  if (!widget) return dashboard;
  const anchorId = anchor && ("before" in anchor ? anchor.before : anchor.after);
  if (anchorId === id) return dashboard;
  const pinned = anchorId === null ? undefined : dashboard.widgets.find((other) => other.id === anchorId);
  const folded = pinned !== undefined && home === "main" && !isShown(dashboard, pinned.home);
  const placedStack = stackFor(dashboard, widget, home, pinned && folded ? drawnStack(dashboard, pinned) : stack);
  const placed: Widget = widget.home === home && widget.stack === placedStack ? widget : { ...widget, home, stack: placedStack };
  const rest = dashboard.widgets.filter((other) => other.id !== id);
  let at = pinned && !folded ? rest.indexOf(pinned) + (anchor && "after" in anchor ? 1 : 0) : -1;
  if (at < 0) at = rest.findLastIndex((other) => other.home === home) + 1 || rest.length;
  const next = { ...dashboard, widgets: rest.toSpliced(at, 0, placed) };
  return sameDashboard(next, dashboard) ? dashboard : next;
}

export function addCard(dashboard: Dashboard, widget: Widget, to?: { place: DropPlace; fit: number }): Dashboard {
  if (dashboard.widgets.length >= dashboardWidgetLimit) return dashboard;
  const added: Widget = { ...widget, home: "main", stack: fewestStack(dashboard) };
  const next = { ...dashboard, widgets: [...dashboard.widgets, added] };
  return (to && dropCard(next, added.id, to.place, to.fit)) ?? next;
}

function fewestStack(dashboard: Dashboard): Stack {
  if (dashboard.heights !== "stacks") return 0;
  const { cards } = desktop(dashboard, dashboard.columns).main;
  const counts = Array.from({ length: dashboard.columns }, (_, column) => cards.filter((card) => card.column === column).length);
  return counts.indexOf(Math.min(...counts)) as Stack;
}

export function removeCard(dashboard: Dashboard, id: string): Dashboard {
  const widgets = dashboard.widgets.filter((widget) => widget.id !== id);
  return widgets.length === dashboard.widgets.length ? dashboard : { ...dashboard, widgets };
}

export function setWidth(dashboard: Dashboard, id: string, width: 1 | 2): Dashboard {
  const at = dashboard.widgets.findIndex((widget) => widget.id === id);
  const widget = dashboard.widgets[at];
  if (!widget || widget.width === width) return dashboard;
  return { ...dashboard, widgets: dashboard.widgets.with(at, { ...widget, width }) };
}

function withMain(dashboard: Dashboard, ordered: readonly Widget[], stackOf: (widget: Widget, at: number) => Stack): Widget[] {
  let at = 0;
  return dashboard.widgets.map((widget) => {
    if (widget.home !== "main") return widget;
    const next = ordered[at] ?? widget;
    const stack = stackOf(next, at);
    at += 1;
    return next.stack === stack ? next : { ...next, stack };
  });
}

function evenColumns(dashboard: Dashboard): Map<Widget, number> {
  return new Map(packRows(mainWidgets(dashboard), dashboard.columns).map((card) => [card.widget, card.column]));
}

const stacksOrder = (dashboard: Dashboard, columns: Columns): Widget[] =>
  readingOrder({ phone: false, left: null, right: null, main: { heights: "stacks", columns, cards: dealStacks(mainWidgets(dashboard), [], columns) } });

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

export function setLayout(dashboard: Dashboard, change: { sides?: Sides; columns?: Columns; heights?: Heights; band?: Partial<Band> }): Dashboard {
  let next = change.band ? setBand(dashboard, change.band) : dashboard;
  if (change.sides !== undefined && change.sides !== next.sides) next = { ...next, sides: change.sides };
  if (change.heights !== undefined && change.heights !== next.heights) next = setHeights(next, change.heights);
  if (change.columns !== undefined && change.columns !== next.columns) next = setColumns(next, change.columns);
  return next;
}

export interface DrawnZone {
  home: Home;
  column: number;
  flow: boolean;
  cards: DrawnCard[];
}

export function zonesOf(layout: DrawnLayout): DrawnZone[] {
  if (layout.phone) return [{ home: "main", column: 0, flow: false, cards: layout.cards }];
  const side = (home: Home, cards: DrawnCard[] | null): DrawnZone[] => (cards ? [{ home, column: 0, flow: false, cards }] : []);
  const { main } = layout;
  const flow = main.heights !== "stacks" && main.columns > 1;
  const mains: DrawnZone[] = flow
    ? [{ home: "main", column: 0, flow, cards: main.cards }]
    : Array.from({ length: main.columns }, (_, column) => ({ home: "main", column, flow, cards: main.cards.filter((card) => card.column === column) }));
  return [...side("left", layout.left), ...mains, ...side("right", layout.right)];
}

export const drawnOrder = (layout: DrawnLayout): DrawnCard[] => zonesOf(layout).flatMap((zone) => zone.cards);

export interface DropPlace {
  home: Home;
  column: number;
  before: string | null;
}

export const samePlace = (a: DropPlace, b: DropPlace): boolean => a.home === b.home && a.column === b.column && a.before === b.before;

export const zoneAt = (zones: readonly DrawnZone[], at: { home: string; column: number }): DrawnZone | undefined =>
  zones.find((zone) => zone.home === at.home && zone.column === at.column);

export function placeOf(layout: DrawnLayout, id: string): DropPlace | null {
  for (const zone of zonesOf(layout)) {
    const at = zone.cards.findIndex((card) => card.widget.id === id);
    if (at >= 0) return { home: zone.home, column: zone.column, before: zone.cards[at + 1]?.widget.id ?? null };
  }
  return null;
}

function* dropTries(dashboard: Dashboard, id: string, zone: DrawnZone, before: string | null): Generator<Dashboard> {
  const others = zone.cards.map((card) => card.widget).filter((widget) => widget.id !== id);
  const at = before === null ? others.length : others.findIndex((widget) => widget.id === before);
  const next = others[at];
  const previous = others[at - 1];
  if (next) yield relocate(dashboard, id, next.home, next.stack, { before: next.id });
  if (previous) yield relocate(dashboard, id, previous.home, previous.stack, { after: previous.id });
  yield relocate(dashboard, id, zone.home, zone.column, next ? { before: next.id } : null);
}

export function dropCard(dashboard: Dashboard, id: string, place: DropPlace, fit: number): Dashboard | null {
  const zone = zoneAt(zonesOf(drawnLayout(dashboard, fit)), place);
  const others = zone?.cards.map((card) => card.widget.id).filter((one) => one !== id) ?? [];
  const at = place.before === null ? others.length : others.indexOf(place.before);
  const own = dashboard.widgets.find((widget) => widget.id === id);
  if (!zone || !own || at < 0) return null;
  const wanted = others.toSpliced(at, 0, id);
  const moves = (next: Dashboard) => {
    const moved = next.widgets.find((widget) => widget.id === id);
    return (moved?.home === own.home ? 0 : 2) + (moved?.stack === own.stack ? 0 : 1);
  };
  const shown = drawnSides(dashboard, fit);
  let best: Dashboard | null = null;
  for (const moved of dropTries(shown, id, zone, place.before)) {
    const next = moved === shown ? dashboard : { ...moved, sides: dashboard.sides };
    const landed = zoneAt(zonesOf(drawnLayout(next, fit)), place)?.cards ?? [];
    const exact = landed.length === wanted.length && landed.every((card, index) => card.widget.id === wanted[index]);
    if (exact && (best === null || moves(next) < moves(best))) best = next;
  }
  return best;
}
