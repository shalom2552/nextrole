import { copy, emptyProfile } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createQueryClient } from "../api/query-client";
import { answerEmpty } from "../notifications/fake-api";
import { profilePath } from "../profile/api";
import { createAppRouter } from "../router";
import { useShellLevel } from "./AppShell";

const startWidth = window.innerWidth;

const inbox = (unread: number) => ({ notifications: [], total: unread, unread, next: null });

function serveInbox(unread: number, profile = emptyProfile) {
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.startsWith("/api/notifications?")) return Response.json(inbox(unread));
    if (url === profilePath) return Response.json(profile);
    return answerEmpty(url);
  });
}

beforeEach(() => serveInbox(0));

afterEach(() => {
  window.innerWidth = startWidth;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

async function renderAppAt(width: number, path = "/", heading: string = copy.app.nav.dashboard) {
  window.innerWidth = width;
  const router = createAppRouter({ entityNav: { records: [], library: [] }, history: createMemoryHistory({ initialEntries: [path] }) });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { level: 1, name: heading });
}

function sidebarState() {
  return document.querySelector('[data-slot="sidebar"]')?.getAttribute("data-state");
}

test("the level follows the window: tab bar below 768, rail to 1023, full sidebar from 1024", () => {
  for (const [width, level] of [
    [390, "phone"],
    [767, "phone"],
    [768, "rail"],
    [1023, "rail"],
    [1024, "full"],
  ] as const) {
    window.innerWidth = width;
    expect(renderHook(() => useShellLevel()).result.current).toBe(level);
  }
});

test("between md and lg the sidebar is a rail with no toggle, and the shortcut leaves it so", async () => {
  await renderAppAt(900);

  expect(sidebarState()).toBe("collapsed");
  expect(screen.queryByRole("button", { name: copy.app.nav.hideSidebar })).toBeNull();
  expect(screen.queryByRole("button", { name: copy.app.nav.showSidebar })).toBeNull();
  expect(screen.queryByRole("navigation", { name: copy.app.nav.main })).toBeNull();

  fireEvent.keyDown(window, { key: "b", ctrlKey: true });
  expect(sidebarState()).toBe("collapsed");
});

test("from lg the sidebar is open and its one toggle, named for what it will do, collapses it to the rail and keeps focus", async () => {
  await renderAppAt(1280);

  expect(sidebarState()).toBe("expanded");
  const toggle = screen.getByRole("button", { name: copy.app.nav.hideSidebar });
  toggle.focus();
  fireEvent.click(toggle);
  expect(sidebarState()).toBe("collapsed");
  expect(screen.getByRole("button", { name: copy.app.nav.showSidebar })).toBe(toggle);
  expect(document.activeElement).toBe(toggle);
  fireEvent.click(toggle);
  expect(sidebarState()).toBe("expanded");
});

test("from lg the shortcut toggles the sidebar", async () => {
  await renderAppAt(1280);

  fireEvent.keyDown(window, { key: "b", ctrlKey: true });
  expect(sidebarState()).toBe("collapsed");
  fireEvent.keyDown(window, { key: "b", ctrlKey: true });
  expect(sidebarState()).toBe("expanded");
});

test("the Planner has no entry in the sidebar, and its key still opens it", async () => {
  await renderAppAt(1440);
  const sidebar = document.querySelector('[data-slot="sidebar"]') as HTMLElement;
  expect(within(sidebar).getByRole("link", { name: copy.app.nav.calendar })).toBeDefined();
  expect(within(sidebar).queryByRole("link", { name: copy.app.nav.planner })).toBeNull();

  fireEvent.keyDown(window, { key: "e" });

  expect(await screen.findByRole("heading", { level: 1, name: copy.app.nav.planner })).toBeDefined();
  await waitFor(() => expect(within(sidebar).getByRole("link", { name: copy.app.nav.calendar }).getAttribute("data-active")).toBe("true"));
});

test("mounting the shell writes nothing to local storage", async () => {
  await renderAppAt(1280);
  cleanup();
  await renderAppAt(900);

  expect(localStorage.length).toBe(0);
});

test("a collapsed sidebar stays collapsed after a reload", async () => {
  await renderAppAt(1280);
  fireEvent.click(screen.getByRole("button", { name: copy.app.nav.hideSidebar }));
  cleanup();

  await renderAppAt(1280);
  expect(sidebarState()).toBe("collapsed");
  fireEvent.click(screen.getByRole("button", { name: copy.app.nav.showSidebar }));
  cleanup();

  await renderAppAt(1280);
  expect(sidebarState()).toBe("expanded");
});

test("blocked storage leaves the shell up and the toggle working", async () => {
  const blocked = () => {
    throw new DOMException("blocked", "SecurityError");
  };
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
  await renderAppAt(1280);

  expect(sidebarState()).toBe("expanded");
  fireEvent.click(screen.getByRole("button", { name: copy.app.nav.hideSidebar }));
  expect(sidebarState()).toBe("collapsed");
});

test("the rail below lg leaves the stored choice alone", async () => {
  await renderAppAt(900);
  fireEvent.keyDown(window, { key: "b", ctrlKey: true });
  cleanup();

  await renderAppAt(1280);
  expect(sidebarState()).toBe("expanded");
});

test("the skip link comes before the nav and moves focus into the page", async () => {
  await renderAppAt(1440);
  const skip = screen.getByRole("button", { name: copy.app.nav.skipToContent });
  const firstNavLink = screen.getAllByRole("link")[0];
  expect(skip.compareDocumentPosition(firstNavLink as Node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

  fireEvent.click(skip);
  expect(document.activeElement).toBe(screen.getByRole("main"));
});

test("the skip link focuses a page's own scrolling column, so the keys scroll it", async () => {
  await renderAppAt(1440, "/settings", copy.app.nav.settings);

  fireEvent.click(screen.getByRole("button", { name: copy.app.nav.skipToContent }));

  expect(document.activeElement?.hasAttribute("data-config-scroller")).toBe(true);
});

const bellIn = (name: string) => within(screen.getByRole("heading", { level: 1 }).closest("header") as HTMLElement).findByRole("button", { name });

test("every page shows the bell in its page bar, named and marked with the unread count only when there are unread", async () => {
  serveInbox(3);
  await renderAppAt(1440);
  const bell = await bellIn(copy.app.notifications.named(3));
  expect(bell.querySelector('[data-slot="notifications-cue"]')).not.toBeNull();
  cleanup();

  serveInbox(0);
  await renderAppAt(390, "/settings", copy.app.nav.settings);
  const quiet = await bellIn(copy.app.notifications.named(0));
  expect(quiet.querySelector('[data-slot="notifications-cue"]')).toBeNull();
});

test("the bell's tip reads its title alone, while its name keeps the unread count", async () => {
  serveInbox(3);
  await renderAppAt(1440);
  const bell = await bellIn(copy.app.notifications.named(3));

  act(() => bell.focus());

  expect(screen.getByRole("tooltip").textContent).toBe(copy.app.notifications.title);
});

const footer = () => within(document.querySelector('[data-slot="sidebar-footer"]') as HTMLElement);

test("the sidebar footer shows the Profile's initials, name and headline and opens Settings, Profile", async () => {
  serveInbox(0, { ...emptyProfile, fullName: "Sam Okafor", headline: "Senior Backend Engineer" });
  await renderAppAt(1440);

  const button = await footer().findByRole("link", { name: copy.app.nav.profileOf("Sam Okafor"), description: "Senior Backend Engineer" });
  expect(button.getAttribute("href")).toBe("/settings/profile");
  expect(button.textContent).toContain("SO");

  fireEvent.click(button);
  expect(await screen.findByRole("heading", { level: 2, name: copy.app.settings.profile.title })).toBeDefined();
});

test("with no name saved the footer button reads Profile, with no headline", async () => {
  await renderAppAt(1440);

  const button = await footer().findByRole("link", { name: copy.app.settings.profile.title });
  expect(button.getAttribute("href")).toBe("/settings/profile");
  expect(button.getAttribute("aria-describedby")).toBeNull();
});

test("while the Profile loads the footer button keeps its place and shows no name, icon or Profile word that would change", async () => {
  let answer: (profile: typeof emptyProfile) => void = () => {};
  const pending = new Promise<typeof emptyProfile>((resolve) => {
    answer = resolve;
  });
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.startsWith("/api/notifications?")) return Response.json(inbox(0));
    if (url === profilePath) return Response.json(await pending);
    return answerEmpty(url);
  });
  await renderAppAt(1440);

  const loading = footer().getByRole("link", { name: copy.app.settings.profile.title });
  expect([loading.textContent, loading.querySelector("svg")]).toEqual(["", null]);

  answer({ ...emptyProfile, fullName: "Sam Okafor" });
  const loaded = await footer().findByRole("link", { name: copy.app.nav.profileOf("Sam Okafor") });
  expect(loaded.textContent).toContain("Sam Okafor");
});

test("a Profile that fails to load leaves the footer button reading Profile", async () => {
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.startsWith("/api/notifications?")) return Response.json(inbox(0));
    if (url === profilePath) return Response.json({ message: "Broken." }, { status: 500 });
    return answerEmpty(url);
  });
  await renderAppAt(1440);

  await vi.waitFor(() => expect(footer().getByRole("link", { name: copy.app.settings.profile.title }).textContent).toContain(copy.app.settings.profile.title));
});

test("on Settings, Profile the footer button is the current item, not Settings too", async () => {
  await renderAppAt(1440, "/settings/profile", copy.app.nav.settings);

  const settings = screen.getByRole("link", { name: copy.app.nav.settings });
  const profile = await footer().findByRole("link", { name: copy.app.settings.profile.title });
  expect([settings.getAttribute("data-active"), profile.getAttribute("data-active")]).toEqual(["false", "true"]);
});
