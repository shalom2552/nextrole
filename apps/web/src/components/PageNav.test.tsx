import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { PageNav, type PageNavItem } from "./PageNav";
import { sectionAnchor } from "./section-anchor";

afterEach(() => {
  vi.restoreAllMocks();
});

function renderAt(path: string, items: readonly PageNavItem[], body: () => React.ReactNode = () => null) {
  const root = createRootRoute({
    component: () => (
      <>
        <PageNav label="Tabs" items={items} />
        <Outlet />
      </>
    ),
  });
  const routes = ["/things/one", "/things/two"].map((route) => createRoute({ getParentRoute: () => root, path: route, component: body }));
  const router = createRouter({ routeTree: root.addChildren(routes), history: createMemoryHistory({ initialEntries: [path] }) });
  render(<RouterProvider router={router} />);
}

const current = (nav: HTMLElement) =>
  within(nav)
    .getAllByRole("link")
    .filter((link) => link.hasAttribute("aria-current"))
    .map((link) => link.textContent);

test("route items link to their sub-routes and the current one is marked", async () => {
  renderAt("/things/two", [
    { label: "One", to: "/things/one" },
    { label: "Two", to: "/things/two" },
  ]);

  const nav = await screen.findByRole("navigation", { name: "Tabs" });
  expect(within(nav).getByRole("link", { name: "One" }).getAttribute("href")).toBe("/things/one");
  expect(current(nav)).toEqual(["Two"]);
  expect(within(nav).getByRole("link", { name: "Two" }).getAttribute("aria-current")).toBe("page");

  fireEvent.click(within(nav).getByRole("link", { name: "One" }));

  await vi.waitFor(() => expect(current(nav)).toEqual(["One"]));
});

test("anchor items scroll to their section and mark it current", async () => {
  const scrolled: string[] = [];
  vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (this: Element) {
    if (this.id) scrolled.push(this.id);
  });
  renderAt(
    "/things/one",
    [
      { label: "General", section: "general" },
      { label: "Data", section: "data" },
    ],
    () => (
      <>
        <section id={sectionAnchor("general")}>General</section>
        <section id={sectionAnchor("data")}>Data</section>
      </>
    ),
  );

  const nav = await screen.findByRole("navigation", { name: "Tabs" });
  expect(within(nav).getByRole("link", { name: "Data" }).getAttribute("href")).toBe(`#${sectionAnchor("data")}`);
  expect(current(nav)).toEqual(["General"]);

  fireEvent.click(within(nav).getByRole("link", { name: "Data" }));

  expect(scrolled).toEqual([sectionAnchor("data")]);
  expect(current(nav)).toEqual(["Data"]);
  expect(within(nav).getByRole("link", { name: "Data" }).getAttribute("aria-current")).toBe("location");
});
