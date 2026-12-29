import { render } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { type Slide, useFlip } from "./use-flip";

const keyOf = (element: HTMLElement) => element.dataset.id ?? "";

function stubMotion() {
  const order: string[] = [];
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    order.push("measure");
    return DOMRect.fromRect({ x: 0, y: 40 * [...(this.parentElement?.children ?? [])].indexOf(this), width: 100, height: 36 });
  });
  const animate = vi.fn(function (this: HTMLElement, _keyframes: Keyframe[]) {
    return { cancel: () => void order.push("cancel"), pause: vi.fn(), addEventListener: vi.fn(), startTime: null };
  });
  Object.defineProperty(HTMLElement.prototype, "animate", { configurable: true, value: animate });
  return { animate, order };
}

let take: Slide = () => 0;

function Rows({ ids }: { ids: string[] }) {
  take = useFlip({ selector: "[data-id]", keyOf });
  return (
    <ul>
      {ids.map((id) => (
        <li key={id} data-id={id} />
      ))}
    </ul>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLElement.prototype, "animate");
});

const moved = (animate: ReturnType<typeof stubMotion>["animate"]) => animate.mock.contexts.map((element) => [element.dataset.id, element.style.getPropertyValue("--slide-from")]);

test("rows that changed place slide from where they were, and the snapshot is spent after one render", () => {
  const { animate } = stubMotion();
  const { container, rerender } = render(<Rows ids={["a", "b", "c"]} />);
  const list = container.firstElementChild as Element;

  take(list);
  rerender(<Rows ids={["b", "a", "c"]} />);

  expect(moved(animate)).toEqual([
    ["b", "0px 40px"],
    ["a", "0px -40px"],
  ]);

  rerender(<Rows ids={["c", "b", "a"]} />);

  expect(animate).toHaveBeenCalledTimes(2);
});

test("a new slide cancels the running ones before it measures the rows", () => {
  const { order } = stubMotion();
  const { container, rerender } = render(<Rows ids={["a", "b"]} />);
  const list = container.firstElementChild as Element;
  take(list);
  rerender(<Rows ids={["b", "a"]} />);
  take(list);
  order.length = 0;

  rerender(<Rows ids={["a", "b"]} />);

  expect(order.slice(0, 3)).toEqual(["cancel", "cancel", "measure"]);
});
