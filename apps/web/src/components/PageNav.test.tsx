import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, onTestFinished, test, vi } from "vitest";
import { PageNav, type PageNavItem } from "./PageNav";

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
  const history = createMemoryHistory({ initialEntries: [path] });
  const router = createRouter({ routeTree: root.addChildren(routes), history });
  render(<RouterProvider router={router} />);
  return history;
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

test("switching items replaces the history entry, so Back skips them", async () => {
  const history = renderAt("/things/one", [
    { label: "One", to: "/things/one" },
    { label: "Two", to: "/things/two" },
  ]);
  const nav = await screen.findByRole("navigation", { name: "Tabs" });

  fireEvent.click(within(nav).getByRole("link", { name: "Two" }));
  await vi.waitFor(() => expect(current(nav)).toEqual(["Two"]));
  fireEvent.click(within(nav).getByRole("link", { name: "One" }));
  await vi.waitFor(() => expect(current(nav)).toEqual(["One"]));

  expect(history.location.state.__TSR_index).toBe(0);
});

test("the current item scrolls into view, so a tab past the phone's edge shows on open", async () => {
  const scrolled: Element[] = [];
  vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (this: Element) {
    scrolled.push(this);
  });

  renderAt("/things/two", [
    { label: "One", to: "/things/one" },
    { label: "Two", to: "/things/two" },
  ]);

  const nav = await screen.findByRole("navigation", { name: "Tabs" });
  await vi.waitFor(() => expect(scrolled).toEqual([within(nav).getByRole("link", { name: "Two" })]));
});

test("the current item scrolls into view again once the web font has loaded and widened the tabs", async () => {
  let fontsLoaded = () => {};
  const ready = new Promise<void>((resolve) => {
    fontsLoaded = resolve;
  });
  Object.defineProperty(document, "fonts", { configurable: true, value: { ready } });
  const scroll = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});

  try {
    renderAt("/things/two", [
      { label: "One", to: "/things/one" },
      { label: "Two", to: "/things/two" },
    ]);
    await vi.waitFor(() => expect(scroll).toHaveBeenCalledTimes(1));
    fontsLoaded();
    await vi.waitFor(() => expect(scroll).toHaveBeenCalledTimes(2));
  } finally {
    Reflect.deleteProperty(document, "fonts");
  }
});

test("a nav each page draws for itself slides on the page it opens, not the one it leaves", async () => {
  const items = [
    { label: "One", to: "/things/one" },
    { label: "Two", to: "/things/two" },
  ];
  const slid: string[] = [];
  onTestFinished(() => void Reflect.deleteProperty(HTMLElement.prototype, "animate"));
  Object.defineProperty(HTMLElement.prototype, "animate", {
    configurable: true,
    value(this: HTMLElement) {
      slid.push(this.closest("main")?.dataset.page ?? "");
      return { effect: { getComputedTiming: () => ({ progress: null }) }, cancel: () => undefined, pause: () => undefined, addEventListener: () => undefined, startTime: null };
    },
  });
  const root = createRootRoute({ component: Outlet });
  const routes = items.map((item) =>
    createRoute({
      getParentRoute: () => root,
      path: item.to,
      component: () => (
        <main data-page={item.label}>
          <PageNav label="Tabs" items={items} />
        </main>
      ),
    }),
  );
  const router = createRouter({ routeTree: root.addChildren(routes), history: createMemoryHistory({ initialEntries: ["/things/one"] }) });
  render(<RouterProvider router={router} />);
  const nav = await screen.findByRole("navigation", { name: "Tabs" });

  fireEvent.click(within(nav).getByRole("link", { name: "Two" }));

  await vi.waitFor(() => expect(current(screen.getByRole("navigation", { name: "Tabs" }))).toEqual(["Two"]));
  expect(slid).toEqual(["Two"]);
});
