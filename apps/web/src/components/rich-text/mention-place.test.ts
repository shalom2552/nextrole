import { expect, test } from "vitest";
import { placeMention } from "./MentionList";

const view = { left: 0, top: 0, width: 360, height: 400 };
const caret = (top: number) => ({ top, bottom: top + 20, left: 100 });
const sizes = { natural: 300, width: 280, gutter: 16, gap: 4 };

test("with room below the caret the list opens below at its own height", () => {
  expect(placeMention({ caret: caret(40), view, ...sizes })).toEqual({ top: 64, left: 64, room: 320 });
});

test("near the bottom of a short visible area it opens above, capped to the room there and kept inside it", () => {
  const placed = placeMention({ caret: caret(300), view, ...sizes });
  expect(placed.room).toBe(280);
  expect(placed.top).toBe(16);
});

test("in the middle with too little room either way it opens on the roomier side, no taller than that room", () => {
  const placed = placeMention({ caret: caret(150), view: { ...view, top: 100, height: 300 }, ...sizes });
  expect(placed).toEqual({ top: 174, left: 64, room: 210 });
  expect(placed.top + placed.room).toBeLessThanOrEqual(400 - 16);
});

test("the list stays inside a visual viewport scrolled sideways", () => {
  const placed = placeMention({ caret: { top: 40, bottom: 60, left: 500 }, view: { left: 200, top: 0, width: 360, height: 400 }, ...sizes });
  expect(placed.left).toBe(264);
});
