import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { copy, defineEntityType } from "@nextrole/shared";
import { Building2, MessageSquare, Users } from "lucide-react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { entityNavItems, entityPageRoutes } from "./entities/parts";
import type { NavItem, PageRoute } from "./shell/nav";
import { createAppRouter } from "./router";
import { answerEmpty } from "./notifications/fake-api";

beforeEach(() => {
  vi.stubGlobal("fetch", answerEmpty);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderApp(entityNav: readonly NavItem[] = [], entityPages: readonly PageRoute[] = []) {
  const router = createAppRouter({
    entityNav,
    entityPages,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

function fixtureType<const Slug extends string>(slug: Slug, singular: string, plural: string, inNav: boolean) {
  return defineEntityType({
    slug,
    labels: { title: { one: singular, many: plural }, sentence: { one: singular.toLowerCase(), many: plural.toLowerCase() } },
    titleField: "name",
    fields: [{ key: "name", label: "Name", kind: "text" }],
    searchable: ["name"],
    recordPage: { facts: [] },
    capabilities: { taggable: true, linkable: true, inNav, savedViews: true },
  });
}

test("each Workspace entry opens its page", async () => {
  renderApp();

  for (const name of [copy.app.nav.calendar, copy.app.nav.pipeline, copy.app.nav.docs, copy.app.nav.stats, copy.app.nav.dashboard]) {
    fireEvent.click(await screen.findByRole("link", { name }));
    expect(await screen.findByRole("heading", { level: 1, name })).toBeDefined();
  }
});

test("each entity type in nav gets a Collections entry that opens its page", async () => {
  const types = [
    fixtureType("organizations", "Organization", "Organizations", true),
    fixtureType("interactions", "Interaction", "Interactions", false),
    fixtureType("contacts", "Contact", "Contacts", true),
  ];
  const parts = {
    organizations: { icon: Building2, shortcut: "o" },
    interactions: { icon: MessageSquare, shortcut: "i" },
    contacts: { icon: Users, shortcut: "c" },
  };
  renderApp(entityNavItems(types, parts), entityPageRoutes(types, parts));

  const collections = await screen.findByRole("group", { name: copy.app.nav.collections });
  expect(screen.queryByRole("link", { name: "Interactions" })).toBeNull();
  for (const name of ["Organizations", "Contacts"]) {
    fireEvent.click(within(collections).getByRole("link", { name }));
    expect(await screen.findByRole("heading", { level: 1, name })).toBeDefined();
  }
});

function Broken(): never {
  throw new Error("render failed");
}

test("a page that fails to render shows an error inside the shell, without the bell that may have failed, and retrying renders it again", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  let broken = true;
  const page = () => (broken ? <Broken /> : <h1>Recovered</h1>);
  renderApp([{ path: "/flaky", label: "Flaky", icon: Users }], [{ path: "/flaky", page }]);

  fireEvent.click(await screen.findByRole("link", { name: "Flaky" }));

  const alert = await screen.findByRole("alert");
  expect(within(alert).queryByText(/render failed/)).toBeNull();
  expect(screen.getByRole("link", { name: copy.app.nav.dashboard })).toBeDefined();
  expect(screen.queryByRole("button", { name: copy.app.notifications.named(0) })).toBeNull();
  const lines = [screen.getByRole("heading", { level: 1 }), ...within(alert).getAllByRole("paragraph")].map((line) => line.textContent);
  expect(lines).toHaveLength(3);
  expect(lines.some((line, index) => lines.some((other, at) => at !== index && other && line?.includes(other)))).toBe(false);
  broken = false;
  fireEvent.click(within(alert).getByRole("button", { name: copy.common.retry }));
  expect(await screen.findByRole("heading", { name: "Recovered" })).toBeDefined();
});

test("when the shell itself fails, the app shows an error with a retry button instead of a blank page", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  renderApp([{ path: "/broken", label: "Broken", icon: Broken as unknown as typeof Users }]);

  const alert = await screen.findByRole("alert");
  expect(within(alert).getByRole("button", { name: copy.common.retry })).toBeDefined();
  expect(within(alert).queryByText(/render failed/)).toBeNull();
});
