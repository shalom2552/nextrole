import { defaultListState, type ListState, listFieldsOf, organizationType, resolveEntityType } from "@jobtracker/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { ListChange } from "./use-list-state";
import { ListToolbar, type ListToolbarProps } from "./ListToolbar";

const fields = listFieldsOf(resolveEntityType(organizationType, []));
const desktopWidth = window.innerWidth;

afterEach(() => {
  window.innerWidth = desktopWidth;
});

type Given = Partial<Omit<ListToolbarProps, "state" | "onChange">>;

function Harness({ onChange, ...props }: Given & { onChange: (patch: Partial<ListState>) => void }) {
  const [state, setState] = useState<ListState>(defaultListState(organizationType));
  const change = (change: ListChange) =>
    setState((current) => {
      const patch = typeof change === "function" ? change(current) : change;
      onChange(patch);
      return { ...current, ...patch };
    });
  return <ListToolbar fields={fields} state={state} onChange={change} matched={12} labels={organizationType.labels} loading={false} {...props} />;
}

function renderToolbar({ width = desktopWidth, ...props }: Given & { width?: number } = {}) {
  window.innerWidth = width;
  const onChange = vi.fn();
  const router = createRouter({ routeTree: createRootRoute({ component: () => <Harness onChange={onChange} {...props} /> }), history: createMemoryHistory() });
  render(
    <TooltipProvider>
      <RouterProvider router={router} />
    </TooltipProvider>,
  );
  return onChange;
}

test("typing in the search calls back with the search", async () => {
  const onChange = renderToolbar();
  fireEvent.change(await screen.findByRole("textbox", { name: "Search" }), { target: { value: "acme" } });

  expect(onChange).toHaveBeenLastCalledWith({ search: "acme" });
});

test("on a desktop Sort is in the toolbar and there is no Display", async () => {
  renderToolbar();

  expect(await screen.findByRole("button", { name: /^Sort by/ })).toBeDefined();
  expect(screen.queryByRole("button", { name: "Display" })).toBeNull();
});

test("on a phone Display replaces Sort and holds it in a sheet that leaves the keyboard down", async () => {
  const onChange = renderToolbar({ width: 400 });
  expect(screen.queryByRole("button", { name: /^Sort by/ })).toBeNull();
  fireEvent.click(await screen.findByRole("button", { name: "Display" }));

  const sheet = await screen.findByRole("dialog", { name: "Display" });
  expect(document.activeElement).toBe(sheet);
  fireEvent.click(within(sheet).getByRole("option", { name: "Location" }));
  fireEvent.click(within(sheet).getByRole("radio", { name: "Descending" }));

  expect(onChange).toHaveBeenNthCalledWith(1, { sort: { field: "location", direction: "asc" } });
  expect(onChange).toHaveBeenNthCalledWith(2, { sort: { field: "location", direction: "desc" } });
});

test.each([
  [1, "organization"],
  [12, "organizations"],
  [0, "organizations"],
])("a count of %i names the records in the singular or plural", async (matched, word) => {
  renderToolbar({ matched });
  expect(await screen.findByText(`${matched} ${word}`)).toHaveProperty("ariaLive", "polite");
});

test("while the list loads, search works and the menus wait, named without a field", async () => {
  const onChange = renderToolbar({ fields: [], matched: undefined, loading: true });
  const sort = await screen.findByRole("button", { name: "Sort" });
  expect(sort.textContent).toBe("Sort");
  expect(sort).toHaveProperty("disabled", true);
  expect(document.querySelector("[aria-live]")?.textContent).toBe("");

  fireEvent.change(screen.getByRole("textbox", { name: "Search" }), { target: { value: "acme" } });
  expect(onChange).toHaveBeenLastCalledWith({ search: "acme" });
});
