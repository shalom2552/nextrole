import { dashboardPresets, defaultDashboard, presetOf, type WidgetSpan } from "@nextrole/shared";
import { describe, expect, test } from "vitest";
import { type ColumnsShown, columnsAt, drawnSpans, spanAt } from "./DashboardGrid";

const mixed: WidgetSpan[] = [1, 1, 2, 3, 1, 2, 1, 1, 3, 2, 1];

function rows(spans: readonly number[], columns: number): number[][] {
  const all: number[][] = [[]];
  let used = 0;
  for (const span of spans) {
    if (used + span > columns) {
      all.push([]);
      used = 0;
    }
    all.at(-1)?.push(span);
    used += span;
  }
  return all;
}

const sum = (row: readonly number[]) => row.reduce((total, span) => total + span, 0);

test("the found layout fills its rows: Small then Medium on Wide Center", () => {
  const wideCenter = presetOf("wideCenter");
  expect(drawnSpans([1, 2], wideCenter, 3)).toEqual([1, 2]);
  expect(drawnSpans([1, 2], wideCenter, 2)).toEqual([2, 2]);
  expect(drawnSpans([1, 2], wideCenter, 1)).toEqual([1, 1]);
});

test("on Wide Left a Small Widget before a Medium one takes the whole row", () => {
  expect(drawnSpans([1, 2], presetOf("wideLeft"), 3)).toEqual([2, 2]);
});

test("on Three Even the last Widget of a row widens to fill it, and the last row may end short", () => {
  expect(drawnSpans(mixed, presetOf("threeEven"), 3)).toEqual([1, 2, 3, 3, 1, 2, 1, 2, 3, 2, 1]);
  expect(drawnSpans([1, 1, 2, 2], presetOf("threeEven"), 3)).toEqual([1, 2, 3, 2]);
  expect(drawnSpans([2, 1, 1], presetOf("threeEven"), 3)).toEqual([2, 1, 1]);
});

test("the default layout draws with no hole: three across then Pipeline beside Recent Interactions, two across with Quiet Threads widened and Recent Interactions ending short, then one column", () => {
  const spans = defaultDashboard.widgets.map((widget) => widget.span);
  const preset = presetOf(defaultDashboard.preset);

  expect(drawnSpans(spans, preset, 3)).toEqual([1, 1, 1, 2, 1]);
  expect(rows(drawnSpans(spans, preset, 3), 3)).toEqual([
    [1, 1, 1],
    [2, 1],
  ]);
  expect(rows(drawnSpans(spans, preset, 2), 2)).toEqual([[1, 1], [2], [2], [1]]);
  expect(drawnSpans(spans, preset, 1)).toEqual([1, 1, 1, 1, 1]);
  for (const shown of [1, 2, 3] as ColumnsShown[]) {
    const drawnRows = rows(drawnSpans(spans, preset, shown), shown);
    for (const row of drawnRows.slice(0, -1)) expect(sum(row)).toBe(shown);
  }
});

test("rows that already fill stay as asked", () => {
  expect(drawnSpans([1, 1, 1, 3, 2, 1], presetOf("threeEven"), 3)).toEqual([1, 1, 1, 3, 2, 1]);
  expect(drawnSpans([1, 1, 2], presetOf("twoEven"), 3)).toEqual([1, 1, 2]);
});

describe.each(dashboardPresets.map((preset) => preset.key))("%s", (key) => {
  const preset = presetOf(key);
  test.each([1, 2, 3] as ColumnsShown[])("at %i columns every row but the last is full, and only a row's last Widget widens", (shown) => {
    const columns = columnsAt(preset, shown).length;
    const asked = mixed.map((span) => spanAt(span, preset, shown));
    const drawn = drawnSpans(mixed, preset, shown);

    expect(drawn).toHaveLength(mixed.length);
    const drawnRows = rows(drawn, columns);
    for (const row of drawnRows.slice(0, -1)) expect(sum(row)).toBe(columns);
    expect(sum(drawnRows.at(-1) ?? [])).toBeLessThanOrEqual(columns);

    let at = 0;
    for (const row of drawnRows) {
      row.forEach((span, index) => {
        if (index < row.length - 1) expect(span).toBe(asked[at]);
        else expect(span).toBeGreaterThanOrEqual(asked[at] as number);
        at += 1;
      });
    }
    if (shown === 1) expect(drawn.every((span) => span === 1)).toBe(true);
  });
});
