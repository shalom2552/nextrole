import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { Building2 } from "lucide-react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createQueryClient } from "../api/query-client";
import { createAppRouter } from "../router";

const desktopWidth = window.innerWidth;

beforeEach(() => {
  window.innerWidth = 500;
  vi.stubGlobal("fetch", async () => Response.json([]));
});

afterEach(() => {
  window.innerWidth = desktopWidth;
  vi.unstubAllGlobals();
});

const entityNav = [{ path: "/organizations", label: "Organizations", icon: Building2 }];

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
  return screen.findByRole("navigation", { name: "Main" });
}

test("below md a tab bar holds the phone tabs, then More, and the page bar has no sidebar trigger", async () => {
  renderApp();

  const bar = await tabBar();
  const names = [...within(bar).getAllByRole("link"), within(bar).getByRole("button")].map((item) => item.textContent);
  expect(names).toEqual(["Dashboard", "Calendar", "Pipeline", "More"]);
  expect(screen.queryByRole("button", { name: "Toggle Sidebar" })).toBeNull();
});

test("the tab for the current page is marked current", async () => {
  renderApp("/calendar");

  const bar = await tabBar();
  expect(within(bar).getByRole("link", { name: "Calendar" }).getAttribute("aria-current")).toBe("page");
  expect(within(bar).getByRole("link", { name: "Dashboard" }).getAttribute("aria-current")).toBeNull();
  expect(within(bar).getByRole("button", { name: "More" }).getAttribute("aria-current")).toBeNull();
});

test("a tab opens its page", async () => {
  renderApp();

  fireEvent.click(within(await tabBar()).getByRole("link", { name: "Pipeline" }));

  expect(await screen.findByRole("heading", { level: 1, name: "Pipeline" })).toBeDefined();
});

// jsdom never ends the sheet's closing animation, so it stays mounted, closed, and keeps the page aria-hidden.
test("More opens a sheet with every other entry, and an entry there opens its page and closes the sheet", async () => {
  const router = renderApp();

  fireEvent.click(within(await tabBar()).getByRole("button", { name: "More" }));

  const sheet = await screen.findByRole("dialog", { name: "More" });
  expect(within(sheet).getAllByRole("link").map((link) => link.textContent)).toEqual(["Docs", "Stats", "Organizations", "Fields & lists", "Settings"]);

  fireEvent.click(within(sheet).getByRole("link", { name: "Stats" }));

  await vi.waitFor(() => expect(router.state.location.pathname).toBe("/stats"));
  expect(sheet.getAttribute("data-state")).toBe("closed");
  const more = screen.getByRole("button", { name: "More", hidden: true });
  expect(more.getAttribute("aria-current")).toBe("page");
  expect(more.getAttribute("aria-expanded")).toBe("false");
});

test("from md there is no tab bar", async () => {
  window.innerWidth = desktopWidth;
  renderApp();

  await screen.findByRole("heading", { level: 1, name: "Dashboard" });
  expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();
});
