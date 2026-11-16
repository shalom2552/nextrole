import { defaultListState, type ListState, listFieldsOf, organizationType, resolveEntityType } from "@jobtracker/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { ListChange } from "./use-list-state";
import { ListToolbar, type ListToolbarProps } from "./ListToolbar";

const fields = listFieldsOf(resolveEntityType(organizationType, []));
const employer = "00000000-0000-4000-8000-000000000001";
const context = { options: (list: string) => (list === "organization-kinds" ? [{ id: employer, name: "Employer", position: 0, color: "gray", extras: {} }] : []) };
const desktopWidth = window.innerWidth;

afterEach(() => {
  window.innerWidth = desktopWidth;
});

type Given = Partial<Omit<ListToolbarProps, "state" | "onChange">> & { initial?: Partial<ListState> };

function Harness({ onChange, initial, ...props }: Given & { onChange: (patch: Partial<ListState>) => void }) {
  const [state, setState] = useState<ListState>({ ...defaultListState(organizationType), ...initial });
  const change = (change: ListChange) =>
    setState((current) => {
      const patch = typeof change === "function" ? change(current) : change;
      onChange(patch);
      return { ...current, ...patch };
    });
  return <ListToolbar fields={fields} state={state} onChange={change} context={context} matched={12} labels={organizationType.labels} loading={false} {...props} />;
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

test("on a desktop Filter, Sort, Group and Columns are in the toolbar in that order, and there is no Display", async () => {
  renderToolbar();

  const sort = await screen.findByRole("button", { name: /^Sort by/ });
  const buttons = screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"));
  expect(buttons.slice(buttons.indexOf("Filter"), buttons.indexOf("Columns") + 1)).toEqual(["Filter", sort.getAttribute("aria-label"), "Group", "Columns"]);
  expect(screen.queryByRole("button", { name: "Display" })).toBeNull();
});

const kindFilter = { field: "kind", type: "options", ids: [employer] } as const;

test.each([
  ["on a desktop", desktopWidth],
  ["on a phone", 400],
])("%s the Filter button shows how many filters are on, and a chip shows each one", async (_case, width) => {
  renderToolbar({ width, initial: { filters: [kindFilter] } });

  const filter = await screen.findByRole("button", { name: "Filter, 1 active" });
  expect(filter.textContent).toContain("1");
  const chips = screen.getByRole("list", { name: "Filters" });
  expect(within(chips).getByRole("button", { name: "Kind: Employer" })).toBeDefined();
});

test("with no filters there is no chip row", async () => {
  renderToolbar();
  await screen.findByRole("button", { name: "Filter" });
  expect(screen.queryByRole("list", { name: "Filters" })).toBeNull();
});

test("on a phone the Display sheet lists Sort and Group with their choices, Filter keeps its own button, and a group choice goes back to the list", async () => {
  const onChange = renderToolbar({ width: 400 });
  expect(screen.queryByRole("button", { name: /^Group/ })).toBeNull();
  expect(await screen.findByRole("button", { name: "Filter" })).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Display" }));

  const sheet = await screen.findByRole("dialog", { name: "Display" });
  expect(within(sheet).getAllByRole("button", { name: /^(Sort|Group)/ }).map((row) => row.textContent)).toEqual(["SortName, ascending", "GroupNo grouping"]);
  fireEvent.click(within(sheet).getByRole("button", { name: "Group" }));
  fireEvent.click(within(within(sheet).getByRole("listbox", { name: "Group by" })).getByRole("option", { name: "Kind" }));

  expect(onChange).toHaveBeenLastCalledWith({ group: "kind" });
  expect(screen.getByRole("dialog", { name: "Display" })).toBe(sheet);
  expect(within(sheet).getByRole("button", { name: "Group by Kind" }).textContent).toBe("GroupKind");
});

test.each([
  ["the default sort and no group", {}, "Display"],
  ["another sort", { sort: { field: "kind", direction: "asc" } }, "Display, sorted by Kind"],
  ["the title sorted Z to A", { sort: { field: "name", direction: "desc" } }, "Display, sorted by Name descending"],
  ["a group", { group: "kind" }, "Display, grouped by Kind"],
  ["a sort and a group", { sort: { field: "kind", direction: "asc" }, group: "kind" }, "Display, sorted by Kind, grouped by Kind"],
  ["a filter only", { filters: [kindFilter] }, "Display"],
  ["a column hidden", { columns: ["kind"] }, "Display, 2 of 3 columns shown"],
] as const)("on a phone with %s the Display button is named %s", async (_case, initial, name) => {
  renderToolbar({ width: 400, initial });
  expect(await screen.findByRole("button", { name })).toBeDefined();
});

test("on a phone the Display sheet has a Columns row with its choice, which opens the column list, and the cue shows a hidden column", async () => {
  const onChange = renderToolbar({ width: 400 });
  fireEvent.click(await screen.findByRole("button", { name: "Display" }));
  const sheet = await screen.findByRole("dialog", { name: "Display" });
  expect(within(sheet).getByRole("button", { name: "Columns" }).textContent).toBe("ColumnsDefault");
  expect(document.querySelector("[data-slot=display-cue]")).toBeNull();

  fireEvent.click(within(sheet).getByRole("button", { name: "Columns" }));
  fireEvent.click(within(within(sheet).getByRole("listbox", { name: "Shown columns" })).getByRole("option", { name: "Location" }));

  expect(onChange).toHaveBeenLastCalledWith({ columns: ["kind"] });
  fireEvent.click(within(sheet).getByRole("button", { name: "Back" }));
  expect(within(sheet).getByRole("button", { name: "Columns, 2 of 3 shown" }).textContent).toBe("Columns2 of 3");
  expect(screen.getByRole("button", { name: "Display, 2 of 3 columns shown", hidden: true })).toBeDefined();
  expect(document.querySelector("[data-slot=display-cue]")).not.toBeNull();
});

test("on a phone Display replaces Sort and holds it in a sheet that leaves the keyboard down", async () => {
  const onChange = renderToolbar({ width: 400 });
  expect(screen.queryByRole("button", { name: /^Sort by/ })).toBeNull();
  fireEvent.click(await screen.findByRole("button", { name: "Display" }));

  const sheet = await screen.findByRole("dialog", { name: "Display" });
  expect(document.activeElement).toBe(sheet);
  fireEvent.click(within(sheet).getByRole("button", { name: /^Sort by Name/ }));
  fireEvent.click(within(within(sheet).getByRole("listbox", { name: "Sort by" })).getByRole("option", { name: "Location" }));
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
