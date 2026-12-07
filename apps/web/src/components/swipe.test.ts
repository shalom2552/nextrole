import { expect, test } from "vitest";
import { byEdge, pageTurn } from "./swipe";

test("a move that starts by a screen edge is left to the browser's back gesture", () => {
  expect(byEdge(10, 412)).toBe(true);
  expect(byEdge(400, 412)).toBe(true);
  expect(byEdge(24, 412)).toBe(false);
});

const turn = (shift: number, speed = 0, dx = shift) => pageTurn({ shift, width: 400, dx, speed });

test("a page let go past half its width turns, short of half it stays", () => {
  expect(turn(-201)).toBe(1);
  expect(turn(201)).toBe(-1);
  expect(turn(-200)).toBeNull();
  expect(turn(150)).toBeNull();
});

test("a flick turns the page the way it goes, however short", () => {
  expect(turn(-30, -0.5)).toBe(1);
  expect(turn(30, 0.5)).toBe(-1);
  expect(turn(-20, -2)).toBeNull();
  expect(turn(-30, -0.3)).toBeNull();
});

test("a flick back against a long drag stays", () => {
  expect(turn(-300, 0.5, -300)).toBeNull();
  expect(turn(300, -0.5, 300)).toBeNull();
});
