import { fireEvent, render } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { type SlideAt, useSlide } from "./slide";
import type { Step } from "./swipe";

const thisWeek = "2026-12-07";
const nextWeek = "2026-12-14";
const lastWeek = "2026-11-30";

interface HostProps {
  firstDay: SlideAt;
  goStep: (step: Step) => void;
  toToday?: () => void;
  from?: SlideAt;
  can?: (step: Step) => boolean;
}

function Host({ firstDay, goStep, toToday = () => {}, from, can }: HostProps) {
  const surface = useRef<HTMLDivElement>(null);
  const slide = useSlide(surface, firstDay, goStep, { from, can });
  return (
    <>
      <div ref={surface} data-testid="surface">
        <div data-slide="">
          <span data-testid="inside">{firstDay}</span>
          <input aria-label="Text" />
          <div role="radiogroup" aria-label="Choices" aria-orientation="horizontal" />
          <div data-testid="strip" style={{ overflowX: "auto", overflowY: "hidden" }} />
          <div data-testid="row" style={{ touchAction: "pan-y" }} />
        </div>
      </div>
      <button type="button" onClick={() => slide.step(1)}>
        Next
      </button>
      <button type="button" onClick={() => slide.to(thisWeek, toToday)}>
        Today
      </button>
      <button type="button" onClick={() => slide.stay()}>
        Stay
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
  document.documentElement.style.setProperty("--spacing-slide", "2rem");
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
  const part = shown.container.querySelector<HTMLElement>("[data-slide]") as HTMLElement;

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
  const part = shown.container.querySelector<HTMLElement>("[data-slide]") as HTMLElement;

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

test("a drag that starts on something that moves or scrolls sideways itself never slides or steps", () => {
  withMotion();
  const goStep = vi.fn();
  const shown = render(<Host firstDay={thisWeek} goStep={goStep} />);
  const part = shown.container.querySelector<HTMLElement>("[data-slide]") as HTMLElement;

  for (const start of [shown.getByRole("textbox"), shown.getByRole("radiogroup"), shown.getByTestId("strip"), shown.getByTestId("row")]) {
    fireEvent.pointerDown(start, { ...touch, clientX: 300, clientY: 300 });
    fireEvent.pointerMove(window, { ...touch, clientX: 200, clientY: 300 });
    vi.advanceTimersToNextFrame();
    expect(part.style.translate).toBe("");
    fireEvent.pointerUp(window, { ...touch, clientX: 150, clientY: 300 });
  }
  expect(goStep).not.toHaveBeenCalled();

  fireEvent.pointerDown(shown.getByTestId("inside"), { ...touch, clientX: 300, clientY: 300 });
  fireEvent.pointerMove(window, { ...touch, clientX: 200, clientY: 300 });
  vi.advanceTimersToNextFrame();
  expect(part.style.translate).toBe("-100px");
});

test("a drag that starts upright stays a scroll, however sideways it turns later", () => {
  withMotion();
  const goStep = vi.fn();
  const shown = render(<Host firstDay={thisWeek} goStep={goStep} />);
  const part = shown.container.querySelector<HTMLElement>("[data-slide]") as HTMLElement;

  fireEvent.pointerDown(shown.getByTestId("surface"), { ...touch, clientX: 300, clientY: 300 });
  fireEvent.pointerMove(window, { ...touch, clientX: 298, clientY: 320 });
  fireEvent.pointerMove(window, { ...touch, clientX: 150, clientY: 325 });
  vi.advanceTimersToNextFrame();
  expect(part.style.translate).toBe("");
  fireEvent.pointerUp(window, { ...touch, clientX: 100, clientY: 325 });
  expect(goStep).not.toHaveBeenCalled();
});

test("a touch whose moves something inside cancels is left to it", () => {
  withMotion();
  const goStep = vi.fn();
  const shown = render(<Host firstDay={thisWeek} goStep={goStep} />);
  const inside = shown.getByTestId("inside");
  inside.addEventListener("touchmove", (event) => event.preventDefault());

  fireEvent.pointerDown(inside, { ...touch, clientX: 300, clientY: 300 });
  fireEvent.pointerMove(window, { ...touch, clientX: 200, clientY: 300 });
  fireEvent.touchMove(inside);
  vi.advanceTimersToNextFrame();
  fireEvent.pointerUp(window, { ...touch, clientX: 150, clientY: 300 });
  expect(goStep).not.toHaveBeenCalled();
  expect(shown.container.querySelector<HTMLElement>("[data-slide]")?.style.translate).toBe("");
});

test("with no step that way the drag holds back and settles, and a swipe that way does nothing", () => {
  const animate = withMotion();
  const goStep = vi.fn();
  const shown = render(<Host firstDay={0} goStep={goStep} can={(step) => step === 1} />);
  const part = shown.container.querySelector<HTMLElement>("[data-slide]") as HTMLElement;

  fireEvent.pointerDown(shown.getByTestId("surface"), { ...touch, clientX: 100, clientY: 300 });
  fireEvent.pointerMove(window, { ...touch, clientX: 300, clientY: 300 });
  vi.advanceTimersToNextFrame();
  expect(part.style.translate).toBe("50px");
  fireEvent.pointerUp(window, { ...touch, clientX: 300, clientY: 300 });
  expect(goStep).not.toHaveBeenCalled();
  expect(keyframes(animate).at(-1)?.at(-1)).toMatchObject({ translate: "0px", opacity: 1 });

  drag(shown.getByTestId("surface"), "touch", 300, 150);
  twoFrames();
  expect(goStep.mock.calls).toEqual([[1]]);
});

test("with no step either way a drag is left alone", () => {
  withMotion();
  const goStep = vi.fn();
  const shown = render(<Host firstDay={0} goStep={goStep} can={() => false} />);

  fireEvent.pointerDown(shown.getByTestId("surface"), { ...touch, clientX: 300, clientY: 300 });
  fireEvent.pointerMove(window, { ...touch, clientX: 200, clientY: 300 });
  vi.advanceTimersToNextFrame();
  expect(shown.container.querySelector<HTMLElement>("[data-slide]")?.style.translate).toBe("");
});

test("a surface that mounts after a step slides in from the side it lies on", () => {
  const animate = withMotion();
  render(<Host firstDay={2} from={1} goStep={vi.fn()} />);
  expect(keyframes(animate).at(-1)?.[0]?.opacity).toBe(0);
  expect(side(keyframes(animate).at(-1)?.[0])).toBe(1);
});

test("numbers order by value, not as text", () => {
  const animate = withMotion();
  const shown = render(<Host firstDay={9} goStep={vi.fn()} />);
  shown.rerender(<Host firstDay={10} goStep={vi.fn()} />);
  expect(side(keyframes(animate).at(-1)?.[0])).toBe(1);
});

test("a change that does not happen brings the slid-out surface back", () => {
  const animate = withMotion();
  const goStep = vi.fn();
  const shown = render(<Host firstDay={thisWeek} goStep={goStep} />);

  fireEvent.click(shown.getByRole("button", { name: "Next" }));
  twoFrames();
  fireEvent.click(shown.getByRole("button", { name: "Stay" }));
  expect(keyframes(animate).at(-1)?.at(-1)).toMatchObject({ translate: "0px", opacity: 1 });
});

test("staying before the change goes cancels it", () => {
  withMotion();
  const goStep = vi.fn();
  const shown = render(<Host firstDay={thisWeek} goStep={goStep} />);

  fireEvent.click(shown.getByRole("button", { name: "Next" }));
  fireEvent.click(shown.getByRole("button", { name: "Stay" }));
  twoFrames();
  expect(goStep).not.toHaveBeenCalled();
});

test.each([
  ["a little diagonal", -7, -4],
  ["a little down first", -4, 10],
])("a thumb swipe that starts %s still steps", (_, startX, startY) => {
  withMotion();
  const goStep = vi.fn();
  const shown = render(<Host firstDay={thisWeek} goStep={goStep} />);

  fireEvent.pointerDown(shown.getByTestId("surface"), { ...touch, clientX: 300, clientY: 300 });
  fireEvent.pointerMove(window, { ...touch, clientX: 300 + startX, clientY: 300 + startY });
  fireEvent.pointerMove(window, { ...touch, clientX: 150, clientY: 300 + startY + 3 });
  fireEvent.pointerUp(window, { ...touch, clientX: 120, clientY: 300 + startY + 3 });
  twoFrames();
  expect(goStep.mock.calls).toEqual([[1]]);
});

test("a scroll that drifts sideways a little never moves the surface", () => {
  withMotion();
  const goStep = vi.fn();
  const shown = render(<Host firstDay={thisWeek} goStep={goStep} />);
  const part = shown.container.querySelector<HTMLElement>("[data-slide]") as HTMLElement;

  fireEvent.pointerDown(shown.getByTestId("surface"), { ...touch, clientX: 200, clientY: 300 });
  for (const step of [1, 2, 3, 4]) {
    fireEvent.pointerMove(window, { ...touch, clientX: 200 + 4 * step, clientY: 300 - 10 * step });
    vi.advanceTimersToNextFrame();
    expect(part.style.translate).toBe("");
  }
  fireEvent.pointerUp(window, { ...touch, clientX: 216, clientY: 260 });
  expect(goStep).not.toHaveBeenCalled();
});
