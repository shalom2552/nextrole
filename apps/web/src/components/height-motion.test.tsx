import { render } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { slideHeightFrom, useHeightSlide } from "./height-motion";

interface Watch {
  report: (height: number) => void;
  watched: Element[];
}

function stubMotion(heightOf: (box: HTMLElement) => number) {
  const order: string[] = [];
  const watches: Watch[] = [];
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    order.push("measure");
    return DOMRect.fromRect({ width: 100, height: heightOf(this) });
  });
  const animate = vi.fn((_keyframes: Record<string, string[]>) => ({ cancel: () => void order.push("cancel"), pause: vi.fn(), addEventListener: vi.fn(), startTime: null }));
  Object.defineProperty(HTMLElement.prototype, "animate", { configurable: true, value: animate });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      watch: Watch;
      constructor(heard: (entries: unknown[]) => void) {
        this.watch = { watched: [], report: (height) => heard([{ borderBoxSize: [{ blockSize: height }] }]) };
        watches.push(this.watch);
      }
      observe(node: Element) {
        this.watch.watched.push(node);
      }
      disconnect() {
        this.watch.watched.length = 0;
      }
    },
  );
  return { animate, order, watches };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLElement.prototype, "animate");
});

test("a slide runs from the given height to the box's own, and a change under a pixel starts none", () => {
  const { animate } = stubMotion(() => 80);
  const box = document.createElement("div");

  expect(slideHeightFrom(box, 80.5)).toBeUndefined();
  expect(animate).not.toHaveBeenCalled();

  expect(slideHeightFrom(box, 20)).toBeDefined();
  expect(animate.mock.calls[0]?.[0].height).toEqual(["20px", "80px"]);
});

test("a new slide cancels the box's running one before it measures", () => {
  const { order } = stubMotion(() => 80);
  const box = document.createElement("div");
  slideHeightFrom(box, 20);
  order.length = 0;

  slideHeightFrom(box, 40);

  expect(order).toEqual(["cancel", "measure"]);
});

function Slider({ open, round }: { open: boolean; round: number }) {
  const box = useHeightSlide<HTMLDivElement>(open);
  return <div key={round} ref={box} data-open={open} />;
}

test("the hook slides from the height its observer last saw when the key changes", () => {
  const { animate, watches } = stubMotion((box) => (box.dataset.open === "true" ? 120 : 30));
  const { rerender } = render(<Slider open={false} round={1} />);
  watches[0]?.report(30);

  rerender(<Slider open round={1} />);

  expect(animate.mock.calls.map(([frames]) => frames.height)).toEqual([["30px", "120px"]]);
});

test("the hook follows a box that mounts anew, and does not slide it from the old box's height", () => {
  const { animate, watches } = stubMotion((box) => (box.dataset.open === "true" ? 120 : 30));
  const { container, rerender } = render(<Slider open={false} round={1} />);
  watches[0]?.report(30);

  rerender(<Slider open round={2} />);

  expect(animate).not.toHaveBeenCalled();
  expect(watches[0]?.watched).toEqual([container.firstElementChild]);

  watches[0]?.report(120);
  rerender(<Slider open={false} round={2} />);

  expect(animate.mock.calls.map(([frames]) => frames.height)).toEqual([["120px", "30px"]]);
});
