import { fireEvent, render } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { usePeriodSlide } from "./period-slide";
import type { Step } from "./swipe";

const thisWeek = "2026-12-07";
const nextWeek = "2026-12-14";
const lastWeek = "2026-11-30";

function Host({ firstDay, goStep, toToday = () => {} }: { firstDay: string; goStep: (step: Step) => void; toToday?: () => void }) {
  const surface = useRef<HTMLDivElement>(null);
  const slide = usePeriodSlide(surface, firstDay, goStep);
  return (
    <>
      <div ref={surface} data-testid="surface">
        <div data-period="">
          <span data-testid="inside">{firstDay}</span>
        </div>
      </div>
      <button type="button" onClick={() => slide.step(1)}>
        Next
      </button>
      <button type="button" onClick={() => slide.to(thisWeek, toToday)}>
        Today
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
const side = (frame: Keyframe | undefined) => Math.sign(Number.parseFloat(String(frame?.translate)));
const slidesOut = (animate: ReturnType<typeof vi.fn>) => keyframes(animate).filter((frames) => frames.at(-1)?.opacity === 0);

function withMotion() {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
  document.documentElement.style.setProperty("--spacing-calendar-slide", "2rem");
  document.documentElement.style.fontSize = "16px";
  const animate = vi.fn(() => ({ cancel: vi.fn() }));
  Element.prototype.animate = animate as unknown as typeof Element.prototype.animate;
  return animate;
}

const twoFrames = () => {
  vi.advanceTimersToNextFrame();
  vi.advanceTimersToNextFrame();
};

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(Element.prototype, "animate");
  document.documentElement.removeAttribute("style");
});

test("a touch swipe goes one period, left forward and right back; a mouse drag does not", () => {
  const goStep = vi.fn();
  const shown = render(<Host firstDay={thisWeek} goStep={goStep} />);
  const surface = shown.getByTestId("surface");

  drag(surface, "touch", 300, 150);
  drag(surface, "touch", 150, 300);
  drag(surface, "mouse", 300, 150);
  expect(goStep.mock.calls).toEqual([[1], [-1]]);
});

test("a tap outside right after a swipe is not swallowed", () => {
  const shown = render(<Host firstDay={thisWeek} goStep={vi.fn()} />);
  drag(shown.getByTestId("surface"), "touch", 300, 150);
  const next = shown.getByRole("button", { name: "Next" });
  fireEvent.pointerDown(next, { ...touch, pointerId: 2 });
  expect(fireEvent.touchEnd(next)).toBe(true);
});

test("the period follows a sideways finger and settles back when let go short", () => {
  const animate = withMotion();
  const goStep = vi.fn();
  const shown = render(<Host firstDay={thisWeek} goStep={goStep} />);
  const part = shown.container.querySelector<HTMLElement>("[data-period]") as HTMLElement;

  fireEvent.pointerDown(shown.getByTestId("surface"), { ...touch, clientX: 200, clientY: 300 });
  fireEvent.pointerMove(window, { ...touch, clientX: 160, clientY: 301 });
  vi.advanceTimersToNextFrame();
  expect(part.style.translate).toBe("-40px");

  fireEvent.pointerMove(window, { ...touch, clientX: 190, clientY: 301 });
  fireEvent.pointerUp(window, { ...touch, clientX: 190, clientY: 301 });
  expect(goStep).not.toHaveBeenCalled();
  expect(part.style.translate).toBe("");
  expect(keyframes(animate).at(-1)?.at(-1)).toMatchObject({ translate: "0px", opacity: 1 });
});

test("a press inside that takes the pointer never turns into a swipe", () => {
  withMotion();
  const goStep = vi.fn();
  const shown = render(<Host firstDay={thisWeek} goStep={goStep} />);
  const part = shown.container.querySelector<HTMLElement>("[data-period]") as HTMLElement;

  fireEvent.pointerDown(shown.getByTestId("inside"), { ...touch, clientX: 300, clientY: 300 });
  fireEvent.gotPointerCapture(part, { pointerId: 1, bubbles: true });
  fireEvent.pointerMove(window, { ...touch, clientX: 200, clientY: 300 });
  vi.advanceTimersToNextFrame();
  fireEvent.pointerUp(window, { ...touch, clientX: 150, clientY: 300 });
  expect(goStep).not.toHaveBeenCalled();
  expect(part.style.translate).toBe("");
});

test("Next slides the period out before it goes, and a new period comes in from the side it lies on", () => {
  const animate = withMotion();
  const goStep = vi.fn();
  const shown = render(<Host firstDay={thisWeek} goStep={goStep} />);

  fireEvent.click(shown.getByRole("button", { name: "Next" }));
  expect(goStep).not.toHaveBeenCalled();
  expect(side(slidesOut(animate).at(-1)?.at(-1))).toBe(-1);
  twoFrames();
  expect(goStep.mock.calls).toEqual([[1]]);

  shown.rerender(<Host firstDay={nextWeek} goStep={goStep} />);
  expect(keyframes(animate).at(-1)?.[0]?.opacity).toBe(0);
  expect(side(keyframes(animate).at(-1)?.[0])).toBe(1);

  shown.rerender(<Host firstDay={lastWeek} goStep={goStep} />);
  expect(side(keyframes(animate).at(-1)?.[0])).toBe(-1);
});

test("leaving the page while a slide waits to go never goes", () => {
  withMotion();
  const goStep = vi.fn();
  const shown = render(<Host firstDay={thisWeek} goStep={goStep} />);

  fireEvent.click(shown.getByRole("button", { name: "Next" }));
  shown.unmount();
  twoFrames();
  expect(goStep).not.toHaveBeenCalled();
});

test("a finger lifted after the page is gone never goes", () => {
  const goStep = vi.fn();
  const shown = render(<Host firstDay={thisWeek} goStep={goStep} />);

  fireEvent.pointerDown(shown.getByTestId("surface"), { ...touch, clientX: 300, clientY: 300 });
  shown.unmount();
  fireEvent.pointerUp(window, { ...touch, clientX: 150, clientY: 300 });
  expect(goStep).not.toHaveBeenCalled();
});

test("Today pressed while Next still waits goes after it, with no second slide the other way", () => {
  const animate = withMotion();
  const calls: string[] = [];
  const shown = render(<Host firstDay={lastWeek} goStep={() => calls.push("next")} toToday={() => calls.push("today")} />);

  fireEvent.click(shown.getByRole("button", { name: "Next" }));
  fireEvent.click(shown.getByRole("button", { name: "Today" }));
  expect(slidesOut(animate)).toHaveLength(1);
  twoFrames();
  expect(calls).toEqual(["next"]);
  twoFrames();
  expect(calls).toEqual(["next", "today"]);
});

test("Today slides toward this period, and on this period it goes at once", () => {
  const animate = withMotion();
  const toToday = vi.fn();
  const shown = render(<Host firstDay={nextWeek} goStep={vi.fn()} toToday={toToday} />);

  fireEvent.click(shown.getByRole("button", { name: "Today" }));
  expect(side(slidesOut(animate).at(-1)?.at(-1))).toBe(1);
  twoFrames();
  expect(toToday).toHaveBeenCalledTimes(1);

  shown.rerender(<Host firstDay={thisWeek} goStep={vi.fn()} toToday={toToday} />);
  fireEvent.click(shown.getByRole("button", { name: "Today" }));
  expect(toToday).toHaveBeenCalledTimes(2);
});
