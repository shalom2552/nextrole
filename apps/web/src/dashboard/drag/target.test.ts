import { type Dashboard, type DrawnLayout, type DrawnZone, type DropPlace, defaultDashboard, drawnLayout, dropCard, type Home, type Stack, type Widget, zonesOf } from "@nextrole/shared";
import { describe, expect, test } from "vitest";
import { type Arrow, type Box, columnOf, keyPlaces, placeAt, scrollsToward } from "./target";

const zone = (home: Home, columns: number, ids: string[], stack: Stack = 0): DrawnZone => ({
  home,
  column: stack,
  columns,
  cards: ids.map((id, rank) => ({ widget: { id, kind: "quiet", options: {}, width: 1, home, stack }, width: 1, column: 0, rank })),
});

const row: Record<string, Box> = {
  a: { left: 0, top: 0, right: 100, bottom: 50 },
  b: { left: 120, top: 0, right: 220, bottom: 80 },
  c: { left: 0, top: 100, right: 100, bottom: 150 },
};
const column: Record<string, Box> = {
  a: { left: 0, top: 0, right: 100, bottom: 100 },
  b: { left: 0, top: 120, right: 100, bottom: 200 },
};
const boxes = (all: Record<string, Box>) => (id: string) => all[id] as Box;

describe("drop target", () => {
  const grid = zone("main", 2, ["a", "b", "c"]);
  const side = zone("right", 1, ["a", "b"]);

  test("over a card in a flowing grid, the middle along y picks before or after, wherever x is", () => {
    expect(placeAt({ zone: grid, card: "b" }, 210, 30, boxes(row), "c")).toEqual({ home: "main", column: 0, before: "b", joins: "next" });
    expect(placeAt({ zone: grid, card: "a" }, 10, 40, boxes(row), "c")).toEqual({ home: "main", column: 0, before: "b", joins: "previous" });
    expect(placeAt({ zone: grid, card: "b" }, 130, 60, boxes(row), "c")).toEqual({ home: "main", column: 0, before: null, joins: "previous" });
  });

  test("over a card in a column, the upper half lands before it and the lower half after it, joining that card", () => {
    expect(placeAt({ zone: side, card: "a" }, 90, 40, boxes(column), "x")).toEqual({ home: "right", column: 0, before: "a", joins: "next" });
    expect(placeAt({ zone: side, card: "a" }, 10, 60, boxes(column), "x")).toEqual({ home: "right", column: 0, before: "b", joins: "previous" });
    expect(placeAt({ zone: side, card: "b" }, 10, 190, boxes(column), "x")).toEqual({ home: "right", column: 0, before: null, joins: "previous" });
  });

  test("after a card skips the dragged card", () => {
    expect(placeAt({ zone: side, card: "a" }, 10, 60, boxes(column), "b")).toEqual({ home: "right", column: 0, before: null, joins: "previous" });
  });

  test("past the last card of a zone is its end; a gap between cards changes nothing", () => {
    expect(placeAt({ zone: side, card: null }, 10, 300, boxes(column), "x")).toEqual({ home: "right", column: 0, before: null, joins: "previous" });
    expect(placeAt({ zone: side, card: null }, 10, 110, boxes(column), "x")).toBeNull();
    expect(placeAt({ zone: grid, card: null }, 300, 120, boxes(row), "x")).toEqual({ home: "main", column: 0, before: null, joins: "previous" });
    expect(placeAt({ zone: grid, card: null }, 110, 20, boxes(row), "x")).toBeNull();
  });

  test("an empty zone takes the card at its end", () => {
    expect(placeAt({ zone: zone("left", 1, []), card: null }, 5, 5, boxes({}), "x")).toEqual({ home: "left", column: 0, before: null, joins: "previous" });
    expect(placeAt({ zone: zone("main", 1, ["x"], 2), card: null }, 5, 5, boxes({}), "x")).toEqual({ home: "main", column: 2, before: null, joins: "previous" });
  });

  test("with no hit nothing changes", () => {
    expect(placeAt(null, 10, 10, boxes(row), "x")).toBeNull();
  });
});

