import { readFileSync } from "node:fs";
import { settingDefinitions } from "@nextrole/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ThemeSync } from "./settings/theme";
import { applyTheme, resolveTheme, type Theme, type ThemeChoice, useDocumentTheme } from "./theme";

const indexHtml = new DOMParser().parseFromString(readFileSync(`${import.meta.dirname}/../index.html`, "utf8"), "text/html");
const bootScript = readFileSync(`${import.meta.dirname}/../public/theme.js`, "utf8");
const metaNames = ["color-scheme", "theme-color"];

function fakeSystemTheme(dark: boolean) {
  const listeners = new Set<() => void>();
  const media = {
    get matches() {
      return dark;
    },
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  };
  vi.spyOn(window, "matchMedia").mockImplementation((query: string) => {
    expect(query).toBe("(prefers-color-scheme: dark)");
    return media as unknown as MediaQueryList;
  });
  return {
    listeners,
    set(next: boolean) {
      dark = next;
      for (const listener of listeners) listener();
    },
  };
}

const meta = (name: string) => document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
const shown = () => (document.documentElement.classList.contains("dark") ? "dark" : "light");
const runBootScript = () => new Function(bootScript)();

let theme: string;

beforeEach(() => {
  theme = "dark";
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ theme })),
  );
  for (const name of metaNames) {
    const tag = indexHtml.head.querySelector(`meta[name="${name}"]`);
    if (tag) document.head.append(document.importNode(tag, true));
  }
  document.documentElement.className = indexHtml.documentElement.className;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  for (const name of metaNames) meta(name)?.remove();
  document.documentElement.className = "";
});

function renderSync() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ThemeSync />
    </QueryClientProvider>,
  );
}

const table: [ThemeChoice, boolean, Theme][] = [
  ["dark", false, "dark"],
  ["dark", true, "dark"],
  ["light", true, "light"],
  ["light", false, "light"],
  ["system", true, "dark"],
  ["system", false, "light"],
];

function boot(stored: string | null, systemDark: boolean, expected: Theme) {
  fakeSystemTheme(systemDark);
  if (stored !== null) localStorage.setItem("theme", stored);
  document.documentElement.classList.toggle("dark", expected !== "dark");
  runBootScript();
}

test.each(table)("choice %s with the system dark %s shows %s, in the app and in the boot script", (choice, systemDark, expected) => {
  expect(resolveTheme(choice, systemDark)).toBe(expected);

  boot(choice, systemDark, expected);
  expect(shown()).toBe(expected);
  expect(meta("color-scheme")?.content).toBe(expected);
});

const unset = [null, "unknown"].flatMap((stored) => [true, false].map((systemDark) => [stored, systemDark] as const));

test.each(unset)("with %s stored and the system dark %s, the boot script shows the setting's default", (stored, systemDark) => {
  const expected = resolveTheme(settingDefinitions.theme.default, systemDark);
  boot(stored, systemDark, expected);
  expect(shown()).toBe(expected);
});

test("index.html loads the boot script in the head, before the app, as a blocking classic script", () => {
  const script = indexHtml.head.querySelector('script[src="/theme.js"]');
  expect(script).not.toBeNull();
  expect(script?.hasAttribute("type") || script?.hasAttribute("defer") || script?.hasAttribute("async")).toBe(false);
  expect(indexHtml.documentElement.classList.contains("dark")).toBe(true);
});

test.each([true, false])("with storage blocked and the system dark %s, the boot script shows the setting's default", (systemDark) => {
  const expected = resolveTheme(settingDefinitions.theme.default, systemDark);
  fakeSystemTheme(systemDark);
  document.documentElement.classList.toggle("dark", expected !== "dark");
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new DOMException("blocked", "SecurityError");
  });
  runBootScript();
  expect(shown()).toBe(expected);
});

test("the status bar color follows the theme, the same from the boot script as from the app", () => {
  fakeSystemTheme(false);
  localStorage.setItem("theme", "light");
  runBootScript();
  const lightBar = meta("theme-color")?.content;
  localStorage.setItem("theme", "dark");
  runBootScript();
  const darkBar = meta("theme-color")?.content;
  expect(lightBar).toMatch(/^#[0-9a-f]{6}$/);
  expect(darkBar).toMatch(/^#[0-9a-f]{6}$/);
  expect(lightBar).not.toBe(darkBar);

  applyTheme(false);
  expect(meta("theme-color")?.content).toBe(lightBar);
  expect(meta("color-scheme")?.content).toBe("light");
  applyTheme(true);
  expect(meta("theme-color")?.content).toBe(darkBar);
  expect(meta("color-scheme")?.content).toBe("dark");
});

test("a theme flip turns transitions off only while it happens", () => {
  const observer = new MutationObserver(() => {});
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme-switching"] });
  applyTheme(false);
  const changed = observer.takeRecords().map((record) => record.attributeName);
  observer.disconnect();
  expect(changed).toEqual(["data-theme-switching", "class", "data-theme-switching"]);
  expect(document.documentElement.dataset.themeSwitching).toBeUndefined();
});

test("components reading the theme update when it flips", () => {
  const { result } = renderHook(() => useDocumentTheme());
  expect(result.current).toBe("dark");
  act(() => applyTheme(false));
  expect(result.current).toBe("light");
});

test("the saved choice is cached for the boot script and applied", async () => {
  theme = "light";
  fakeSystemTheme(true);
  renderSync();
  await waitFor(() => expect(localStorage.getItem("theme")).toBe("light"));
  expect(shown()).toBe("light");
});

test("before the setting loads, the cached choice holds", () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise(() => {})),
  );
  localStorage.setItem("theme", "light");
  fakeSystemTheme(true);
  renderSync();
  expect(shown()).toBe("light");
});

test.each([null, "unknown"])("before the setting loads, with %s cached, the app shows the setting's default", (stored) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise(() => {})),
  );
  if (stored !== null) localStorage.setItem("theme", stored);
  fakeSystemTheme(false);
  const expected = resolveTheme(settingDefinitions.theme.default, false);
  document.documentElement.classList.toggle("dark", expected !== "dark");
  renderSync();
  expect(shown()).toBe(expected);
});

test("System follows the device as it changes, and stops listening when left", async () => {
  theme = "system";
  const system = fakeSystemTheme(false);
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <ThemeSync />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(localStorage.getItem("theme")).toBe("system"));
  expect(shown()).toBe("light");

  act(() => system.set(true));
  expect(shown()).toBe("dark");

  act(() => client.setQueryData(["settings"], { theme: "light" }));
  await waitFor(() => expect(shown()).toBe("light"));
  expect(system.listeners.size).toBe(0);
});

test("Dark and Light leave no listener on the device's setting", async () => {
  const system = fakeSystemTheme(false);
  renderSync();
  await waitFor(() => expect(localStorage.getItem("theme")).toBe("dark"));
  expect(system.listeners.size).toBe(0);
  expect(shown()).toBe("dark");
});
