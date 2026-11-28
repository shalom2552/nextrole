import { copy, settingDefinitions } from "@nextrole/shared";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { answerEmpty } from "../notifications/fake-api";
import { systemDarkQuery } from "../theme";
import { showMessageToast } from "../undo/undo";

const startWidth = window.innerWidth;
const text = copy.app.nav.switchTheme;

function fakeApi(theme: string, { patchStatus = 200, held = false }: { patchStatus?: number; held?: boolean } = {}) {
  const state: Record<string, unknown> = { ...Object.fromEntries(Object.entries(settingDefinitions).map(([key, definition]) => [key, definition.default])), theme };
  const patches: unknown[] = [];
  const waiting: ((status: number) => void)[] = [];
  const answer = (patch: object, status: number) => {
    if (status !== 200) return Response.json({ message: "down" }, { status });
    Object.assign(state, patch);
    return Response.json({ data: { ...state }, change: { id: `c${patches.length}`, label: "Changed Theme" } });
  };
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (url === "/api/settings" && method === "GET") return Response.json(state);
    if (url === "/api/settings" && method === "PATCH") {
      const patch = JSON.parse(String(init?.body));
      patches.push(patch);
      if (!held) return answer(patch, patchStatus);
      return new Promise<Response>((resolve) => waiting.push((status) => resolve(answer(patch, status))));
    }
    return answerEmpty(url);
  });
  vi.stubGlobal("fetch", fetch);
  return {
    patches,
    answerNext: (status = 200) => act(async () => waiting.shift()?.(status)),
  };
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

test("the More sheet has the toggle as a row under its places, and a press saves the theme with the sheet still open", async () => {
  const api = fakeApi("dark");
  await renderAt(390);

  const sheet = await moreSheet();
  const places = within(sheet).getByRole("list");
  expect(within(places).queryByRole("button", { name: text.light })).toBeNull();
  const toggle = within(sheet).getByRole("button", { name: text.light });
  expect(places.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.click(toggle);

  expect(await within(sheet).findByRole("button", { name: text.dark })).toBeTruthy();
  expect(api.patches).toEqual([{ theme: "light" }]);
  expect(sheet.getAttribute("data-state")).toBe("open");
});

const shown = () => (document.documentElement.classList.contains("dark") ? "dark" : "light");

test("a press flips the theme before the server answers", async () => {
  const api = fakeApi("dark", { held: true });
  await renderAt(1440);

  fireEvent.click(await sidebarToggle(text.light));

  expect(await sidebarToggle(text.dark)).toBeTruthy();
  expect(shown()).toBe("light");
  expect(api.patches).toEqual([{ theme: "light" }]);
  await api.answerNext();
  expect(shown()).toBe("light");
});

test("a failed save puts the theme back and says so", async () => {
  const api = fakeApi("dark", { held: true });
  await renderAt(1440);

  fireEvent.click(await sidebarToggle(text.light));
  await waitFor(() => expect(shown()).toBe("light"));
  await api.answerNext(500);

  expect(await screen.findByText(text.error, { exact: false })).toBeTruthy();
  expect(shown()).toBe("dark");
  expect(await sidebarToggle(text.light)).toBeTruthy();
});

test("a second press before the answer switches back from what shows, and the last press wins", async () => {
  const api = fakeApi("dark", { held: true });
  await renderAt(1440);

  fireEvent.click(await sidebarToggle(text.light));
  fireEvent.click(await sidebarToggle(text.dark));

  await waitFor(() => expect(api.patches).toEqual([{ theme: "light" }, { theme: "dark" }]));
  expect(shown()).toBe("dark");
  await api.answerNext();
  expect(shown()).toBe("dark");
  await api.answerNext();
  expect(shown()).toBe("dark");
});

test("the Theme control in Settings flips the theme before the server answers", async () => {
  window.history.replaceState(null, "", "/settings/general");
  const api = fakeApi("dark", { held: true });
  window.innerWidth = 1440;
  render(<App />);
  const group = await screen.findByRole("radiogroup", { name: copy.app.settings.theme.label });

  fireEvent.click(within(group).getByRole("radio", { name: copy.app.settings.theme.light }));

  await waitFor(() => expect(shown()).toBe("light"));
  expect(api.patches).toEqual([{ theme: "light" }]);
  await api.answerNext();
  expect(shown()).toBe("light");
});

test("toasts take the theme that shows", async () => {
  fakeApi("dark");
  await renderAt(1440);

  fireEvent.click(await sidebarToggle(text.light));
  await sidebarToggle(text.dark);
  showMessageToast("Saved");

  await waitFor(() => expect(document.querySelector("[data-sonner-toaster]")?.getAttribute("data-sonner-theme")).toBe("light"));
});
