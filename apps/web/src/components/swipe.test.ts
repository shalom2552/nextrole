import { expect, test } from "vitest";
import { pageTurn, swipeStep } from "./swipe";

const move = (dx: number, dy = 0, ms = 400, startX = 200) => swipeStep({ startX, width: 412, dx, dy, ms });

test("a long sideways move steps: left is next, right is previous", () => {
  expect(move(-80)).toBe(1);
  expect(move(80)).toBe(-1);
});

test("a short slow move does not step", () => {
  expect(move(-40, 0, 400)).toBeNull();
  expect(move(-63, 0, 1000)).toBeNull();
});

test("a short fast flick steps", () => {
  expect(move(-30, 0, 60)).toBe(1);
  expect(move(30, 0, 60)).toBe(-1);
  expect(move(-20, 0, 10)).toBeNull();
});

test("a move that is not clearly sideways does not step, however long", () => {
  expect(move(-120, 70)).toBeNull();
  expect(move(-120, 55)).toBe(1);
});

test("a move that starts by a screen edge is left to the browser's back gesture", () => {
  expect(move(120, 0, 400, 10)).toBeNull();
  expect(move(-120, 0, 400, 400)).toBeNull();
  expect(move(120, 0, 400, 24)).toBe(-1);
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
