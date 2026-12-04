import { expect, test } from "vitest";
import { matchesChord } from "./chord";

const keyDown = (init: KeyboardEventInit) => new KeyboardEvent("keydown", init);

test("Shift with a plain letter is not that letter's key, while ? and / still match with Shift held", () => {
  expect(matchesChord(keyDown({ key: "T", code: "KeyT", shiftKey: true }), { key: "t" })).toBe(false);
  expect(matchesChord(keyDown({ key: "D", code: "KeyD", shiftKey: true }), { key: "d" })).toBe(false);
  expect(matchesChord(keyDown({ key: "t", code: "KeyT" }), { key: "t" })).toBe(true);
  expect(matchesChord(keyDown({ key: "?", code: "Slash", shiftKey: true }), { key: "?" })).toBe(true);
  expect(matchesChord(keyDown({ key: "/", code: "Digit7", shiftKey: true }), { key: "/" })).toBe(true);
});

test("on a Hebrew layout the physical key stands in for a letter", () => {
  expect(matchesChord(keyDown({ key: "ל", code: "KeyK", ctrlKey: true }), { key: "k", mod: true })).toBe(true);
  expect(matchesChord(keyDown({ key: "ז", code: "KeyZ", ctrlKey: true }), { key: "z", mod: true })).toBe(true);
  expect(matchesChord(keyDown({ key: "ז", code: "KeyZ", ctrlKey: true, shiftKey: true }), { key: "z", mod: true, shift: true })).toBe(true);
  expect(matchesChord(keyDown({ key: "ב", code: "KeyC" }), { key: "c" })).toBe(true);
  expect(matchesChord(keyDown({ key: "ב", code: "KeyC" }), { key: "b" })).toBe(false);
  expect(matchesChord(keyDown({ key: "/", code: "KeyQ" }), { key: "/" })).toBe(true);
  expect(matchesChord(keyDown({ key: "/", code: "KeyQ" }), { key: "q" })).toBe(false);
});