const box = (left: number, top: number, bottom: number): Box => ({ left, top, right: left + 100, bottom });
const rowsOf = (all: Record<string, Box>) => (id: string) => Math.ceil(((all[id]?.bottom ?? 0) - (all[id]?.top ?? 0) + 10) / 10);
const named = (place: DropPlace | undefined) => place && `${place.home}:${place.column}:${place.before}`;
const keys: Arrow[] = ["up", "down", "left", "right"];
const widget = (id: string, more: Partial<Widget> = {}): Widget => ({ id, kind: "quiet", options: {}, width: 1, home: "main", stack: 0, ...more });
const dashboardOf = (widgets: Widget[], more: Partial<Dashboard>): Dashboard => ({ ...defaultDashboard, sides: "none", ...more, widgets });
const firstKeys = (layout: DrawnLayout, all: Record<string, Box>, id: string) => keys.map((key) => named(keyPlaces(layout, boxes(all), rowsOf(all), id, key)[0]) ?? "-");

describe("pointer past the scroller", () => {
  const span = { top: 60, bottom: 780 };
  const scrolled = (scrollTop: number) => ({ scrollTop, clientHeight: 844, scrollHeight: 2000 });

  test("over the header or tab bar while the scroller can still scroll that way, it keeps aiming", () => {
    expect(scrollsToward(20, span, scrolled(300))).toBe(true);
    expect(scrollsToward(815, span, scrolled(300))).toBe(true);
  });

  test("past an end the scroller has reached, or beside it, it is off the board", () => {
    expect(scrollsToward(20, span, scrolled(0))).toBe(false);
    expect(scrollsToward(815, span, scrolled(1156))).toBe(false);
    expect(scrollsToward(400, span, scrolled(300))).toBe(false);
  });
});

