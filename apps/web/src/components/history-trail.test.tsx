import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from "@tanstack/react-router";
import { act, render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { installTrail, leftAt, returnTo, useReplacedFrom } from "./history-trail";

function List() {
  const from = useReplacedFrom();
  return <p>{from ? `List from ${from}` : "List"}</p>;
}

async function renderRoutes() {
  const root = createRootRoute({ component: Outlet });
  const list = createRoute({ getParentRoute: () => root, path: "/people", component: List });
  const record = createRoute({ getParentRoute: () => root, path: "/people/$id", component: () => <p>Record</p> });
  const router = createRouter({ routeTree: root.addChildren([list, record]), history: createMemoryHistory({ initialEntries: ["/people?view=a"] }) });
  installTrail(router);
  render(<RouterProvider router={router} />);
  await screen.findByText("List");
  const go = (to: string) => act(() => router.navigate({ to }));
  const index = () => router.history.location.state.__TSR_index;
  return { router, go, index };
}

test("a record opened from the list has it as the entry before, with the view it was left at", async () => {
  const { router, go } = await renderRoutes();
  await go("/people/1");

  expect(leftAt(router, "/people")).toEqual({ search: { view: "a" }, previous: true });

  await go("/people/2");
  expect(leftAt(router, "/people")).toEqual({ search: { view: "a" }, previous: false });
});

test("returning to the list steps back when it is the entry before", async () => {
  const { router, go, index } = await renderRoutes();
  await go("/people/1");

  await act(() => returnTo(router, "/people"));

  expect(router.state.location.href).toBe("/people?view=a");
  expect(index()).toBe(0);
});

test("returning to the list from further on puts it, as it was left, in this entry's place", async () => {
  const { router, go, index } = await renderRoutes();
  await go("/people/1");
  await go("/people/2");

  await act(() => returnTo(router, "/people", { replace: true }));

  expect(router.state.location.href).toBe("/people?view=a");
  expect(index()).toBe(2);
});

test("an entry put in another's place knows the path it replaced, until any other step", async () => {
  const { router, go } = await renderRoutes();
  await go("/people/1");
  await act(() => router.navigate({ to: "/people", replace: true }));
  expect(await screen.findByText("List from /people/1")).toBeDefined();

  await go("/people/2");
  await act(() => router.history.back());
  expect(await screen.findByText("List")).toBeDefined();
});
