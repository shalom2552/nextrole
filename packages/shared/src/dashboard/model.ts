import { dashboard as words } from "../copy/dashboard.js";
import { isUuid } from "../ids.js";
import { fail, isRecord, ok, type ParseResult } from "../parse.js";
import { parseWidgetOptions } from "./options.js";

export const sideChoices = ["none", "left", "right", "both"] as const;
export const columnChoices = [1, 2, 3] as const;
export const heightChoices = ["even", "masonry", "stacks"] as const;
export const homeChoices = ["left", "main", "right"] as const;
export const widthChoices = [1, 2, 3] as const;
export const stackChoices = [0, 1, 2] as const;
export const bandShowChoices = ["hidden", "greeting", "numbers", "buttons"] as const;
export const bandLookChoices = ["card", "page"] as const;
export const bandButtonChoices = [1, 2, 3] as const;

export type Sides = (typeof sideChoices)[number];
export type Columns = (typeof columnChoices)[number];
export type Heights = (typeof heightChoices)[number];
export type Home = (typeof homeChoices)[number];
export type Width = (typeof widthChoices)[number];
export type Stack = (typeof stackChoices)[number];

export interface Band {
  show: (typeof bandShowChoices)[number];
  look: (typeof bandLookChoices)[number];
  buttons: (typeof bandButtonChoices)[number];
}

export interface Widget {
  id: string;
  kind: string;
  options: Record<string, unknown>;
  width: Width;
  home: Home;
  stack: Stack;
}

export interface Dashboard {
  sides: Sides;
  columns: Columns;
  heights: Heights;
  band: Band;
  widgets: Widget[];
}

export const dashboardWidgetLimit = 40;

export const sideShown = (sides: Sides, home: Home): boolean => home !== "main" && (sides === "both" || sides === home);

const main = (n: number, kind: string, width: Width = 1): Widget => ({
  id: `0190a1b2-0068-7000-8000-00000000000${n}`,
  kind,
  options: {},
  width,
  home: "main",
  stack: 0,
});

export const defaultDashboard: Dashboard = {
  sides: "right",
  columns: 2,
  heights: "even",
  band: { show: "buttons", look: "card", buttons: 2 },
  widgets: [
    main(6, "reminders"),
    main(1, "followUpsDue"),
    main(4, "pipeline", 2),
    main(2, "waitingOnMe"),
    main(5, "recentInteractions"),
    { ...main(3, "quiet"), home: "right" },
  ],
};

const { errors } = words;
const { layout: layoutErrors } = errors;
const { names } = layoutErrors;

const kindPattern = /^[a-z][a-zA-Z0-9]{0,39}$/;

const isChoice = <T>(choices: readonly T[], value: unknown): value is T => choices.includes(value as T);

const readChoice = <T>(choices: readonly T[], value: unknown, name: string): ParseResult<T> =>
  isChoice(choices, value) ? ok(value) : fail(layoutErrors.choice(name, choices as readonly (string | number)[]));

function readWidget(value: unknown): ParseResult<Widget> {
  if (!isRecord(value)) return fail(layoutErrors.widget);
  const { id, kind, options, width, home, stack } = value;
  if (!isUuid(id)) return fail(errors.id);
  if (typeof kind !== "string" || !kindPattern.test(kind)) return fail(layoutErrors.kind);
  if (!isRecord(options)) return fail(errors.options);
  if (!isChoice(widthChoices, width)) return fail(layoutErrors.choice(names.width, widthChoices));
  if (!isChoice(homeChoices, home)) return fail(layoutErrors.choice(names.home, homeChoices));
  if (!isChoice(stackChoices, stack)) return fail(layoutErrors.choice(names.stack, stackChoices));
  return ok({ id, kind, options, width, home, stack });
}

export function readDashboard(stored: unknown): Dashboard {
  if (!isRecord(stored)) return defaultDashboard;
  const pick = <T>(choices: readonly T[], value: unknown, fallback: T): T => (isChoice(choices, value) ? value : fallback);
  const band = isRecord(stored.band) ? stored.band : {};
  const fallback = defaultDashboard.band;
  const widgets: Widget[] = [];
  if (Array.isArray(stored.widgets)) {
    const seen = new Set<string>();
    for (const entry of stored.widgets) {
      const widget = readWidget(entry);
      if (!widget.ok || seen.has(widget.value.id.toLowerCase())) continue;
      seen.add(widget.value.id.toLowerCase());
      widgets.push(widget.value);
    }
  }
  return {
    sides: pick(sideChoices, stored.sides, defaultDashboard.sides),
    columns: pick(columnChoices, stored.columns, defaultDashboard.columns),
    heights: pick(heightChoices, stored.heights, defaultDashboard.heights),
    band: {
      show: pick(bandShowChoices, band.show, fallback.show),
      look: pick(bandLookChoices, band.look, fallback.look),
      buttons: pick(bandButtonChoices, band.buttons, fallback.buttons),
    },
    widgets: Array.isArray(stored.widgets) ? widgets : defaultDashboard.widgets,
  };
}

