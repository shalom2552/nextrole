import { type Dashboard, type DrawnZone, type DropPlace, defaultDashboard, drawnLayout, dropCard, type Home, type Stack, type Widget, zonesOf } from "@nextrole/shared";
import { describe, expect, test } from "vitest";
import { type Arrow, type Box, keyPlaces, placeAt } from "./target";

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

  test("over the slot or outside the board nothing changes", () => {
    expect(placeAt("slot", 10, 10, boxes(row), "x")).toBeNull();
    expect(placeAt(null, 10, 10, boxes(row), "x")).toBeNull();
  });
});

const box = (left: number, top: number, bottom: number): Box => ({ left, top, right: left + 100, bottom });
const rowsOf = (all: Record<string, Box>) => (id: string) => Math.ceil(((all[id]?.bottom ?? 0) - (all[id]?.top ?? 0) + 10) / 10);
const named = (place: DropPlace | undefined) => place && `${place.home}:${place.column}:${place.before}`;
const firstKeys = (zones: DrawnZone[], all: Record<string, Box>, id: string) =>
  (["up", "down", "left", "right"] as Arrow[]).map((key) => named(keyPlaces(zones, boxes(all), rowsOf(all), id, key)[0]) ?? "-");

describe("key places", () => {
  test("in a 2-column Masonry main up and down give the drawn neighbor, left and right the place in the next column nearest the card's height", () => {
    const zones = [zone("left", 1, ["l1", "l2"]), zone("main", 2, ["a", "b", "c", "d", "e"]), zone("right", 1, ["r1", "r2"])];
    const all = { l1: box(0, 0, 150), l2: box(0, 160, 300), a: box(120, 0, 100), b: box(240, 0, 250), c: box(120, 110, 200), d: box(120, 210, 350), e: box(240, 260, 430), r1: box(360, 0, 150), r2: box(360, 160, 300) };
    expect(firstKeys(zones, all, "a")).toEqual(["-", "main:0:d", "left:0:l1", "main:0:c"]);
    expect(firstKeys(zones, all, "b")).toEqual(["-", "main:0:null", "main:0:a", "right:0:r1"]);
    expect(firstKeys(zones, all, "c")).toEqual(["main:0:a", "main:0:e", "left:0:l2", "main:0:b"]);
    expect(firstKeys(zones, all, "d")).toEqual(["main:0:c", "-", "left:0:l2", "main:0:null"]);
    expect(firstKeys(zones, all, "e")).toEqual(["main:0:b", "-", "main:0:d", "right:0:null"]);
  });

  test("in a 2-column Stacks main each arrow gives the drawn neighbor, and one Right reaches the Right Column", () => {
    const zones = [zone("left", 1, ["l1"]), zone("main", 1, ["a", "c"]), zone("main", 1, ["b", "d"], 1), zone("right", 1, ["r1"])];
    const all = { l1: box(0, 0, 150), a: box(120, 0, 100), c: box(120, 110, 300), b: box(240, 0, 200), d: box(240, 210, 300), r1: box(360, 0, 150) };
    expect(firstKeys(zones, all, "a")).toEqual(["-", "main:0:null", "left:0:l1", "main:1:b"]);
    expect(firstKeys(zones, all, "c")).toEqual(["main:0:a", "-", "left:0:null", "main:1:d"]);
    expect(firstKeys(zones, all, "b")).toEqual(["-", "main:1:null", "main:0:a", "right:0:r1"]);
    expect(firstKeys(zones, all, "d")).toEqual(["main:1:b", "-", "main:0:null", "right:0:null"]);
  });

  test("on one column only up and down move", () => {
    const all = { a: box(0, 0, 100), b: box(0, 110, 200) };
    expect(firstKeys([zone("main", 1, ["a", "b"])], all, "a")).toEqual(["-", "main:0:null", "-", "-"]);
  });

  test("up joins the card it passes above, down the card it passes below", () => {
    const zones = [zone("main", 1, ["a", "b", "c"])];
    const all = { a: box(0, 0, 100), b: box(0, 110, 200), c: box(0, 210, 300) };
    expect(keyPlaces(zones, boxes(all), rowsOf(all), "b", "up")[0]).toEqual({ home: "main", column: 0, before: "a", joins: "next" });
    expect(keyPlaces(zones, boxes(all), rowsOf(all), "b", "down")[0]).toEqual({ home: "main", column: 0, before: null, joins: "previous" });
  });

  test("a key step and a pointer drop to the same place give the same Dashboard", () => {
    const widget = (id: string, home: Home, stack: Stack = 0): Widget => ({ id, kind: "quiet", options: {}, width: 1, home, stack });
    const dashboard: Dashboard = {
      ...defaultDashboard,
      sides: "both",
      columns: 2,
      heights: "stacks",
      widgets: [widget("l1", "left"), widget("a", "main"), widget("b", "main", 1), widget("c", "main"), widget("d", "main", 1), widget("r1", "right")],
    };
    const zones = zonesOf(drawnLayout(dashboard, 4));
    const all = { l1: box(0, 0, 150), a: box(120, 0, 100), c: box(120, 110, 300), b: box(240, 0, 200), d: box(240, 210, 300), r1: box(360, 0, 150) };
    const key = keyPlaces(zones, boxes(all), rowsOf(all), "c", "right")[0];
    const pointer = placeAt({ zone: zones[2] as DrawnZone, card: "d" }, 280, 220, boxes(all), "c");
    const byKey = key && dropCard(dashboard, "c", key, 4);
    expect(byKey).not.toBeNull();
    expect(pointer && dropCard(dashboard, "c", pointer, 4)).toEqual(byKey);
  });
});
