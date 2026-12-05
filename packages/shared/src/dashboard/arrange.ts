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

export interface Slot {
  home: Home;
  stack: number;
  before: string | null;
}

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

const drawnSides = (dashboard: Dashboard, fit: number): Dashboard => (fit - sideCount(dashboard.sides) < 1 ? { ...dashboard, sides: "left" } : dashboard);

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

const groupOf = (dashboard: Dashboard, widget: Widget) => (other: Widget) =>
  other.home === widget.home && (widget.home !== "main" || dashboard.heights !== "stacks" || other.stack === widget.stack);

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

export function moveCard(dashboard: Dashboard, id: string, to: Slot): Dashboard {
  return relocate(dashboard, id, to.home, to.stack, to.before === null ? null : { before: to.before });
}

const slotAt = (dashboard: Dashboard, widget: Widget, before: string | null): Slot =>
  isShown(dashboard, widget.home) ? { home: widget.home, stack: widget.stack, before } : { home: "main", stack: drawnStack(dashboard, widget), before: null };

function slotAfter(dashboard: Dashboard, widget: Widget): Slot {
  const group = dashboard.widgets.filter(groupOf(dashboard, widget));
  return slotAt(dashboard, widget, group[group.indexOf(widget) + 1]?.id ?? null);
}

export function slotNear(dashboard: Dashboard, previous: string | null, next: string | null): Slot {
  const find = (id: string | null) => dashboard.widgets.find((widget) => widget.id === id);
  const after = find(next);
  if (after) return slotAt(dashboard, after, after.id);
  const before = find(previous);
  if (before) return slotAfter(dashboard, before);
  return { home: "main", stack: 0, before: null };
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
  stack: number;
  flow: boolean;
  cards: DrawnCard[];
}

export function zonesOf(layout: DrawnLayout): DrawnZone[] {
  if (layout.phone) return [{ home: "main", stack: 0, flow: false, cards: layout.cards }];
  const side = (home: Home, cards: DrawnCard[] | null): DrawnZone[] => (cards ? [{ home, stack: 0, flow: false, cards }] : []);
  const { main } = layout;
  const flow = main.heights !== "stacks" && main.columns > 1;
  const mains: DrawnZone[] = flow
    ? [{ home: "main", stack: 0, flow, cards: main.cards }]
    : Array.from({ length: main.columns }, (_, column) => ({ home: "main", stack: column, flow, cards: main.cards.filter((card) => card.column === column) }));
  return [...side("left", layout.left), ...mains, ...side("right", layout.right)];
}

export const drawnOrder = (layout: DrawnLayout): DrawnCard[] => zonesOf(layout).flatMap((zone) => zone.cards);

const stackBeside = (zone: DrawnZone, card: DrawnCard): number => (card.widget.home === "main" ? card.widget.stack : zone.stack);

function intoZone(dashboard: Dashboard, id: string, zone: DrawnZone, rank: number, fromRight: boolean): Dashboard {
  if (zone.flow) {
    const row = fromRight ? rank + 1 : rank;
    const first = zone.cards.find((card) => card.rank >= row && isShown(dashboard, card.widget.home) && card.widget.home === "main");
    return relocate(dashboard, id, "main", 0, first ? { before: first.widget.id } : null);
  }
  const target = zone.cards[rank];
  if (target) return relocate(dashboard, id, zone.home, stackBeside(zone, target), { before: target.widget.id });
  const last = zone.cards.findLast((card) => card.widget.home === "main");
  return relocate(dashboard, id, zone.home, last ? stackBeside(zone, last) : zone.stack, null);
}

export interface DropPlace {
  home: Home;
  column: number;
  before: string | null;
}

export const samePlace = (a: DropPlace, b: DropPlace): boolean => a.home === b.home && a.column === b.column && a.before === b.before;

const zoneAt = (layout: DrawnLayout, place: DropPlace): DrawnZone | undefined => zonesOf(layout).find((zone) => zone.home === place.home && zone.stack === place.column);

export function placeOf(layout: DrawnLayout, id: string): DropPlace | null {
  for (const zone of zonesOf(layout)) {
    const at = zone.cards.findIndex((card) => card.widget.id === id);
    if (at >= 0) return { home: zone.home, column: zone.stack, before: zone.cards[at + 1]?.widget.id ?? null };
  }
  return null;
}

function* dropTries(dashboard: Dashboard, id: string, zone: DrawnZone, before: string | null): Generator<Dashboard> {
  const others = zone.cards.filter((card) => card.widget.id !== id);
  const anchor = before === null ? others.at(-1) : others.find((card) => card.widget.id === before);
  if (anchor && !isShown(dashboard, anchor.widget.home)) yield relocate(dashboard, id, anchor.widget.home, anchor.widget.stack, before === null ? { after: anchor.widget.id } : { before });
  const beside = before === null ? others.findLast((card) => card.widget.home === "main") : anchor;
  yield relocate(dashboard, id, zone.home, beside ? stackBeside(zone, beside) : zone.stack, before === null ? null : { before });
}

