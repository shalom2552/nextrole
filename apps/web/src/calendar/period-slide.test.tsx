import { fireEvent, render } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { usePeriodSlide } from "./period-slide";
import type { Step } from "./swipe";

function Host({ period, go }: { period: string; go: (step: Step) => void }) {
  const surface = useRef<HTMLDivElement>(null);
  const slide = usePeriodSlide(surface, period, go);
  return (
    <>
      <div ref={surface} data-testid="surface">
        <div data-period="">
          <span data-testid="inside">{period}</span>
        </div>
      </div>
      <button type="button" onClick={() => slide(1)}>
        Next
      </button>
    </>
  );
}

const touch = { pointerId: 1, pointerType: "touch", isPrimary: true, button: 0 };

function drag(surface: Element, pointerType: string, from: number, to: number) {
  fireEvent.pointerDown(surface, { ...touch, pointerType, clientX: from, clientY: 300 });
  fireEvent.pointerMove(window, { ...touch, pointerType, clientX: (from + to) / 2, clientY: 302 });
  fireEvent.pointerUp(window, { ...touch, pointerType, clientX: to, clientY: 305 });
}

const keyframes = (animate: ReturnType<typeof vi.fn>) => animate.mock.calls.map(([frames]) => frames as Keyframe[]);

function withMotion() {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
  const animate = vi.fn(() => ({ cancel: vi.fn() }));
  Element.prototype.animate = animate as unknown as typeof Element.prototype.animate;
  return animate;
}

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(Element.prototype, "animate");
});

test("a touch swipe goes one period, left forward and right back; a mouse drag does not", () => {
  const go = vi.fn();
  const shown = render(<Host period="a" go={go} />);
  const surface = shown.getByTestId("surface");

  drag(surface, "touch", 300, 150);
  drag(surface, "touch", 150, 300);
  drag(surface, "mouse", 300, 150);
  expect(go.mock.calls).toEqual([[1], [-1]]);
});

test("a tap outside right after a swipe is not swallowed", () => {
  const shown = render(<Host period="a" go={vi.fn()} />);
  drag(shown.getByTestId("surface"), "touch", 300, 150);
  const next = shown.getByRole("button", { name: "Next" });
  fireEvent.pointerDown(next, { ...touch, pointerId: 2 });
  expect(fireEvent.touchEnd(next)).toBe(true);
});

test("the period follows a sideways finger and settles back when let go short", () => {
  const animate = withMotion();
  const go = vi.fn();
  const shown = render(<Host period="a" go={go} />);
  const part = shown.container.querySelector<HTMLElement>("[data-period]") as HTMLElement;

  fireEvent.pointerDown(shown.getByTestId("surface"), { ...touch, clientX: 200, clientY: 300 });
  fireEvent.pointerMove(window, { ...touch, clientX: 160, clientY: 301 });
  vi.advanceTimersToNextFrame();
  expect(part.style.translate).toBe("-40px");

  fireEvent.pointerMove(window, { ...touch, clientX: 190, clientY: 301 });
  fireEvent.pointerUp(window, { ...touch, clientX: 190, clientY: 301 });
  expect(go).not.toHaveBeenCalled();
  expect(part.style.translate).toBe("");
  expect(keyframes(animate).at(-1)?.at(-1)).toMatchObject({ translate: "0px", opacity: 1 });
});

test("a press inside that takes the pointer never turns into a swipe", () => {
  withMotion();
  const go = vi.fn();
  const shown = render(<Host period="a" go={go} />);
  const part = shown.container.querySelector<HTMLElement>("[data-period]") as HTMLElement;

  fireEvent.pointerDown(shown.getByTestId("inside"), { ...touch, clientX: 300, clientY: 300 });
  fireEvent.gotPointerCapture(part, { pointerId: 1, bubbles: true });
  fireEvent.pointerMove(window, { ...touch, clientX: 200, clientY: 300 });
  vi.advanceTimersToNextFrame();
  fireEvent.pointerUp(window, { ...touch, clientX: 150, clientY: 300 });
  expect(go).not.toHaveBeenCalled();
  expect(part.style.translate).toBe("");
});

test("Next slides the period out before it goes, and the new period comes in from the side it went to", () => {
  const animate = withMotion();
  const go = vi.fn();
  const shown = render(<Host period="b" go={go} />);

  fireEvent.click(shown.getByRole("button", { name: "Next" }));
  expect(go).not.toHaveBeenCalled();
  expect(keyframes(animate).at(-1)?.at(-1)).toMatchObject({ opacity: 0 });
  expect(String(keyframes(animate).at(-1)?.at(-1)?.translate)).toContain("- 1 *");
  vi.advanceTimersToNextFrame();
  vi.advanceTimersToNextFrame();
  expect(go.mock.calls).toEqual([[1]]);

  shown.rerender(<Host period="c" go={go} />);
  expect(keyframes(animate).at(-1)?.[0]).toMatchObject({ opacity: 0 });
  expect(String(keyframes(animate).at(-1)?.[0]?.translate)).toContain("calc(1 *");

  shown.rerender(<Host period="a" go={go} />);
  expect(String(keyframes(animate).at(-1)?.[0]?.translate)).toContain("calc(-1 *");
});
