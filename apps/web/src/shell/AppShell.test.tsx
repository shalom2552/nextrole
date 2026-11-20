import { copy } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createQueryClient } from "../api/query-client";
import { createAppRouter } from "../router";
import { useShellLevel } from "./AppShell";

const startWidth = window.innerWidth;

beforeEach(() => {
  vi.stubGlobal("fetch", async () => Response.json([]));
});

afterEach(() => {
  window.innerWidth = startWidth;
  vi.unstubAllGlobals();
});

async function renderAppAt(width: number, path = "/", heading: string = copy.app.nav.dashboard) {
  window.innerWidth = width;
  const router = createAppRouter({ entityNav: [], history: createMemoryHistory({ initialEntries: [path] }) });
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

test("from lg the sidebar is open and its toggle, named for what it will do, collapses it to the rail", async () => {
  await renderAppAt(1280);

  expect(sidebarState()).toBe("expanded");
  fireEvent.click(screen.getByRole("button", { name: copy.app.nav.hideSidebar }));
  expect(sidebarState()).toBe("collapsed");
  fireEvent.click(screen.getByRole("button", { name: copy.app.nav.showSidebar }));
  expect(sidebarState()).toBe("expanded");
});

test("below md there is no sidebar", async () => {
  await renderAppAt(500);

  expect(document.querySelector('[data-slot="sidebar"]')).toBeNull();
  expect(screen.getByRole("navigation", { name: copy.app.nav.main })).toBeDefined();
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
