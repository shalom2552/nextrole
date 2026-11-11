import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen } from "@testing-library/react";
import { Building2, Users } from "lucide-react";
import { expect, test } from "vitest";
import type { EntityType } from "./entities";
import { createAppRouter } from "./router";

function renderApp(entityTypes: readonly EntityType[] = []) {
  const router = createAppRouter({
    entityTypes,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(<RouterProvider router={router} />);
}

test("each Workspace entry opens its page", async () => {
  renderApp();

  for (const name of ["Planner", "Pipeline", "Docs", "Stats", "Dashboard"]) {
    fireEvent.click(await screen.findByRole("link", { name }));
    expect(await screen.findByRole("heading", { level: 1, name })).toBeDefined();
  }
});

test("each entity type gets an Entities entry that opens its page", async () => {
  renderApp([
    { slug: "organizations", label: "Organizations", icon: Building2 },
    { slug: "contacts", label: "Contacts", icon: Users },
  ]);

  expect(await screen.findByText("Entities")).toBeDefined();
  for (const name of ["Organizations", "Contacts"]) {
    fireEvent.click(await screen.findByRole("link", { name }));
    expect(await screen.findByRole("heading", { level: 1, name })).toBeDefined();
  }
});

test("no entity types, no Entities section", async () => {
  renderApp([]);

  expect(await screen.findByText("Workspace")).toBeDefined();
  expect(screen.queryByText("Entities")).toBeNull();
});
