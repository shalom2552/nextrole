import { DndContext, useDraggable, useSensors } from "@dnd-kit/core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { dragStart, grip } from "./drag-start";
import { usePressSensors } from "./press-sensors";

beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(() => {
  release(screen.getByRole("button"));
  act(() => vi.runAllTimers());
  vi.useRealTimers();
});

function Item({ onGrip }: { onGrip: boolean }) {
  const { attributes, listeners, setNodeRef } = useDraggable({ id: "item" });
  return <button type="button" ref={setNodeRef} {...(onGrip ? grip : {})} {...attributes} {...listeners} />;
}

function Board({ onGrip, onDragStart }: { onGrip: boolean; onDragStart: () => void }) {
  return (
    <DndContext sensors={useSensors(...usePressSensors())} onDragStart={onDragStart}>
      <Item onGrip={onGrip} />
    </DndContext>
  );
}

const at = (y: number) => ({ touches: [{ clientX: 100, clientY: y }] });

const finger = (y: number) => ({ pointerId: 1, isPrimary: true, button: 0, pointerType: "touch", clientX: 100, clientY: y });

function touchDown(item: HTMLElement) {
  fireEvent.pointerDown(item, finger(100));
  fireEvent.touchStart(item, at(100));
}

function release(item: HTMLElement) {
  fireEvent.pointerUp(item, finger(100));
  fireEvent.touchEnd(item);
}

function moveInsideSlop(item: HTMLElement) {
  act(() => {
    fireEvent.pointerMove(item, finger(100 + dragStart.distance + 1));
  });
}

test("a touch on a grip starts the drag on its first pointer move past the drag distance, with no hold and no touchmove", () => {
  const started = vi.fn();
  render(<Board onGrip onDragStart={started} />);
  const item = screen.getByRole("button");

  touchDown(item);
  moveInsideSlop(item);
  expect(started).toHaveBeenCalledTimes(1);
});

test("a tap on a grip starts no drag", () => {
  const started = vi.fn();
  render(<Board onGrip onDragStart={started} />);
  const item = screen.getByRole("button");

  touchDown(item);
  release(item);
  act(() => {
    vi.advanceTimersByTime(dragStart.delay * 2);
  });
  expect(started).not.toHaveBeenCalled();
});

test("a touch off a grip still waits for the hold", () => {
  const started = vi.fn();
  render(<Board onGrip={false} onDragStart={started} />);
  const item = screen.getByRole("button");

  touchDown(item);
  moveInsideSlop(item);
  expect(started).not.toHaveBeenCalled();
  act(() => {
    vi.advanceTimersByTime(dragStart.delay);
  });
  expect(started).toHaveBeenCalledTimes(1);
});
