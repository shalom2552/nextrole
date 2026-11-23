import { fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { useSidewaysWheel } from "./scroll-edges";

afterEach(() => {
  vi.restoreAllMocks();
});

function Row({ except }: { except?: string }) {
  const row = useRef<HTMLElement>(null);
  useSidewaysWheel(row, undefined, except);
  return (
    <section ref={row} aria-label="Row">
      <button type="button">Head</button>
      <button type="button" data-body>
        Body
      </button>
    </section>
  );
}

function layOut(width: number) {
  const scrolled = new WeakMap<Element, number>();
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(100);
  vi.spyOn(Element.prototype, "scrollWidth", "get").mockReturnValue(width);
  vi.spyOn(Element.prototype, "scrollLeft", "get").mockImplementation(function (this: Element) {
    return scrolled.get(this) ?? 0;
  });
  vi.spyOn(Element.prototype, "scrollLeft", "set").mockImplementation(function (this: Element, value: number) {
    scrolled.set(this, Math.min(Math.max(value, 0), width - 100));
  });
}

test("a row that can scroll keeps the wheel at either end, so the page under it does not scroll", () => {
  layOut(300);
  render(<Row />);
  const row = screen.getByRole("region", { name: "Row" });

  expect(fireEvent.wheel(row, { deltaY: -40 })).toBe(false);
  expect(row.scrollLeft).toBe(0);
  expect(fireEvent.wheel(row, { deltaY: 500 })).toBe(false);
  expect(row.scrollLeft).toBe(200);
  expect(fireEvent.wheel(row, { deltaY: 40 })).toBe(false);
  expect(row.scrollLeft).toBe(200);
});

test("a row that fits lets the wheel scroll the page, and a sideways swipe is left to the browser", () => {
  layOut(100);
  const { unmount } = render(<Row />);
  expect(fireEvent.wheel(screen.getByRole("region", { name: "Row" }), { deltaY: 40 })).toBe(true);
  unmount();

  layOut(300);
  render(<Row />);
  expect(fireEvent.wheel(screen.getByRole("region", { name: "Row" }), { deltaX: 40, deltaY: 10 })).toBe(true);
});

test("a row can leave a wheel over some parts to them, and still takes it everywhere else", () => {
  layOut(300);
  render(<Row except="[data-body]" />);
  const row = screen.getByRole("region", { name: "Row" });

  expect(fireEvent.wheel(screen.getByRole("button", { name: "Body" }), { deltaY: 40 })).toBe(true);
  expect(row.scrollLeft).toBe(0);
  expect(fireEvent.wheel(screen.getByRole("button", { name: "Head" }), { deltaY: 40 })).toBe(false);
  expect(row.scrollLeft).toBe(40);
});
