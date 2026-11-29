import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { SegmentedNav } from "./SegmentedNav";

afterEach(() => {
  vi.restoreAllMocks();
});

const items = [
  { label: "Contacts", to: "/contacts" },
  { label: "Organizations", to: "/organizations" },
];

test("switching between the views keeps one history entry", async () => {
  const root = createRootRoute({ component: () => (<><SegmentedNav label="Record types" items={items} /><Outlet /></>) });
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

test("the current view scrolls into view, so a tab past a phone's edge shows on open", async () => {
  const scrolled: Element[] = [];
  vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (this: Element) {
    scrolled.push(this);
  });
  const root = createRootRoute({ component: () => (<><SegmentedNav label="Record types" items={items} /><Outlet /></>) });
  const pages = items.map((item) => createRoute({ getParentRoute: () => root, path: item.to, component: () => <p>{item.label} page</p> }));
  const router = createRouter({ routeTree: root.addChildren(pages), history: createMemoryHistory({ initialEntries: ["/organizations"] }) });
  render(<RouterProvider router={router} />);
  await screen.findByText("Organizations page");

  await waitFor(() => expect(scrolled).toEqual([screen.getByRole("link", { name: "Organizations" })]));
});

test("the track and its row of choices carry the slots the phone fill rule reads", async () => {
  const root = createRootRoute({ component: () => (<><SegmentedNav label="Record types" items={items} /><Outlet /></>) });
  const pages = items.map((item) => createRoute({ getParentRoute: () => root, path: item.to, component: () => <p>{item.label} page</p> }));
  const router = createRouter({ routeTree: root.addChildren(pages), history: createMemoryHistory({ initialEntries: ["/contacts"] }) });
  render(<RouterProvider router={router} />);
  await screen.findByText("Contacts page");

  const nav = screen.getByRole("navigation", { name: "Record types" });
  expect(nav.getAttribute("data-slot")).toBe("segmented-nav");
  expect(screen.getByRole("link", { name: "Contacts" }).parentElement?.getAttribute("data-slot")).toBe("segmented-nav-choices");
});
