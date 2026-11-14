import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createAppRouter } from "../router";
import { Page } from "./Page";

const desktopWidth = window.innerWidth;

beforeEach(() => {
  window.innerWidth = 500;
});

afterEach(() => {
  window.innerWidth = desktopWidth;
});

function renderPages(path: string) {
  const entityPages = [
    { path: "/things", page: () => <Page title="Things" layout="collection">list</Page> },
    {
      path: "/things/1",
      page: () => (
        <Page title="Thing one" layout="record" parent={{ to: "/things", label: "Things" }}>
          record
        </Page>
      ),
    },
  ];
  const router = createAppRouter({ entityNav: [], entityPages, history: createMemoryHistory({ initialEntries: [path] }) });
  render(<RouterProvider router={router} />);
  return router;
}

test("the page bar's breadcrumb links the parent, then shows the title", async () => {
  renderPages("/things/1");

  const title = await screen.findByRole("heading", { level: 1, name: "Thing one" });
  const breadcrumb = screen.getByRole("navigation", { name: "breadcrumb" });
  const parent = within(breadcrumb).getByRole("link", { name: "Things" });
  expect(parent.getAttribute("href")).toBe("/things");
  expect(breadcrumb.contains(title)).toBe(true);
  expect(parent.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

  fireEvent.click(parent);

  expect(await screen.findByRole("heading", { level: 1, name: "Things" })).toBeDefined();
});

test("the back arrow returns to the page the user came from, not the parent", async () => {
  const router = renderPages("/");
  await screen.findByRole("heading", { level: 1, name: "Dashboard" });
  await router.navigate({ to: "/things/1" });

  fireEvent.click(await screen.findByRole("button", { name: "Back" }));

  expect(await screen.findByRole("heading", { level: 1, name: "Dashboard" })).toBeDefined();
});

test("opened with no history, the back arrow goes to the parent", async () => {
  renderPages("/things/1");

  fireEvent.click(await screen.findByRole("button", { name: "Back" }));

  expect(await screen.findByRole("heading", { level: 1, name: "Things" })).toBeDefined();
});

test("a page without a parent shows the title alone", async () => {
  renderPages("/things");

  expect(await screen.findByRole("heading", { level: 1, name: "Things" })).toBeDefined();
  expect(screen.queryByRole("navigation", { name: "breadcrumb" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
});

test("the document title follows the page: title, then its parent, then the app", async () => {
  const router = renderPages("/things");
  await screen.findByRole("heading", { level: 1, name: "Things" });
  expect(document.title).toBe("Things - JobTracker");

  await router.navigate({ to: "/things/1" });
  await screen.findByRole("heading", { level: 1, name: "Thing one" });
  expect(document.title).toBe("Thing one - Things - JobTracker");
});
