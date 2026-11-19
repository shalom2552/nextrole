import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test } from "vitest";
import { SegmentedNav } from "./SegmentedNav";

const items = [
  { label: "Contacts", to: "/contacts" },
  { label: "Organizations", to: "/organizations" },
];

test("with replace, switching between the views keeps one history entry", async () => {
  const root = createRootRoute({ component: () => (<><SegmentedNav label="Record types" items={items} replace /><Outlet /></>) });
  const pages = items.map((item) => createRoute({ getParentRoute: () => root, path: item.to, component: () => <p>{item.label} page</p> }));
  const history = createMemoryHistory({ initialEntries: ["/contacts"] });
  const router = createRouter({ routeTree: root.addChildren(pages), history });
  render(<RouterProvider router={router} />);
  await screen.findByText("Contacts page");

  fireEvent.click(screen.getByRole("link", { name: "Organizations" }));
  await screen.findByText("Organizations page");
  fireEvent.click(screen.getByRole("link", { name: "Contacts" }));
  await screen.findByText("Contacts page");

  await waitFor(() => expect(history.location.state.__TSR_index).toBe(0));
});
