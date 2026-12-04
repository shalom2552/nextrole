import { type Band, type Columns, type Dashboard, dashboardWidgetLimit, type Heights, type Home, type Sides, type Stack, type Widget } from "./model.js";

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
  for (const widget of widgets) stacks[lastColumn(columns, widget.stack)]?.push(widget);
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

export function drawnLayout(dashboard: Dashboard, fit: number): DrawnLayout {
  const room = fit - sideCount(dashboard.sides);
  if (room < 1) return { phone: true, cards: columnCards(phoneOrder(dashboard)) };
  return desktop(dashboard, Math.min(dashboard.columns, room) as Columns);
}

const stackFor = (dashboard: Dashboard, home: Home, stack: number): Stack =>
  home === "main" && dashboard.heights === "stacks" ? (Math.max(0, lastColumn(dashboard.columns, Math.trunc(stack))) as Stack) : 0;

const groupOf = (dashboard: Dashboard, widget: Widget) => (other: Widget) =>
  other.home === widget.home && (widget.home !== "main" || dashboard.heights !== "stacks" || lastColumn(dashboard.columns, other.stack) === lastColumn(dashboard.columns, widget.stack));

const groupIds = (dashboard: Dashboard, widgets: readonly Widget[], widget: Widget): string => widgets.filter(groupOf(dashboard, widget)).map((other) => other.id).join();

function relocate(dashboard: Dashboard, id: string, home: Home, stack: number, anchor: Anchor): Dashboard {
  const widget = dashboard.widgets.find((other) => other.id === id);
  if (!widget) return dashboard;
  const anchorId = anchor && ("before" in anchor ? anchor.before : anchor.after);
  if (anchorId === id) return dashboard;
  const placedStack = stackFor(dashboard, home, stack);
  const stays = widget.home === home && widget.stack === placedStack;
  const placed: Widget = stays ? widget : { ...widget, home, stack: placedStack };
  const rest = dashboard.widgets.filter((other) => other.id !== id);
  let at = anchorId === null ? -1 : rest.findIndex((other) => other.id === anchorId);
  if (at >= 0 && anchor && "after" in anchor) at += 1;
  if (at < 0) at = rest.findLastIndex((other) => other.home === home) + 1 || rest.length;
  const widgets = rest.toSpliced(at, 0, placed);
  if (stays && groupIds(dashboard, widgets, placed) === groupIds(dashboard, dashboard.widgets, widget)) return dashboard;
  return { ...dashboard, widgets };
}

export function moveCard(dashboard: Dashboard, id: string, to: Slot): Dashboard {
  return relocate(dashboard, id, to.home, to.stack, to.before === null ? null : { before: to.before });
}

function slotAfter(dashboard: Dashboard, widget: Widget): Slot {
  const home = isShown(dashboard, widget.home) ? widget.home : "main";
  const group = dashboard.widgets.filter(groupOf(dashboard, widget));
  return { home, stack: widget.stack, before: group[group.indexOf(widget) + 1]?.id ?? null };
}

export function slotNear(dashboard: Dashboard, previous: string | null, next: string | null): Slot {
  const find = (id: string | null) => dashboard.widgets.find((widget) => widget.id === id);
  const after = find(next);
  if (after) return { home: isShown(dashboard, after.home) ? after.home : "main", stack: after.stack, before: after.id };
  const before = find(previous);
  if (before) return slotAfter(dashboard, before);
  return { home: "main", stack: 0, before: null };
}

export function addCard(dashboard: Dashboard, widget: Widget, to?: Slot): Dashboard {
  if (dashboard.widgets.length >= dashboardWidgetLimit) return dashboard;
  const added: Widget = { ...widget, home: "main", stack: to ? widget.stack : fewestStack(dashboard) };
  const next = { ...dashboard, widgets: [...dashboard.widgets, added] };
  return to ? moveCard(next, added.id, to) : next;
}

