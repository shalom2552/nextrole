import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { applyCachedMotion, MotionSync, motionReduced, timing } from "./motion";

function fakeSystemMotion(reduces: boolean) {
  const listeners = new Set<() => void>();
  const media = {
    get matches() {
      return reduces;
    },
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  };
  vi.spyOn(window, "matchMedia").mockReturnValue(media as unknown as MediaQueryList);
  return {
    listeners,
    set(next: boolean) {
      reduces = next;
      for (const listener of listeners) listener();
    },
  };
}

let reduceMotion: string;

beforeEach(() => {
  reduceMotion = "system";
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ reduceMotion })),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  delete document.documentElement.dataset.motion;
});

const reduced = () => document.documentElement.dataset.motion === "reduce";

function renderSync() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MotionSync />
    </QueryClientProvider>,
  );
}

test("on and off override the system, system follows it", () => {
  expect(motionReduced("on", false)).toBe(true);
  expect(motionReduced("off", true)).toBe(false);
  expect(motionReduced("system", true)).toBe(true);
  expect(motionReduced("system", false)).toBe(false);
});

test("before the first render, the cached choice applies, and with none the system's preference does", () => {
  fakeSystemMotion(true);
  applyCachedMotion();
  expect(reduced()).toBe(true);

  localStorage.setItem("reduceMotion", "off");
  applyCachedMotion();
  expect(reduced()).toBe(false);
});

test("blocked storage falls back to the system's preference instead of throwing", () => {
  fakeSystemMotion(true);
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new DOMException("blocked", "SecurityError");
  });
  applyCachedMotion();
  expect(reduced()).toBe(true);
});

test("System follows the preference as it changes, caches the choice, and stops listening when unmounted", async () => {
  const system = fakeSystemMotion(false);
  const { unmount } = renderSync();
  await waitFor(() => expect(localStorage.getItem("reduceMotion")).toBe("system"));
  expect(reduced()).toBe(false);

  system.set(true);
  expect(reduced()).toBe(true);

  unmount();
  expect(system.listeners.size).toBe(0);
});

test("On reduces motion whatever the system says, and leaves no listener behind", async () => {
  reduceMotion = "on";
  const system = fakeSystemMotion(false);
  renderSync();

  await waitFor(() => expect(reduced()).toBe(true));
  expect(system.listeners.size).toBe(0);
  system.set(false);
  expect(reduced()).toBe(true);
});

test("a duration reads the same in milliseconds or in seconds, as a minified stylesheet writes it", () => {
  document.documentElement.style.setProperty("--duration-quick", ".12s");
  document.documentElement.style.setProperty("--duration-surface", "200ms");
  expect(timing()).toMatchObject({ fade: 120, collapse: 200 });
  document.documentElement.removeAttribute("style");
});
