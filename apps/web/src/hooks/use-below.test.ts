/// <reference types="node" />
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { breakpoints, railBesideWidth, useBelow, useBelowRail } from "./use-below";

afterEach(() => {
  vi.restoreAllMocks();
});

test("the breakpoints are Tailwind's, so `useBelow` and the `md:`/`lg:` classes switch at the same width", () => {
  const theme = readFileSync(createRequire(import.meta.url).resolve("tailwindcss/theme.css"), "utf8");
  for (const [name, width] of Object.entries(breakpoints)) expect(theme).toContain(`--breakpoint-${name}: ${width};`);
});

test("the rail breakpoint is the `rail-beside` container width", () => {
  expect(readFileSync("src/index.css", "utf8")).toContain(`--container-rail-beside: ${railBesideWidth};`);
});

test("it answers from the media query, not the rounded window width, and follows its changes", () => {
  let matches = true;
  const listeners = new Set<() => void>();
  const matchMedia = vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({
        media: query,
        get matches() {
          return matches;
        },
        addEventListener: (_: string, listener: () => void) => listeners.add(listener),
        removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
      }) as unknown as MediaQueryList,
  );

  const { result } = renderHook(() => useBelow("md"));
  expect(result.current).toBe(true);
  expect(matchMedia).toHaveBeenCalledWith("(width < 48rem)");

  matches = false;
  act(() => {
    for (const listener of listeners) listener();
  });
  expect(result.current).toBe(false);
});

test("the rail breakpoint follows the main panel's width, not the window's", () => {
  const panel = document.createElement("div");
  panel.dataset.slot = "sidebar-inset";
  document.body.append(panel);
  let report: (width: number) => void = () => {};
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: ResizeObserverCallback) {
        report = (width) => callback([{ contentRect: { width } } as ResizeObserverEntry], this as unknown as ResizeObserver);
      }
      observe() {}
      disconnect() {}
    },
  );

  const { result } = renderHook(() => useBelowRail());
  act(() => report(600));
  expect(result.current).toBe(true);
  act(() => report(800));
  expect(result.current).toBe(false);

  panel.remove();
  vi.unstubAllGlobals();
});
