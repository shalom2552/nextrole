import { createEvent, fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { dragStart } from "./drag-start";
import { type Press, type PressEnd, pressOn } from "./press";

let root: HTMLElement;
let handle: HTMLElement;

beforeEach(() => {
  vi.useFakeTimers();
  root = document.createElement("div");
  handle = document.createElement("button");
  root.append(handle);
  document.body.append(root);
  Object.assign(root, { setPointerCapture: vi.fn() });
});

afterEach(() => {
  root.remove();
  vi.useRealTimers();
});

interface Pressed {
  press: Press;
  lifts: number;
  moves: [number, number][];
  ends: PressEnd[];
}

function pressDown(pointerType: "mouse" | "touch", lifts = true, instant = false): Pressed {
  const pressed: Pressed = { press: { end: () => undefined, lifted: () => false }, lifts: 0, moves: [], ends: [] };
  const off = new AbortController();
  handle.addEventListener(
    "pointerdown",
    (event) => {
      off.abort();
      pressed.press = pressOn(
        event as PointerEvent,
        root,
        {
          lift: () => {
            pressed.lifts += 1;
            return lifts;
          },
          move: (x, y) => pressed.moves.push([x, y]),
          end: (how) => pressed.ends.push(how),
        },
        { instant },
      );
    },
    { signal: off.signal },
  );
  fireEvent.pointerDown(handle, { pointerId: 1, isPrimary: true, button: 0, pointerType, clientX: 100, clientY: 100 });
  return pressed;
}

const moveTo = (x: number, y: number, pointerId = 1) => fireEvent.pointerMove(window, { pointerId, clientX: x, clientY: y });

function touch(type: "touchmove" | "touchend") {
  const event = createEvent(type, handle, { cancelable: true });
  fireEvent(handle, event);
  return event.defaultPrevented;
}

test("a mouse press lifts once it moves past the drag distance, follows the pointer and drops on release", () => {
  const pressed = pressDown("mouse");

  moveTo(100 + dragStart.distance, 100);
  expect([pressed.lifts, pressed.press.lifted()]).toEqual([0, false]);

  moveTo(100 + dragStart.distance + 1, 100);
  moveTo(140, 130);
  expect([pressed.lifts, pressed.press.lifted()]).toEqual([1, true]);
  expect(root.setPointerCapture).toHaveBeenCalledWith(1);
  expect(pressed.moves).toEqual([
    [100 + dragStart.distance + 1, 100],
    [140, 130],
  ]);

  fireEvent.pointerUp(window, { pointerId: 1, clientX: 140, clientY: 130 });
  moveTo(200, 200);
  expect(pressed.ends).toEqual(["drop"]);
  expect(pressed.moves).toHaveLength(2);
});

test("a mouse press released before the drag distance ends with a drop and never lifts", () => {
  const pressed = pressDown("mouse");

  moveTo(102, 102);
  fireEvent.pointerUp(window, { pointerId: 1, clientX: 102, clientY: 102 });

  expect([pressed.lifts, pressed.ends]).toEqual([0, ["drop"]]);
});

test("a touch lifts after the hold, small moves inside the tolerance do not stop it, and it follows after", () => {
  const pressed = pressDown("touch");

  moveTo(100 + dragStart.tolerance, 100);
  vi.advanceTimersByTime(dragStart.delay - 1);
  expect(pressed.lifts).toBe(0);
  expect(pressed.moves).toEqual([]);

  vi.advanceTimersByTime(1);
  expect([pressed.lifts, pressed.press.lifted()]).toEqual([1, true]);
  expect(root.setPointerCapture).toHaveBeenCalledWith(1);

  moveTo(160, 100);
  expect(pressed.moves).toEqual([[160, 100]]);
  expect(pressed.ends).toEqual([]);
});

test("a touch that moves past the tolerance before the hold ends back and never lifts, so the page scrolls", () => {
  const pressed = pressDown("touch");

  moveTo(100, 100 + dragStart.tolerance + 1);
  vi.advanceTimersByTime(dragStart.delay * 2);

  expect([pressed.lifts, pressed.ends, pressed.moves]).toEqual([0, ["back"], []]);
  expect(touch("touchmove")).toBe(false);
});

test("a lifted touch cancels its touchmove and the touchend that follows the drop, so the release clicks nothing", () => {
  const pressed = pressDown("touch");
  vi.advanceTimersByTime(dragStart.delay);

  expect(touch("touchmove")).toBe(true);
  fireEvent.pointerUp(window, { pointerId: 1 });
  expect(pressed.ends).toEqual(["drop"]);
  expect(touch("touchend")).toBe(true);
  expect(touch("touchend")).toBe(false);
});

test("a touch released before the hold leaves its touchend alone, so a tap still clicks", () => {
  const pressed = pressDown("touch");

  expect(touch("touchmove")).toBe(false);
  fireEvent.pointerUp(window, { pointerId: 1 });
  expect(touch("touchend")).toBe(false);
  vi.advanceTimersByTime(dragStart.delay);
  expect([pressed.lifts, pressed.ends]).toEqual([0, ["drop"]]);
});

test("a touch press keeps the long-press menu shut and a mouse press does not", () => {
  pressDown("touch");
  expect(fireEvent.contextMenu(handle)).toBe(false);
  fireEvent.pointerUp(window, { pointerId: 1 });

  pressDown("mouse");
  expect(fireEvent.contextMenu(handle)).toBe(true);
});

test("a native drag of a link or image under the press is stopped", () => {
  pressDown("mouse");
  expect(fireEvent.dragStart(handle)).toBe(false);
  fireEvent.pointerUp(window, { pointerId: 1 });
  expect(fireEvent.dragStart(handle)).toBe(true);
});

test("pointercancel, lost capture and a window blur each end a lifted press back", () => {
  const ways = [() => fireEvent.pointerCancel(window, { pointerId: 1 }), () => fireEvent(root, new Event("lostpointercapture")), () => fireEvent.blur(window)];
  for (const way of ways) {
    const pressed = pressDown("mouse");
    moveTo(150, 150);
    way();
    expect(pressed.ends).toEqual(["back"]);
  }
});

test("another pointer's moves and release are not this press's", () => {
  const pressed = pressDown("mouse");

  moveTo(150, 150, 2);
  fireEvent.pointerUp(window, { pointerId: 2 });

  expect([pressed.lifts, pressed.ends]).toEqual([0, []]);
});

test("ending from outside ends once with the given way, and the pointer does nothing after", () => {
  const pressed = pressDown("mouse");
  moveTo(150, 150);

  pressed.press.end("back");
  pressed.press.end("gone");
  moveTo(170, 170);
  fireEvent.pointerUp(window, { pointerId: 1 });

  expect([pressed.ends, pressed.moves]).toEqual([["back"], [[150, 150]]]);
});

test("ending a touch from outside before the hold stops the lift", () => {
  const pressed = pressDown("touch");

  pressed.press.end("gone");
  vi.advanceTimersByTime(dragStart.delay);

  expect([pressed.lifts, pressed.ends]).toEqual([0, ["gone"]]);
});

test("a lift the caller refuses ends back with nothing captured", () => {
  const pressed = pressDown("mouse", false);

  moveTo(150, 150);

  expect([pressed.lifts, pressed.press.lifted(), pressed.ends, pressed.moves]).toEqual([1, false, ["back"], []]);
  expect(root.setPointerCapture).not.toHaveBeenCalled();
});

test("a lift clears the text selection, and a selection made while lifted is cleared again", () => {
  handle.textContent = "Widget";
  const select = () => document.getSelection()?.selectAllChildren(handle);
  pressDown("mouse");
  select();

  moveTo(150, 150);
  expect(document.getSelection()?.toString()).toBe("");

  select();
  fireEvent(document, new Event("selectionchange"));
  expect(document.getSelection()?.toString()).toBe("");
  fireEvent.pointerUp(window, { pointerId: 1 });
});

test("a touch press asked to lift at once lifts on the press, follows the finger and holds the page still", () => {
  const pressed = pressDown("touch", true, true);

  expect([pressed.lifts, pressed.press.lifted()]).toEqual([1, true]);
  expect(root.setPointerCapture).toHaveBeenCalledWith(1);
  moveTo(100, 140);
  expect(pressed.moves).toEqual([[100, 140]]);
  expect(touch("touchmove")).toBe(true);

  fireEvent.pointerUp(window, { pointerId: 1, clientX: 100, clientY: 140 });
  expect(touch("touchend")).toBe(true);
  vi.advanceTimersByTime(dragStart.delay);
  expect([pressed.lifts, pressed.ends]).toEqual([1, ["drop"]]);
});

test("a touch on a grip lifts on its first move past the drag distance, with no hold", () => {
  handle.setAttribute("data-grip", "");
  const pressed = pressDown("touch");

  moveTo(100, 100 + dragStart.distance + 1);
  expect([pressed.lifts, pressed.press.lifted(), pressed.ends]).toEqual([1, true, []]);
  expect(root.setPointerCapture).toHaveBeenCalledWith(1);
  moveTo(100, 160);
  expect(pressed.moves).toEqual([
    [100, 100 + dragStart.distance + 1],
    [100, 160],
  ]);
});

test("a tap on a grip never lifts, even after the hold time", () => {
  handle.setAttribute("data-grip", "");
  const pressed = pressDown("touch");

  vi.advanceTimersByTime(dragStart.delay * 2);
  expect(pressed.lifts).toBe(0);
  fireEvent.pointerUp(window, { pointerId: 1, clientX: 100, clientY: 100 });
  expect([pressed.lifts, pressed.ends]).toEqual([0, ["drop"]]);
});
