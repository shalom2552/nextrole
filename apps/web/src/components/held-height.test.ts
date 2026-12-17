import { renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useHeldSheetHeight } from "./held-height";

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(Element.prototype, "animate");
  document.documentElement.removeAttribute("style");
  document.body.replaceChildren();
});

test.each([".28s", "280ms"])("a sheet's height change runs for the surface duration written as %s", (written) => {
  document.documentElement.style.setProperty("--duration-surface", written);
  const durations: unknown[] = [];
  Element.prototype.animate = ((_frames: Keyframe[], options?: KeyframeAnimationOptions) => {
    durations.push(options?.duration);
    return { cancel() {}, pause() {}, addEventListener() {}, onfinish: null } as unknown as Animation;
  }) as typeof Element.prototype.animate;
  const sheet = document.createElement("div");
  document.body.append(sheet);
  let height = 100;
  sheet.getBoundingClientRect = () => ({ height }) as DOMRect;
  const { result } = renderHook(() => useHeldSheetHeight(sheet));

  result.current.turn(() => {
    height = 200;
  });

  expect(durations).toEqual([280]);
});

test("unlocking a sheet's held height clears the floor even while ResizeObserver fires until re-locked at the smaller height", () => {
  const callbacks: ResizeObserverCallback[] = [];
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: ResizeObserverCallback) {
        callbacks.push(callback);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const sheet = document.createElement("div");
  document.body.append(sheet);
  let height = 420;
  sheet.getBoundingClientRect = () => ({ height }) as DOMRect;
  const { result } = renderHook(() => useHeldSheetHeight(sheet));

  result.current.turn(() => {});
  expect(sheet.style.getPropertyValue("--held-height")).toBe("420px");

  const lock = result.current.unlock();
  height = 640;
  for (const cb of callbacks) cb([], {} as ResizeObserver);
  expect(sheet.style.getPropertyValue("--held-height")).toBe("");

  height = 420;
  lock();
  expect(sheet.style.getPropertyValue("--held-height")).toBe("420px");
});
