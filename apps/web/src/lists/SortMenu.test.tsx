import { defaultListState, type ListState, listFieldsOf, organizationType, resolveEntityType } from "@jobtracker/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { ListChange } from "./use-list-state";
import { sortMenu } from "./SortMenu";
import { ToolbarMenuButton } from "./ToolbarMenu";

const fields = listFieldsOf(resolveEntityType(organizationType, []));
const desktopWidth = window.innerWidth;

afterEach(() => {
  window.innerWidth = desktopWidth;
});

function Harness({ onChange }: { onChange: (patch: Partial<ListState>) => void }) {
  const [state, setState] = useState<ListState>(defaultListState(organizationType));
  const change = (change: ListChange) =>
    setState((current) => {
      const patch = typeof change === "function" ? change(current) : change;
      onChange(patch);
      return { ...current, ...patch };
    });
  return <ToolbarMenuButton menu={sortMenu} fields={fields} state={state} onChange={change} context={{ options: () => [] }} touch={false} disabled={false} />;
}

function renderSort(onChange = vi.fn()) {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <Harness onChange={onChange} /> }), history: createMemoryHistory() });
  render(
    <TooltipProvider>
      <RouterProvider router={router} />
    </TooltipProvider>,
  );
  return onChange;
}

const sortButton = () => screen.findByRole("button", { name: /^Sort by/ });

test("lists only the fields that sort, the current one checked, in a popover a screen reader names", async () => {
  renderSort();
  fireEvent.click(await sortButton());

  const popover = await screen.findByRole("dialog", { name: "Sort" });
  const options = within(within(popover).getByRole("listbox", { name: "Sort by" })).getAllByRole("option");
  expect(options.map((option) => option.textContent)).toEqual(["Name", "Kind", "Location"]);
  expect(options.map((option) => option.getAttribute("aria-checked"))).toEqual(["true", "false", "false"]);
});

test("a field choice keeps the direction and the menu open", async () => {
  const onChange = renderSort();
  fireEvent.click(await sortButton());
  fireEvent.click(await screen.findByRole("option", { name: "Kind" }));

  expect(onChange).toHaveBeenLastCalledWith({ sort: { field: "kind", direction: "asc" } });
  expect(screen.getByRole("option", { name: "Kind" }).getAttribute("aria-checked")).toBe("true");
  expect(await sortButton()).toHaveProperty("textContent", "Kind");
});

test("the direction is set from the menu and shows on the button", async () => {
  const onChange = renderSort();
  expect((await sortButton()).getAttribute("aria-label")).toMatch(/ascending/);
  fireEvent.click(await sortButton());
  const direction = await screen.findByRole("radiogroup", { name: "Direction" });
  fireEvent.click(within(direction).getAllByRole("radio")[1] as HTMLElement);

  expect(onChange).toHaveBeenLastCalledWith({ sort: { field: "name", direction: "desc" } });
  expect((await sortButton()).getAttribute("aria-label")).toMatch(/descending/);
});

test("Shift+Tab from the direction closes the menu and goes back to the Sort button", async () => {
  renderSort();
  const button = await sortButton();
  fireEvent.click(button);
  const direction = await screen.findByRole("radio", { name: "Ascending" });
  act(() => direction.focus());
  fireEvent.keyDown(direction, { key: "Tab", shiftKey: true });

  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Sort" })).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(button));
});
