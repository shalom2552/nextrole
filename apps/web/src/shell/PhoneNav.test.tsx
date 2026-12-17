import { copy } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Building2 } from "lucide-react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createQueryClient } from "../api/query-client";
import { createAppRouter } from "../router";
import { answerEmpty } from "../notifications/fake-api";

const desktopWidth = window.innerWidth;

beforeEach(() => {
  window.innerWidth = 500;
  vi.stubGlobal("fetch", answerEmpty);
});

afterEach(() => {
  window.innerWidth = desktopWidth;
  vi.unstubAllGlobals();
});

const entityNav = { records: [{ path: "/organizations", label: "Organizations", icon: Building2 }], library: [] };

function renderApp(path = "/") {
  const router = createAppRouter({ entityNav, history: createMemoryHistory({ initialEntries: [path] }) });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

async function tabBar() {
  return screen.findByRole("navigation", { name: copy.app.nav.main });
}

test("below md a tab bar holds the phone tabs with Search or Create in the middle, then More, and there is no sidebar or sidebar trigger", async () => {
  renderApp();

  const bar = await tabBar();
  const names = [...bar.querySelectorAll("a, button")].map((item) => item.getAttribute("aria-label") ?? item.textContent);
  expect(names).toEqual([copy.app.nav.dashboard, copy.app.nav.calendar, copy.app.commands.title, copy.app.nav.pipeline, copy.app.nav.more]);
  expect(document.querySelector('[data-slot="sidebar"]')).toBeNull();
  expect(screen.queryByRole("button", { name: copy.app.nav.hideSidebar })).toBeNull();
  expect(screen.queryByRole("button", { name: copy.app.nav.showSidebar })).toBeNull();
});

test("the tab for the current page is marked current", async () => {
  renderApp("/calendar");

  const bar = await tabBar();
  expect(within(bar).getByRole("link", { name: copy.app.nav.calendar }).getAttribute("aria-current")).toBe("page");
  expect(within(bar).getByRole("link", { name: copy.app.nav.dashboard }).getAttribute("aria-current")).toBeNull();
  expect(within(bar).getByRole("button", { name: copy.app.nav.more }).getAttribute("aria-current")).toBeNull();
});

test("on the Planner the Calendar tab is marked current, and More is not", async () => {
  renderApp("/planner");

  const bar = await tabBar();
  expect(within(bar).getByRole("link", { name: copy.app.nav.calendar }).getAttribute("aria-current")).toBe("page");
  expect(within(bar).getByRole("button", { name: copy.app.nav.more }).getAttribute("aria-current")).toBeNull();
});

test("the middle button of the tab bar opens Search or Create", async () => {
  renderApp();

  fireEvent.click(within(await tabBar()).getByRole("button", { name: copy.app.commands.title }));

  expect(await screen.findByRole("dialog", { name: copy.app.commands.title })).toBeDefined();
});

test("a tab opens its page", async () => {
  renderApp();

  fireEvent.click(within(await tabBar()).getByRole("link", { name: copy.app.nav.pipeline }));

  expect(await screen.findByRole("heading", { level: 1, name: copy.app.nav.pipeline })).toBeDefined();
});

test("More opens a sheet with every other entry in one grid, the footer last, and an entry there opens its page and closes the sheet", async () => {
  const router = renderApp();

  fireEvent.click(within(await tabBar()).getByRole("button", { name: copy.app.nav.more }));

  const sheet = await screen.findByRole("dialog", { name: copy.app.nav.more });
  const lists = within(sheet)
    .getAllByRole("list")
    .map((list) =>
      within(list)
        .getAllByRole("link")
        .map((link) => link.textContent),
    );
  expect(lists).toEqual([
    [copy.app.nav.stats, "Organizations", copy.app.nav.docs, copy.app.nav.projects],
    [copy.app.nav.archive, copy.app.nav.fields, copy.app.nav.settings],
  ]);
  expect(
    within(sheet)
      .getAllByRole("link")
      .map((link) => link.textContent)
      .slice(-3),
  ).toEqual([copy.app.nav.archive, copy.app.nav.fields, copy.app.nav.settings]);

  fireEvent.click(within(sheet).getByRole("link", { name: copy.app.nav.stats }));

  await vi.waitFor(() => expect(router.state.location.pathname).toBe("/stats"));
  expect(sheet.getAttribute("data-state")).toBe("closed");
  const more = screen.getByRole("button", { name: copy.app.nav.more, hidden: true });
  expect(more.getAttribute("aria-current")).toBe("page");
  expect(more.getAttribute("aria-expanded")).toBe("false");
});

test("on Profile, Settings is the entry marked current in the More sheet", async () => {
  renderApp("/settings/profile");

  fireEvent.click(within(await tabBar()).getByRole("button", { name: copy.app.nav.more }));
  const sheet = await screen.findByRole("dialog", { name: copy.app.nav.more });
  const current = within(sheet)
    .getAllByRole("link")
    .filter((link) => link.getAttribute("aria-current") === "page");
  expect(current.map((link) => link.textContent)).toEqual([copy.app.nav.settings]);
});

test("the More sheet shows its title, and Back closes it", async () => {
  const router = renderApp();

  fireEvent.click(within(await tabBar()).getByRole("button", { name: copy.app.nav.more }));
  const sheet = await screen.findByRole("dialog", { name: copy.app.nav.moreTitle });
  expect(within(sheet).getByRole("heading", { name: copy.app.nav.moreTitle }).closest(".sr-only")).toBeNull();

  router.history.back();
  await waitFor(() => expect(sheet.getAttribute("data-state")).toBe("closed"));
});
