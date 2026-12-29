import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useToday } from "./use-today";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  vi.setSystemTime(new Date(2024, 2, 9, 23, 59, 30));
});

afterEach(() => {
  vi.useRealTimers();
});

function renderToday() {
  let renders = 0;
  const hook = renderHook(() => {
    renders += 1;
    return useToday();
  });
  return { result: hook.result, renders: () => renders };
}

test("today is the local calendar day, and moves on within a minute of midnight with one render", () => {
  const { result, renders } = renderToday();
  expect(result.current).toBe("2024-03-09");
  const before = renders();

  act(() => vi.advanceTimersByTime(60_000));
  expect(result.current).toBe("2024-03-10");
  expect(renders()).toBe(before + 1);
});

test("while the day holds, the minute checks render nothing", () => {
  vi.setSystemTime(new Date(2024, 2, 9, 8, 0, 0));
  const { result, renders } = renderToday();
  const before = renders();

  act(() => vi.advanceTimersByTime(10 * 60_000));
  act(() => document.dispatchEvent(new Event("visibilitychange")));
  expect(result.current).toBe("2024-03-09");
  expect(renders()).toBe(before);
});

test("coming back to the app after a midnight it slept through updates at once", () => {
  const { result } = renderToday();
  vi.setSystemTime(new Date(2024, 2, 11, 7, 15, 0));

  act(() => document.dispatchEvent(new Event("visibilitychange")));
  expect(result.current).toBe("2024-03-11");
});

test("once unmounted it leaves no timer or listener behind", () => {
  const added = vi.spyOn(document, "addEventListener");
  const removed = vi.spyOn(document, "removeEventListener");
  const { unmount } = renderHook(() => useToday());
  const listener = added.mock.calls.find(([name]) => name === "visibilitychange")?.[1];
  expect(vi.getTimerCount()).toBe(1);

  unmount();
  expect(vi.getTimerCount()).toBe(0);
  expect(removed).toHaveBeenCalledWith("visibilitychange", listener);
  added.mockRestore();
  removed.mockRestore();
});