function fewestStack(dashboard: Dashboard): Stack {
  if (dashboard.heights !== "stacks") return 0;
  const counts = Array.from({ length: dashboard.columns }, (_, column) => mainWidgets(dashboard).filter((widget) => lastColumn(dashboard.columns, widget.stack) === column).length);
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

function withMain(dashboard: Dashboard, ordered: readonly Widget[], stackOf: (at: number) => Stack): Widget[] {
  let at = 0;
  return dashboard.widgets.map((widget) => {
    if (widget.home !== "main") return widget;
    const next = ordered[at] ?? widget;
    const stack = stackOf(at);
    at += 1;
    return next.stack === stack ? next : { ...next, stack };
  });
}

function evenColumns(dashboard: Dashboard): Map<Widget, number> {
  return new Map(packRows(mainWidgets(dashboard), dashboard.columns).map((card) => [card.widget, card.column]));
}

function stacksReading(dashboard: Dashboard): Widget[] {
  const own = mainWidgets(dashboard);
  const even = evenColumns(dashboard);
  if (own.every((widget) => widget.stack === even.get(widget))) return own;
  return readingOrder({ phone: false, left: null, right: null, main: { heights: "stacks", columns: dashboard.columns, cards: dealStacks(own, [], dashboard.columns) } });
}

function setHeights(dashboard: Dashboard, heights: Heights): Dashboard {
  if (heights === "stacks") {
    const even = evenColumns(dashboard);
    const own = mainWidgets(dashboard);
    return { ...dashboard, heights, widgets: withMain(dashboard, own, (at) => (even.get(own[at] as Widget) ?? 0) as Stack) };
  }
  if (dashboard.heights === "stacks") return { ...dashboard, heights, widgets: withMain(dashboard, stacksReading(dashboard), () => 0) };
  return { ...dashboard, heights };
}

function setColumns(dashboard: Dashboard, columns: Columns): Dashboard {
  if (dashboard.heights !== "stacks") return { ...dashboard, columns };
  const reading = stacksReading(dashboard);
  return { ...dashboard, columns, widgets: withMain(dashboard, reading, (at) => (at % columns) as Stack) };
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

interface Zone {
  home: Home;
  stack: number;
  flow: boolean;
  cards: DrawnCard[];
}

function zonesOf(layout: Extract<DrawnLayout, { phone: false }>): Zone[] {
  const side = (home: Home, cards: DrawnCard[] | null): Zone[] => (cards ? [{ home, stack: 0, flow: false, cards }] : []);
  const { main } = layout;
  const flow = main.heights !== "stacks" && main.columns > 1;
  const mains: Zone[] = flow
    ? [{ home: "main", stack: 0, flow, cards: main.cards }]
    : Array.from({ length: main.columns }, (_, column) => ({ home: "main", stack: column, flow, cards: main.cards.filter((card) => card.column === column) }));
  return [...side("left", layout.left), ...mains, ...side("right", layout.right)];
}

const stackBeside = (zone: Zone, card: DrawnCard): number => (card.widget.home === "main" ? card.widget.stack : zone.stack);

function intoZone(dashboard: Dashboard, id: string, zone: Zone, rank: number, fromRight: boolean): Dashboard {
  if (zone.flow) {
    const row = fromRight ? rank + 1 : rank;
    const first = zone.cards.find((card) => card.rank >= row && isShown(dashboard, card.widget.home) && card.widget.home === "main");
    return relocate(dashboard, id, "main", 0, first ? { before: first.widget.id } : null);
  }
  const target = zone.cards[rank];
  return target ? relocate(dashboard, id, zone.home, stackBeside(zone, target), { before: target.widget.id }) : relocate(dashboard, id, zone.home, zone.stack, null);
}

function phoneKey(dashboard: Dashboard, id: string, key: "up" | "down"): Dashboard {
  const order = phoneOrder(dashboard);
  const at = order.findIndex((widget) => widget.id === id);
  if (at < 0) return dashboard;
  const nearest = order.toSorted((a, b) => Math.abs(order.indexOf(a) - at) - Math.abs(order.indexOf(b) - at));
  let best = dashboard;
  let bestAt = at;
  for (const other of nearest) {
    if (other.id === id) continue;
    for (const slot of [slotNear(dashboard, null, other.id), slotNear(dashboard, other.id, null)]) {
      const next = moveCard(dashboard, id, slot);
      const moved = phoneOrder(next).findIndex((widget) => widget.id === id);
      const nearer = key === "up" ? moved < at && (best === dashboard || moved > bestAt) : moved > at && (best === dashboard || moved < bestAt);
      if (nearer) {
        best = next;
        bestAt = moved;
      }
    }
  }
  return best;
}

export function moveByKey(dashboard: Dashboard, id: string, key: "up" | "down" | "left" | "right", fit: number): Dashboard {
  const layout = drawnLayout(dashboard, fit);
  if (layout.phone) return key === "up" || key === "down" ? phoneKey(dashboard, id, key) : dashboard;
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
