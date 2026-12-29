import { afterEach, beforeEach, expect, test } from "vitest";
import { watchKeyboard } from "./keyboard";

const root = document.documentElement;
const tall = { width: window.innerWidth, height: window.innerHeight };
let stop: () => void;

function resize(width: number, height: number) {
  Object.assign(window, { innerWidth: width, innerHeight: height });
  window.dispatchEvent(new Event("resize"));
}

beforeEach(() => {
  resize(360, 800);
  stop = watchKeyboard(window, root);
});

afterEach(() => {
  stop();
  resize(tall.width, tall.height);
});

const open = () => root.hasAttribute("data-keyboard");

test("the keyboard counts as open only while the window is much shorter than it was, focus or not", () => {
  expect(open()).toBe(false);

  resize(360, 400);
  expect(open()).toBe(true);

  resize(360, 800);
  expect(open()).toBe(false);
});

test("a small change of height, as a browser bar sliding, is not the keyboard", () => {
  resize(360, 740);
  expect(open()).toBe(false);
});

test("turning the phone starts again from the new height", () => {
  resize(800, 360);
  expect(open()).toBe(false);
});

test("stopping clears the mark", () => {
  resize(360, 400);
  stop();
  expect(open()).toBe(false);
  stop = () => undefined;
});
