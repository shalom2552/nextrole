import type { DrawnZone, Home, Stack } from "@nextrole/shared";
import { describe, expect, test } from "vitest";
import { type Box, placeAt } from "./target";

const zone = (home: Home, flow: boolean, ids: string[], stack: Stack = 0): DrawnZone => ({
  home,
  stack,
  flow,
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
  const grid = zone("main", true, ["a", "b", "c"]);
  const side = zone("right", false, ["a", "b"]);

  test("over a card in a flowing grid, the middle along x picks before or after", () => {
    expect(placeAt({ zone: grid, card: "b" }, 150, 70, boxes(row), "c")).toEqual({ home: "main", column: 0, before: "b" });
    expect(placeAt({ zone: grid, card: "a" }, 60, 5, boxes(row), "c")).toEqual({ home: "main", column: 0, before: "b" });
    expect(placeAt({ zone: grid, card: "b" }, 200, 5, boxes(row), "c")).toEqual({ home: "main", column: 0, before: null });
  });

  test("over a card in a column, the middle along y picks before or after", () => {
    expect(placeAt({ zone: side, card: "a" }, 90, 40, boxes(column), "x")).toEqual({ home: "right", column: 0, before: "a" });
    expect(placeAt({ zone: side, card: "a" }, 10, 60, boxes(column), "x")).toEqual({ home: "right", column: 0, before: "b" });
    expect(placeAt({ zone: side, card: "b" }, 10, 190, boxes(column), "x")).toEqual({ home: "right", column: 0, before: null });
  });

  test("after a card skips the dragged card", () => {
    expect(placeAt({ zone: side, card: "a" }, 10, 60, boxes(column), "b")).toEqual({ home: "right", column: 0, before: null });
  });

  test("past the last card of a zone is its end; a gap between cards changes nothing", () => {
    expect(placeAt({ zone: side, card: null }, 10, 300, boxes(column), "x")).toEqual({ home: "right", column: 0, before: null });
    expect(placeAt({ zone: side, card: null }, 10, 110, boxes(column), "x")).toBeNull();
    expect(placeAt({ zone: grid, card: null }, 300, 120, boxes(row), "x")).toEqual({ home: "main", column: 0, before: null });
    expect(placeAt({ zone: grid, card: null }, 110, 20, boxes(row), "x")).toBeNull();
  });

  test("an empty zone takes the card at its end", () => {
    expect(placeAt({ zone: zone("left", false, []), card: null }, 5, 5, boxes({}), "x")).toEqual({ home: "left", column: 0, before: null });
    expect(placeAt({ zone: zone("main", false, ["x"], 2), card: null }, 5, 5, boxes({}), "x")).toEqual({ home: "main", column: 2, before: null });
  });

  test("over the slot or outside the board nothing changes", () => {
    expect(placeAt("slot", 10, 10, boxes(row), "x")).toBeNull();
    expect(placeAt(null, 10, 10, boxes(row), "x")).toBeNull();
  });
});
