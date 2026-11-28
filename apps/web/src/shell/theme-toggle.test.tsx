import { copy, settingDefinitions } from "@nextrole/shared";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { answerEmpty } from "../notifications/fake-api";
import { systemDarkQuery } from "../theme";
import { showMessageToast } from "../undo/undo";

const startWidth = window.innerWidth;
const text = copy.app.nav.switchTheme;

function fakeApi(theme: string, patchStatus = 200) {
  const state: Record<string, unknown> = { ...Object.fromEntries(Object.entries(settingDefinitions).map(([key, definition]) => [key, definition.default])), theme };
  const patches: unknown[] = [];
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (url === "/api/settings" && method === "GET") return Response.json(state);
    if (url === "/api/settings" && method === "PATCH") {
      const patch = JSON.parse(String(init?.body));
      patches.push(patch);
      if (patchStatus !== 200) return Response.json({ message: "down" }, { status: patchStatus });
      Object.assign(state, patch);
      return Response.json({ data: state, change: { id: `c${patches.length}`, label: "Changed Theme" } });
    }
    return answerEmpty(url);
  });
  vi.stubGlobal("fetch", fetch);
  return { patches };
}

function fakeSystemDark(dark: boolean) {
  const original = window.matchMedia;
  vi.spyOn(window, "matchMedia").mockImplementation((query: string) =>
    query === systemDarkQuery ? ({ matches: dark, addEventListener: () => {}, removeEventListener: () => {} } as unknown as MediaQueryList) : original(query),
  );
}

async function renderAt(width: number) {
  window.innerWidth = width;
  render(<App />);
  await screen.findByRole("heading", { level: 1, name: copy.app.nav.dashboard });
}

async function sidebarToggle(name: string) {
  const sidebar = document.querySelector<HTMLElement>('[data-slot="sidebar"]');
  if (!sidebar) throw new Error("no sidebar");
  return within(sidebar).findByRole("button", { name });
}

async function moreSheet() {
  fireEvent.click(within(await screen.findByRole("navigation", { name: copy.app.nav.main })).getByRole("button", { name: copy.app.nav.more }));
  return screen.findByRole("dialog", { name: copy.app.nav.more });
}

beforeEach(() => {
  window.history.replaceState(null, "", "/");
});

afterEach(() => {
  window.innerWidth = startWidth;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.documentElement.classList.add("dark");
});

test("in dark, the sidebar footer names the light theme, and a press saves it and flips the label", async () => {
  const api = fakeApi("dark");
  await renderAt(1440);

  fireEvent.click(await sidebarToggle(text.light));

  expect(await sidebarToggle(text.dark)).toBeTruthy();
  expect(api.patches).toEqual([{ theme: "light" }]);
  expect(document.documentElement.classList.contains("dark")).toBe(false);
});

test("in light, the sidebar footer names the dark theme and a press saves it", async () => {
  const api = fakeApi("light");
  await renderAt(1440);

  fireEvent.click(await sidebarToggle(text.dark));

  expect(await sidebarToggle(text.light)).toBeTruthy();
  expect(api.patches).toEqual([{ theme: "dark" }]);
});

test("from System with the device dark, a press saves light", async () => {
  fakeSystemDark(true);
  const api = fakeApi("system");
  await renderAt(1440);

  fireEvent.click(await sidebarToggle(text.light));

  await waitFor(() => expect(api.patches).toEqual([{ theme: "light" }]));
});

test("from System with the device light, a press saves dark", async () => {
  fakeSystemDark(false);
  const api = fakeApi("system");
  await renderAt(1440);

  fireEvent.click(await sidebarToggle(text.dark));

  await waitFor(() => expect(api.patches).toEqual([{ theme: "dark" }]));
});

test("the More sheet has the toggle after its entries, and a press saves the theme with the sheet still open", async () => {
  const api = fakeApi("dark");
  await renderAt(390);

  const sheet = await moreSheet();
  const last = within(sheet).getAllByRole("listitem").at(-1);
  if (!last) throw new Error("no entries");
  const toggle = within(last).getByRole("button", { name: text.light });
  fireEvent.click(toggle);

  expect(await within(sheet).findByRole("button", { name: text.dark })).toBeTruthy();
  expect(api.patches).toEqual([{ theme: "light" }]);
  expect(sheet.getAttribute("data-state")).toBe("open");
});

test("a failed save says so and leaves the theme", async () => {
  fakeApi("dark", 500);
  await renderAt(1440);

  fireEvent.click(await sidebarToggle(text.light));

  expect(await screen.findByText(text.error, { exact: false })).toBeTruthy();
  expect(document.documentElement.classList.contains("dark")).toBe(true);
});

test("toasts take the theme that shows", async () => {
  fakeApi("dark");
  await renderAt(1440);

  fireEvent.click(await sidebarToggle(text.light));
  await sidebarToggle(text.dark);
  showMessageToast("Saved");

  await waitFor(() => expect(document.querySelector("[data-sonner-toaster]")?.getAttribute("data-sonner-theme")).toBe("light"));
});
