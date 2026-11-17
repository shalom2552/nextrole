import { defaultListState, type ListState, listFieldsOf, organizationType, resolveEntityType } from "@nextrole/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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
  return (
    <ListToolbar
      fields={fields}
      state={state}
      onChange={change}
      context={context}
      matched={12}
      labels={organizationType.labels}
      loading={false}
      create={{ label: "New organization", to: "/organizations/new" }}
      {...props}
    />
  );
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

test("Filter and Display follow the search at every width, in place of Sort, Group and Columns buttons", async () => {
  for (const width of [desktopWidth, 400]) {
    renderToolbar({ width });
    await screen.findByRole("button", { name: "Display" });
    const buttons = screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"));
    expect(buttons.slice(buttons.indexOf("Filter"), buttons.indexOf("Display") + 1)).toEqual(["Filter", "Display"]);
    cleanup();
  }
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

const views = { tabs: <div role="tablist" aria-label="Views" />, actions: <button type="button">Reset changes</button> };

const order = () => [...document.querySelectorAll("[role=tablist], textarea, button, a")].map((each) => each.getAttribute("aria-label") ?? each.textContent);

// Each element's row: the toolbar's child that holds it.
function rowsOf(elements: readonly HTMLElement[]) {
  const rows = [...(document.querySelector("[data-slot=list-toolbar]")?.children ?? [])];
  return elements.map((element) => rows.findIndex((row) => row.contains(element)));
}

const parts = {
  tabs: () => screen.getByRole("tablist", { name: "Views" }),
  reset: () => screen.getByRole("button", { name: "Reset changes" }),
  create: () => screen.getByRole("link", { name: "New organization" }),
  search: () => screen.getByRole("textbox", { name: "Search" }),
  filter: () => screen.getByRole("button", { name: "Filter, 1 active" }),
  display: () => screen.getByRole("button", { name: "Display" }),
  chip: () => screen.getByRole("button", { name: "Kind: Employer" }),
  count: () => screen.getByText("12 organizations"),
};

test("on a desktop the first row holds the tabs, the view's Reset and Save, then New; the second search, Filter, Display and the count; the third the chips", async () => {
  renderToolbar({ initial: { filters: [kindFilter] }, views });
  await screen.findByRole("button", { name: "Kind: Employer" });

  expect(order()).toEqual(["Views", "Reset changes", "New organization", "Search", "Filter, 1 active", "Display", "Kind: Employer", "Remove Kind filter"]);
  const { tabs, reset, create, search, filter, display, count, chip } = parts;
  expect(rowsOf([tabs(), reset(), create(), search(), filter(), display(), count(), chip()])).toEqual([0, 0, 0, 1, 1, 1, 1, 2]);
});

test("on a phone the rows are the tabs; search, Filter, Display and New; the chips; then the count with Reset and Save", async () => {
  renderToolbar({ width: 400, initial: { filters: [kindFilter] }, views });
  await screen.findByRole("button", { name: "Kind: Employer" });

  expect(order()).toEqual(["Views", "Search", "Filter, 1 active", "Display", "New organization", "Kind: Employer", "Remove Kind filter", "Reset changes"]);
  const { tabs, reset, create, search, filter, display, count, chip } = parts;
  expect(rowsOf([tabs(), search(), filter(), display(), create(), chip(), count(), reset()])).toEqual([0, 1, 1, 1, 1, 2, 3, 3]);
});

test.each([
  ["on a desktop", desktopWidth, "sm"],
  ["on a phone", 400, "default"],
])("%s New is a filled button linking to the new record's page", async (_case, width, size) => {
  renderToolbar({ width });
  const create = await screen.findByRole("link", { name: "New organization" });
  expect(create.getAttribute("href")).toBe("/organizations/new");
  expect(create.dataset.variant).toBe("default");
  expect(create.dataset.size).toBe(size);
});

test.each([
  ["on a desktop", desktopWidth],
  ["on a phone", 400],
])("%s the Filter button is the one way to add a filter, and the count shows", async (_case, width) => {
  renderToolbar({ width, initial: { filters: [kindFilter] } });
  await screen.findByRole("button", { name: "Kind: Employer" });

  expect(screen.queryByRole("button", { name: "Add filter" })).toBeNull();
  expect(screen.getAllByRole("button", { name: /^Filter/ })).toHaveLength(1);
  expect(screen.getByText("12 organizations").closest(".sr-only")).toBeNull();
});

test("on a phone the Display sheet holds the Sort and Group boxes and the columns, and a group choice goes back to it", async () => {
  const onChange = renderToolbar({ width: 400 });
  fireEvent.click(await screen.findByRole("button", { name: "Display" }));

  const sheet = await screen.findByRole("dialog", { name: "Display" });
  expect(within(sheet).getByRole("button", { name: "Sort by Name" }).textContent).toBe("Name");
  expect(within(sheet).getByRole("group", { name: "Columns" })).toBeDefined();
  fireEvent.click(within(sheet).getByRole("button", { name: "No grouping" }));
  fireEvent.click(within(within(sheet).getByRole("listbox", { name: "Group by" })).getByRole("option", { name: "Kind" }));

  expect(onChange).toHaveBeenLastCalledWith({ group: "kind" });
  expect(screen.getByRole("dialog", { name: "Display" })).toBe(sheet);
  expect(within(sheet).getByRole("button", { name: "Group by Kind" }).textContent).toBe("Kind");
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

test("on a phone a column unchecked in the Display sheet is hidden, and the cue shows it", async () => {
  const onChange = renderToolbar({ width: 400 });
  fireEvent.click(await screen.findByRole("button", { name: "Display" }));
  const sheet = await screen.findByRole("dialog", { name: "Display" });
  expect(document.querySelector("[data-slot=display-cue]")).toBeNull();

  fireEvent.click(within(within(sheet).getByRole("group", { name: "Columns" })).getByRole("checkbox", { name: "Location" }));

  expect(onChange).toHaveBeenLastCalledWith({ columns: ["kind"] });
  // Behind the open sheet: the count's live region sits beside it, so the button itself is marked hidden and has no name
  // a query can read.
  expect(document.querySelector('button[aria-label="Display, 2 of 3 columns shown"]')).not.toBeNull();
  expect(document.querySelector("[data-slot=display-cue]")).not.toBeNull();
});

test("on a phone the Display sheet leaves the keyboard down and sets the sort field and direction", async () => {
  const onChange = renderToolbar({ width: 400 });
  fireEvent.click(await screen.findByRole("button", { name: "Display" }));

  const sheet = await screen.findByRole("dialog", { name: "Display" });
  expect(document.activeElement).toBe(sheet);
  fireEvent.click(within(sheet).getByRole("button", { name: "Sort by Name" }));
  fireEvent.click(within(within(sheet).getByRole("listbox", { name: "Sort by" })).getByRole("option", { name: "Location" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "Ascending" }));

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
  const onChange = renderToolbar({ fields: [], matched: undefined, loading: true, initial: { group: "kind" } });
  const display = await screen.findByRole("button", { name: "Display" });
  expect(display).toHaveProperty("disabled", true);
  expect(screen.getByRole("button", { name: "Filter" })).toHaveProperty("disabled", true);
  expect(document.querySelector("[aria-live]")?.textContent).toBe("");

  fireEvent.change(screen.getByRole("textbox", { name: "Search" }), { target: { value: "acme" } });
  expect(onChange).toHaveBeenLastCalledWith({ search: "acme" });
});

test("on a phone New is a labeled button named for the record type; with no create, none shows", async () => {
  renderToolbar({ width: 400 });
  const link = await screen.findByRole("link", { name: "New organization" });
  expect(link.textContent).toBe("New");
  cleanup();

  renderToolbar({ width: 400, create: undefined });
  await screen.findByRole("button", { name: "Display" });
  expect(screen.queryByRole("link", { name: "New organization" })).toBeNull();
});
