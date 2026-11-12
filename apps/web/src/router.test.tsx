import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { defineEntityType } from "@jobtracker/shared";
import { Building2, MessageSquare, Users } from "lucide-react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { entityNavItems, entityPageRoutes } from "./entities/parts";
import type { NavItem, PageRoute } from "./shell/nav";
import { createAppRouter } from "./router";

beforeEach(() => {
  vi.stubGlobal("fetch", async () => Response.json([]));
});

afterEach(() => {
  vi.unstubAllGlobals();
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
    labels: { singular, plural },
    titleField: "name",
    fields: [{ key: "name", label: "Name", kind: "text" }],
    searchable: ["name"],
    recordPage: { facts: [] },
    capabilities: { taggable: true, linkable: true, inNav },
  });
}

test("each Workspace entry opens its page", async () => {
  renderApp();

  for (const name of ["Calendar", "Pipeline", "Docs", "Stats", "Dashboard"]) {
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
    organizations: { icon: Building2 },
    interactions: { icon: MessageSquare },
    contacts: { icon: Users },
  };
  renderApp(entityNavItems(types, parts), entityPageRoutes(types, parts));

  const collections = await screen.findByRole("group", { name: "Collections" });
  expect(screen.queryByRole("link", { name: "Interactions" })).toBeNull();
  for (const name of ["Organizations", "Contacts"]) {
    fireEvent.click(within(collections).getByRole("link", { name }));
    expect(await screen.findByRole("heading", { level: 1, name })).toBeDefined();
  }
});