export function dropCard(dashboard: Dashboard, id: string, place: DropPlace, fit: number): Dashboard | null {
  const layout = drawnLayout(dashboard, fit);
  const zone = zoneAt(layout, place);
  const others = zone?.cards.map((card) => card.widget.id).filter((one) => one !== id) ?? [];
  const at = place.before === null ? others.length : others.indexOf(place.before);
  if (!zone || at < 0) return null;
  if (layout.phone || (zone.home === "main" && readsAsPhone(layout.main))) return moveCard(dashboard, id, slotNear(dashboard, others[at - 1] ?? null, place.before));
  const wanted = others.toSpliced(at, 0, id);
  const shown = drawnSides(dashboard, fit);
  for (const moved of dropTries(shown, id, zone, place.before)) {
    const next = moved === shown ? dashboard : { ...moved, sides: dashboard.sides };
    const landed = zoneAt(drawnLayout(next, fit), place)?.cards ?? [];
    if (landed.length === wanted.length && landed.every((card, index) => card.widget.id === wanted[index])) return next;
  }
  return null;
}

function stepKey(dashboard: Dashboard, id: string, key: "up" | "down", orderOf: (dashboard: Dashboard) => Widget[]): Dashboard {
  const order = orderOf(dashboard);
  const at = order.findIndex((widget) => widget.id === id);
  if (at < 0) return dashboard;
  const nearest = order.toSorted((a, b) => Math.abs(order.indexOf(a) - at) - Math.abs(order.indexOf(b) - at));
  let best = dashboard;
  let bestAt = at;
  for (const other of nearest) {
    if (other.id === id) continue;
    for (const slot of [slotNear(dashboard, null, other.id), slotNear(dashboard, other.id, null)]) {
      const next = moveCard(dashboard, id, slot);
      const moved = orderOf(next).findIndex((widget) => widget.id === id);
      const nearer = key === "up" ? moved < at && (best === dashboard || moved > bestAt) : moved > at && (best === dashboard || moved < bestAt);
      if (nearer) {
        best = next;
        bestAt = moved;
      }
    }
  }
  return best;
}

const mainOrder = (layout: DrawnLayout): Widget[] => (layout.phone ? layout.cards : layout.main.cards).map((card) => card.widget);

export function moveByKey(dashboard: Dashboard, id: string, key: "up" | "down" | "left" | "right", fit: number): Dashboard {
  const vertical = key === "up" || key === "down";
  if (fit < 2) return vertical ? stepKey(dashboard, id, key, phoneOrder) : dashboard;
  const layout = drawnLayout(dashboard, fit);
  if (vertical && !layout.phone && readsAsPhone(layout.main) && mainOrder(layout).some((widget) => widget.id === id))
    return stepKey(dashboard, id, key, (next) => mainOrder(drawnLayout(next, fit)));
  const shown = drawnSides(dashboard, fit);
  const moved = moveShown(shown, id, key, fit);
  return moved === shown ? dashboard : { ...moved, sides: dashboard.sides };
}

function moveShown(dashboard: Dashboard, id: string, key: "up" | "down" | "left" | "right", fit: number): Dashboard {
  const layout = drawnLayout(dashboard, fit);
  if (layout.phone) return dashboard;
  const zones = zonesOf(layout);
  const at = zones.findIndex((zone) => zone.cards.some((card) => card.widget.id === id));
  const zone = zones[at];
  if (!zone) return dashboard;
  const index = zone.cards.findIndex((card) => card.widget.id === id);
  const card = zone.cards[index] as DrawnCard;
  const folded = (widget: Widget) => !isShown(dashboard, widget.home);
  const neighborAt = (step: number) => {
    const neighbor = zone.cards[index + step];
    return neighbor && folded(neighbor.widget) && !folded(card.widget) ? undefined : neighbor;
  };
  const toward = (step: number, neighbor: DrawnCard) =>
    relocate(dashboard, id, zone.home, stackBeside(zone, neighbor), step < 0 ? { before: neighbor.widget.id } : { after: neighbor.widget.id });
  if (zone.flow) {
    const step = key === "left" || key === "up" ? -1 : 1;
    const neighbor = neighborAt(step);
    if (neighbor) return toward(step, neighbor);
    const side = zones[at + step];
    return side ? intoZone(dashboard, id, side, card.rank, step < 0) : dashboard;
  }
  if (key === "up" || key === "down") {
    const step = key === "up" ? -1 : 1;
    const neighbor = neighborAt(step);
    return neighbor ? toward(step, neighbor) : dashboard;
  }
  const step = key === "left" ? -1 : 1;
  const target = zones[at + step];
  return target ? intoZone(dashboard, id, target, card.rank, step < 0) : dashboard;
}
