import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen } from "@testing-library/react";
import { defineEntityType } from "@jobtracker/shared";
import { Building2, MessageSquare, Users } from "lucide-react";
import { expect, test } from "vitest";
import { entityNavItems } from "./entities";
import type { NavItem } from "./shell/AppShell";
import { createAppRouter } from "./router";

function renderApp(entityNav: readonly NavItem[] = []) {
  const router = createAppRouter({
    entityNav,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(<RouterProvider router={router} />);
}

function fixtureType<const Slug extends string>(slug: Slug, singular: string, plural: string, inNav: boolean) {
  return defineEntityType({
    slug,
    labels: { singular, plural },
    titleField: "name",
    fields: [{ key: "name", label: "Name", kind: "text" }],
    searchable: ["name"],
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

test("each entity type in nav gets an Entities entry that opens its page", async () => {
  const types = [
    fixtureType("organizations", "Organization", "Organizations", true),
    fixtureType("interactions", "Interaction", "Interactions", false),
    fixtureType("contacts", "Contact", "Contacts", true),
  ];
  renderApp(
    entityNavItems(types, {
      organizations: { icon: Building2 },
      interactions: { icon: MessageSquare },
      contacts: { icon: Users },
    }),
  );

  expect(await screen.findByText("Entities")).toBeDefined();
  expect(screen.queryByRole("link", { name: "Interactions" })).toBeNull();
  for (const name of ["Organizations", "Contacts"]) {
    fireEvent.click(await screen.findByRole("link", { name }));
    expect(await screen.findByRole("heading", { level: 1, name })).toBeDefined();
  }
});
