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
  const root = createRootRoute({
    component: () => (
      <>
        <SegmentedNav label="Record types" items={items} />
        <Outlet />
      </>
    ),
  });
  const pages = items.map((item) => createRoute({ getParentRoute: () => root, path: item.to, component: () => <p>{item.label} page</p> }));
  const history = createMemoryHistory({ initialEntries: ["/contacts"] });
  const router = createRouter({ routeTree: root.addChildren(pages), history });
  render(<RouterProvider router={router} />);
  await screen.findByText("Contacts page", {}, { timeout: 5000 });

  fireEvent.click(screen.getByRole("link", { name: "Organizations" }));
  await screen.findByText("Organizations page", {}, { timeout: 5000 });
  fireEvent.click(screen.getByRole("link", { name: "Contacts" }));
  await screen.findByText("Contacts page", {}, { timeout: 5000 });

  await waitFor(() => expect(history.location.state.__TSR_index).toBe(0));
});

test("the current view scrolls into view, so a tab past a phone's edge shows on open", async () => {
  const scrolled = new WeakMap<Element, number>();
  vi.spyOn(Element.prototype, "scrollLeft", "get").mockImplementation(function (this: Element) {
    return scrolled.get(this) ?? 0;
  });
  vi.spyOn(Element.prototype, "scrollLeft", "set").mockImplementation(function (this: Element, value: number) {
    scrolled.set(this, value);
  });
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(150);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(100);
  vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function (this: HTMLElement) {
    return [...document.querySelectorAll("[data-slot=segmented-choice]")].indexOf(this) * 100;
  });
  const root = createRootRoute({
    component: () => (
      <>
        <SegmentedNav label="Record types" items={items} />
        <Outlet />
      </>
    ),
  });
  const pages = items.map((item) => createRoute({ getParentRoute: () => root, path: item.to, component: () => <p>{item.label} page</p> }));
  const router = createRouter({ routeTree: root.addChildren(pages), history: createMemoryHistory({ initialEntries: ["/organizations"] }) });
  render(<RouterProvider router={router} />);
  await screen.findByText("Organizations page");

  const box = screen.getByRole("link", { name: "Organizations" }).parentElement?.parentElement as HTMLElement;
  await waitFor(() => expect(box.scrollLeft).toBe(50));
});

test("the track and its row of choices carry the slots the phone fill rule reads", async () => {
  const root = createRootRoute({
    component: () => (
      <>
        <SegmentedNav label="Record types" items={items} />
        <Outlet />
      </>
    ),
  });
  const pages = items.map((item) => createRoute({ getParentRoute: () => root, path: item.to, component: () => <p>{item.label} page</p> }));
  const router = createRouter({ routeTree: root.addChildren(pages), history: createMemoryHistory({ initialEntries: ["/contacts"] }) });
  render(<RouterProvider router={router} />);
  await screen.findByText("Contacts page");

  const nav = screen.getByRole("navigation", { name: "Record types" });
  expect(nav.getAttribute("data-slot")).toBe("segmented-nav");
  expect(screen.getByRole("link", { name: "Contacts" }).parentElement?.getAttribute("data-slot")).toBe("segmented-nav-choices");
});
