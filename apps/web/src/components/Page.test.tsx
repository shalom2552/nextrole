import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createAppRouter } from "../router";

const desktopWidth = window.innerWidth;

beforeEach(() => {
  window.innerWidth = 500;
});

afterEach(() => {
  window.innerWidth = desktopWidth;
});

test("below md the page bar holds the sidebar trigger before the title, and it opens the sidebar", async () => {
  const router = createAppRouter({ entityNav: [], history: createMemoryHistory({ initialEntries: ["/"] }) });
  render(<RouterProvider router={router} />);

  const title = await screen.findByRole("heading", { level: 1, name: "Dashboard" });
  const bar = title.closest("header");
  if (!bar) throw new Error("the title is not in a page bar");
  const trigger = within(bar).getByRole("button", { name: "Toggle Sidebar" });
  expect(trigger.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.queryByRole("dialog", { name: "Sidebar" })).toBeNull();

  fireEvent.click(trigger);

  const sidebar = await screen.findByRole("dialog", { name: "Sidebar" });
  expect(within(sidebar).getByRole("link", { name: "Settings" })).toBeDefined();
});