describe("key places", () => {
  test("in a 2-column Masonry main up and down give the drawn neighbor, left and right the place in the next column nearest the card's height", () => {
    const sides = [widget("l1", { home: "left" }), widget("l2", { home: "left" }), widget("r1", { home: "right" }), widget("r2", { home: "right" })];
    const layout = drawnLayout(dashboardOf([...["a", "b", "c", "d", "e"].map((id) => widget(id)), ...sides], { sides: "both", columns: 2, heights: "masonry" }), 4);
    const all = { l1: box(0, 0, 150), l2: box(0, 160, 300), a: box(120, 0, 100), b: box(240, 0, 250), c: box(120, 110, 200), d: box(120, 210, 350), e: box(240, 260, 430), r1: box(360, 0, 150), r2: box(360, 160, 300) };
    expect(firstKeys(layout, all, "a")).toEqual(["-", "main:0:null", "left:0:l1", "main:0:c"]);
    expect(firstKeys(layout, all, "b")).toEqual(["-", "main:0:d", "main:0:a", "right:0:r1"]);
    expect(firstKeys(layout, all, "c")).toEqual(["main:0:a", "main:0:e", "left:0:l2", "main:0:b"]);
    expect(firstKeys(layout, all, "d")).toEqual(["main:0:c", "-", "left:0:l2", "main:0:null"]);
    expect(firstKeys(layout, all, "e")).toEqual(["main:0:b", "-", "main:0:d", "right:0:null"]);
  });

  const masonry = dashboardOf([widget("a"), widget("b"), widget("c"), widget("w", { width: 2 }), widget("d"), widget("e")], { columns: 3, heights: "masonry" });
  const tall: Record<string, number> = { a: 10, b: 20, c: 15, w: 10, d: 10, e: 10 };
  const rows = (id: string) => tall[id] ?? 1;
  const spot = (dashboard: Dashboard, id: string) => {
    const found = columnOf(drawnLayout(dashboard, 4), id, rows);
    return found && { column: found.column, place: found.ids.indexOf(id) + 1, count: found.ids.length };
  };
  const placed = (dashboard: Dashboard | null, id: string) => {
    const found = dashboard && spot(dashboard, id);
    return found && [found.column, found.place];
  };
  const step = (dashboard: Dashboard, id: string, key: Arrow) => {
    const place = keyPlaces(drawnLayout(dashboard, 4), boxes({}), rows, id, key)[0];
    return place ? dropCard(dashboard, id, place, 4) : null;
  };

  test("3-column Masonry with a wide card: the drawn columns and their counts follow the grid's placement", () => {
    expect(["a", "b", "c", "w", "d", "e"].map((id) => spot(masonry, id))).toEqual([
      { column: 0, place: 1, count: 3 },
      { column: 1, place: 1, count: 2 },
      { column: 2, place: 1, count: 2 },
      { column: 0, place: 2, count: 3 },
      { column: 2, place: 2, count: 2 },
      { column: 0, place: 3, count: 3 },
    ]);
  });

  test("3-column Masonry with a wide card: up and down stay in the card's column", () => {
    expect([placed(step(masonry, "a", "down"), "a"), placed(step(masonry, "e", "up"), "e"), placed(step(masonry, "d", "up"), "d"), placed(step(masonry, "c", "down"), "c")]).toEqual([
      [0, 2],
      [0, 2],
      [2, 1],
      [2, 1],
    ]);
  });

  test("3-column Masonry with a wide card: left and right land in the next column nearest the card's height", () => {
    const right = step(masonry, "a", "right");
    expect(right && spot(right, "a")?.column).toBe(1);
    const left = step(masonry, "d", "left");
    expect(left && spot(left, "d")?.column).toBe(1);
    const wide = step(masonry, "w", "right");
    expect(wide && spot(wide, "w")?.column).toBe(1);
  });

  test("Masonry: down past a wide card that holds the column goes to the nearest place under the card in a column it can keep", () => {
    const short = dashboardOf([widget("a"), widget("b"), widget("c"), widget("x"), widget("p", { width: 2 }), widget("r", { width: 2 }), widget("d")], { columns: 3, heights: "masonry" });
    const heights: Record<string, number> = { a: 200, b: 300, c: 250, x: 200, p: 400, r: 300, d: 100 };
    const of = (id: string) => heights[id] ?? 1;
    const layout = drawnLayout(short, 4);
    expect(columnOf(layout, "x", of)?.column).toBe(0);
    const place = keyPlaces(layout, boxes({}), of, "x", "down")[0];
    const moved = place && dropCard(short, "x", place, 4);
    const found = moved && columnOf(drawnLayout(moved, 4), "x", of);
    expect(found && [found.column, found.ids.indexOf("x") + 1]).toEqual([2, 2]);
  });

  test("Even rows: right never lands on a row the card fills from its own column or one to its left", () => {
    const even = dashboardOf([...["a", "b", "c", "d", "e", "f"].map((id) => widget(id)), widget("p", { width: 3 }), widget("g"), widget("x")], { columns: 3 });
    const place = keyPlaces(drawnLayout(even, 4), boxes({}), () => 1, "x", "right")[0];
    const moved = place && dropCard(even, "x", place, 4);
    const found = moved && columnOf(drawnLayout(moved, 4), "x", () => 1);
    expect(found && [found.column, found.ids.indexOf("x") + 1]).toEqual([2, 2]);
  });

  test("left and right reach a place whose left edge is past the card's, even when no place covers the next column", () => {
    const even = dashboardOf([widget("p", { width: 3 }), widget("q"), widget("r", { width: 2 })], { columns: 3 });
    const go = (dashboard: Dashboard | null, key: Arrow) => {
      const place = dashboard && keyPlaces(drawnLayout(dashboard, 4), boxes({}), () => 1, "q", key)[0];
      return place ? dropCard(dashboard, "q", place, 4) : null;
    };
    const right = go(even, "right");
    expect(right && columnOf(drawnLayout(right, 4), "q", () => 1)?.column).toBe(2);
    const left = go(right, "left");
    expect(left && columnOf(drawnLayout(left, 4), "q", () => 1)?.column).toBe(0);
  });

  test("Even rows: right on a card the fill widened goes to the next row's place, not past the zone", () => {
    const even = dashboardOf([widget("a"), widget("b", { width: 2 }), widget("c"), widget("d")], { columns: 2 });
    expect(keys.map((key) => named(keyPlaces(drawnLayout(even, 4), boxes({}), () => 1, "a", key)[0]) ?? "-")).toEqual(["-", "main:0:c", "-", "-"]);
    expect(keys.map((key) => named(keyPlaces(drawnLayout(even, 4), boxes({}), () => 1, "c", key)[0]) ?? "-")).toEqual(["main:0:a", "-", "-", "main:0:null"]);
  });

  test("in a 2-column Stacks main each arrow gives the drawn neighbor, and one Right reaches the Right Column", () => {
    const layout = drawnLayout(
      dashboardOf([widget("l1", { home: "left" }), widget("a"), widget("b", { stack: 1 }), widget("c"), widget("d", { stack: 1 }), widget("r1", { home: "right" })], { sides: "both", columns: 2, heights: "stacks" }),
      4,
    );
    const all = { l1: box(0, 0, 150), a: box(120, 0, 100), c: box(120, 110, 300), b: box(240, 0, 200), d: box(240, 210, 300), r1: box(360, 0, 150) };
    expect(firstKeys(layout, all, "a")).toEqual(["-", "main:0:null", "left:0:l1", "main:1:b"]);
    expect(firstKeys(layout, all, "c")).toEqual(["main:0:a", "-", "left:0:null", "main:1:d"]);
    expect(firstKeys(layout, all, "b")).toEqual(["-", "main:1:null", "main:0:a", "right:0:r1"]);
    expect(firstKeys(layout, all, "d")).toEqual(["main:1:b", "-", "main:0:null", "right:0:null"]);
  });

  test("on one column only up and down move", () => {
    const all = { a: box(0, 0, 100), b: box(0, 110, 200) };
    expect(firstKeys(drawnLayout(dashboardOf([widget("a"), widget("b")], { columns: 1 }), 4), all, "a")).toEqual(["-", "main:0:null", "-", "-"]);
  });

  test("up joins the card it passes above, down the card it passes below", () => {
    const layout = drawnLayout(dashboardOf([widget("a"), widget("b"), widget("c")], { columns: 1 }), 4);
    const all = { a: box(0, 0, 100), b: box(0, 110, 200), c: box(0, 210, 300) };
    expect(keyPlaces(layout, boxes(all), rowsOf(all), "b", "up")[0]).toEqual({ home: "main", column: 0, before: "a", joins: "next" });
    expect(keyPlaces(layout, boxes(all), rowsOf(all), "b", "down")[0]).toEqual({ home: "main", column: 0, before: null, joins: "previous" });
  });

  test("a key step and a pointer drop to the same place give the same Dashboard", () => {
    const dashboard = dashboardOf([widget("l1", { home: "left" }), widget("a"), widget("b", { stack: 1 }), widget("c"), widget("d", { stack: 1 }), widget("r1", { home: "right" })], {
      sides: "both",
      columns: 2,
      heights: "stacks",
    });
    const layout = drawnLayout(dashboard, 4);
    const zones = zonesOf(layout);
    const all = { l1: box(0, 0, 150), a: box(120, 0, 100), c: box(120, 110, 300), b: box(240, 0, 200), d: box(240, 210, 300), r1: box(360, 0, 150) };
    const key = keyPlaces(layout, boxes(all), rowsOf(all), "c", "right")[0];
    const pointer = placeAt({ zone: zones[2] as DrawnZone, card: "d" }, 280, 220, boxes(all), "c");
    const byKey = key && dropCard(dashboard, "c", key, 4);
    expect(byKey).not.toBeNull();
    expect(pointer && dropCard(dashboard, "c", pointer, 4)).toEqual(byKey);
  });
});