function parseBand(input: unknown): ParseResult<Band> {
  if (!isRecord(input)) return fail(layoutErrors.band);
  const show = readChoice(bandShowChoices, input.show, names.show);
  if (!show.ok) return show;
  const look = readChoice(bandLookChoices, input.look, names.look);
  if (!look.ok) return look;
  const buttons = readChoice(bandButtonChoices, input.buttons, names.buttons);
  if (!buttons.ok) return buttons;
  return ok({ show: show.value, look: look.value, buttons: buttons.value });
}

function parseWidgets(input: unknown): ParseResult<Widget[]> {
  if (!Array.isArray(input)) return fail(layoutErrors.widgets);
  if (input.length > dashboardWidgetLimit) return fail(errors.full(dashboardWidgetLimit));
  const seen = new Set<string>();
  const widgets: Widget[] = [];
  for (const entry of input) {
    const widget = readWidget(entry);
    if (!widget.ok) return widget;
    if (seen.has(widget.value.id.toLowerCase())) return fail(layoutErrors.repeated);
    seen.add(widget.value.id.toLowerCase());
    const options = parseWidgetOptions(widget.value.kind, widget.value.options);
    if (!options.ok) return options;
    widgets.push({ ...widget.value, options: options.value });
  }
  return ok(widgets);
}

export function parseDashboard(input: unknown): ParseResult<Dashboard> {
  if (!isRecord(input)) return fail(layoutErrors.layout);
  const sides = readChoice(sideChoices, input.sides, names.sides);
  if (!sides.ok) return sides;
  const columns = readChoice(columnChoices, input.columns, names.columns);
  if (!columns.ok) return columns;
  const heights = readChoice(heightChoices, input.heights, names.heights);
  if (!heights.ok) return heights;
  const band = parseBand(input.band);
  if (!band.ok) return band;
  const widgets = parseWidgets(input.widgets);
  if (!widgets.ok) return widgets;
  return ok({ sides: sides.value, columns: columns.value, heights: heights.value, band: band.value, widgets: widgets.value });
}

function sameJson(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((item, at) => sameJson(item, b[at]));
  if (!isRecord(a) || !isRecord(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && sameJson(a[key], b[key]));
}

function lanes(dashboard: Dashboard): unknown[][] {
  const stacks = dashboard.heights === "stacks";
  const mainLanes = stacks ? stackChoices.length : 1;
  const stackOf = (widget: Widget) => (stacks && !sideShown(dashboard.sides, widget.home) ? widget.stack : 0);
  const laneOf = (widget: Widget) => (!sideShown(dashboard.sides, widget.home) ? 1 + stackOf(widget) : widget.home === "left" ? 0 : mainLanes + 1);
  const all: unknown[][] = Array.from({ length: mainLanes + 2 }, () => []);
  for (const widget of dashboard.widgets) all[laneOf(widget)]?.push({ ...widget, stack: stackOf(widget) });
  return all;
}

export const sameDashboard = (a: Dashboard, b: Dashboard): boolean =>
  a.sides === b.sides && a.columns === b.columns && a.heights === b.heights && sameJson(a.band, b.band) && sameJson(lanes(a), lanes(b));

export interface OptionsEdit {
  id: string;
  options: Record<string, unknown>;
}

export function parseOptionsEdit(input: unknown): ParseResult<OptionsEdit> {
  if (!isRecord(input)) return fail(errors.oneChange);
  const keys = Object.keys(input);
  if (keys.length !== 1) return fail(errors.oneChange);
  if (keys[0] !== "options") return fail(errors.unknownChange(String(keys[0])));
  const edit = input.options;
  if (!isRecord(edit) || !isUuid(edit.id)) return fail(errors.id);
  if (!isRecord(edit.options)) return fail(errors.options);
  return ok({ id: edit.id, options: edit.options });
}

export const refusalStatus = { gone: 404, invalid: 400 } as const;

export type EditResult = { ok: true; value: Dashboard } | { ok: false; refusal: keyof typeof refusalStatus; message: string };

export function setWidgetOptions(dashboard: Dashboard, id: string, options: Record<string, unknown>): EditResult {
  const at = dashboard.widgets.findIndex((widget) => widget.id === id);
  const widget = dashboard.widgets[at];
  if (!widget) return { ok: false, refusal: "gone", message: errors.gone };
  const read = parseWidgetOptions(widget.kind, options);
  if (!read.ok) return { ok: false, refusal: "invalid", message: read.message };
  const given = Object.entries(read.value);
  if (given.every(([key, value]) => Object.hasOwn(widget.options, key) && sameJson(widget.options[key], value))) return { ok: true, value: dashboard };
  const widgets = dashboard.widgets.with(at, { ...widget, options: { ...widget.options, ...read.value } });
  return { ok: true, value: { ...dashboard, widgets } };
}
