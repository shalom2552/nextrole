import { copy, count, defaultListState, type ListState, listFieldsOf, organizationType, resolveEntityType } from "@nextrole/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { ListChange } from "./use-list-state";
import { ListToolbar, type ListToolbarProps } from "./ListToolbar";

const fields = listFieldsOf(resolveEntityType(organizationType, []));
const filterTitle = copy.lists.filter.title;
const displayTitle = copy.lists.display.title;
const viewType = copy.lists.viewType;
const filterOne = copy.lists.filter.active(filterTitle, 1);
const newOrganization = "New organization";
const label = { name: copy.records.fields.name, kind: copy.terms.kind.title.one, location: copy.terms.location.title.one };
const kindChip = `${label.kind}: Employer`;
const removeKind = copy.lists.filter.removeChip(label.kind);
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
      create={{ label: newOrganization, to: "/organizations/new" }}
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
  fireEvent.change(await screen.findByRole("textbox", { name: copy.lists.search.label }), { target: { value: "acme" } });

  expect(onChange).toHaveBeenLastCalledWith({ search: "acme" });
});

test("Filter and Display follow the search at every width, in place of Sort, Group and Columns buttons", async () => {
  for (const width of [desktopWidth, 400]) {
    renderToolbar({ width });
    await screen.findByRole("button", { name: displayTitle });
    const buttons = screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"));
    expect(buttons.slice(buttons.indexOf(filterTitle), buttons.indexOf(displayTitle) + 1)).toEqual([filterTitle, displayTitle]);
    cleanup();
  }
});

const kindFilter = { field: "kind", type: "options", ids: [employer] } as const;

test.each([
  ["on a desktop", desktopWidth],
  ["on a phone", 400],
])("%s the Filter button shows how many filters are on, and a chip shows each one", async (_case, width) => {
  renderToolbar({ width, initial: { filters: [kindFilter] } });

  const filter = await screen.findByRole("button", { name: filterOne });
  expect(filter.textContent).toContain("1");
  const chips = screen.getByRole("list", { name: copy.lists.filter.filters });
  expect(within(chips).getByRole("button", { name: kindChip })).toBeDefined();
});

const views = { tabs: <div role="tablist" aria-label={copy.lists.views.tabs} />, actions: <button type="button">{copy.lists.views.resetChanges}</button> };

const order = () => [...document.querySelectorAll("[role=tablist], textarea, button, a")].map((each) => each.getAttribute("aria-label") ?? each.textContent);

function rowsOf(elements: readonly HTMLElement[]) {
  const rows = [...(document.querySelector("[data-slot=list-toolbar]")?.children ?? [])];
  return elements.map((element) => rows.findIndex((row) => row.contains(element)));
}

const parts = {
  tabs: () => screen.getByRole("tablist", { name: copy.lists.views.tabs }),
  reset: () => screen.getByRole("button", { name: copy.lists.views.resetChanges }),
  create: () => screen.getByRole("link", { name: newOrganization }),
  search: () => screen.getByRole("textbox", { name: copy.lists.search.label }),
  filter: () => screen.getByRole("button", { name: filterOne }),
  display: () => screen.getByRole("button", { name: displayTitle }),
  chip: () => screen.getByRole("button", { name: kindChip }),
  count: () => screen.getByText(count(12, copy.terms.organization.sentence)),
  kanban: () => screen.getByRole("radio", { name: viewType.kanban }),
};

test("on a desktop the first row holds the tabs, the view's Reset and Save, the view type, then New; the second search, Filter, Display and the count; the third the chips", async () => {
  renderToolbar({ initial: { filters: [kindFilter] }, views });
  await screen.findByRole("button", { name: kindChip });

  expect(order()).toEqual([copy.lists.views.tabs, copy.lists.views.resetChanges, viewType.table, viewType.kanban, newOrganization, copy.lists.search.label, filterOne, displayTitle, kindChip, removeKind]);
  const { tabs, reset, create, search, filter, display, count, kanban, chip } = parts;
  expect(rowsOf([tabs(), reset(), kanban(), create(), search(), filter(), display(), count(), chip()])).toEqual([0, 0, 0, 0, 1, 1, 1, 1, 2]);
});

test("on a phone the rows are the tabs alone; search, Filter, Display and New; the chips; then Reset and Save, and the count", async () => {
  renderToolbar({ width: 400, initial: { filters: [kindFilter] }, views });
  await screen.findByRole("button", { name: kindChip });

  expect(order()).toEqual([copy.lists.views.tabs, copy.lists.search.label, filterOne, displayTitle, newOrganization, kindChip, removeKind, copy.lists.views.resetChanges]);
  const { tabs, reset, create, search, filter, display, count, chip } = parts;
  expect(rowsOf([tabs(), search(), filter(), display(), create(), chip(), reset(), count()])).toEqual([0, 1, 1, 1, 1, 2, 3, 3]);
  expect(tabs().parentElement?.childElementCount).toBe(1);
  expect(screen.queryByRole("radiogroup", { name: viewType.label })).toBeNull();
});

test("on a phone the view type is the Display sheet's first row, as text, and a choice writes only the view type and keeps the sheet open", async () => {
  const onChange = renderToolbar({ width: 400, views });
  fireEvent.click(await screen.findByRole("button", { name: displayTitle }));

  const sheet = await screen.findByRole("dialog", { name: displayTitle });
  const group = within(sheet).getByRole("radiogroup", { name: viewType.label });
  expect(within(group).getAllByRole("radio").map((radio) => radio.textContent)).toEqual([viewType.table, viewType.kanban]);
  const sort = within(sheet).getByRole("button", { name: copy.lists.display.sortedBy(label.name) });
  expect(group.compareDocumentPosition(sort) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

  fireEvent.click(within(group).getByRole("radio", { name: viewType.kanban }));
  expect(onChange).toHaveBeenLastCalledWith({ viewType: "kanban" });
  expect(screen.getByRole("dialog", { name: displayTitle })).toBe(sheet);
});

const fixedViews = { tabs: null, actions: views.actions };

test("on a desktop a fixed view has no tabs row: search, Filter, Display, the count and New share the first, then the chips end with Reset and Save", async () => {
  renderToolbar({ fixed: true, initial: { filters: [kindFilter] }, views: fixedViews });
  await screen.findByRole("button", { name: kindChip });

  expect(order()).toEqual([copy.lists.search.label, filterOne, displayTitle, newOrganization, kindChip, removeKind, copy.lists.views.resetChanges]);
  const { reset, create, search, filter, display, count, chip } = parts;
  expect(rowsOf([search(), filter(), display(), count(), create(), chip(), reset()])).toEqual([0, 0, 0, 0, 0, 1, 1]);
});

test("on a desktop a fixed view with changes and no chips puts Reset and Save on a row of their own", async () => {
  renderToolbar({ fixed: true, initial: { sort: { field: "kind", direction: "asc" } }, views: fixedViews });
  await screen.findByRole("button", { name: copy.lists.views.resetChanges });

  const { reset, search } = parts;
  expect(rowsOf([search(), reset()])).toEqual([0, 1]);
});

test("on a phone a fixed view has no tabs row: search, Filter, Display and New, then the chips, then Reset and Save, and the count", async () => {
  renderToolbar({ width: 400, fixed: true, initial: { filters: [kindFilter] }, views: fixedViews });
  await screen.findByRole("button", { name: kindChip });

  expect(order()).toEqual([copy.lists.search.label, filterOne, displayTitle, newOrganization, kindChip, removeKind, copy.lists.views.resetChanges]);
  const { reset, create, search, filter, display, count, chip } = parts;
  expect(rowsOf([search(), filter(), display(), create(), chip(), reset(), count()])).toEqual([0, 0, 0, 0, 1, 2, 2]);
});

test.each([
  ["on a desktop", desktopWidth],
  ["on a phone", 400],
])("%s a fixed view that is unchanged adds no row for Reset and Save", async (_case, width) => {
  renderToolbar({ width, fixed: true, views: { tabs: null, actions: null } });
  await screen.findByRole("button", { name: displayTitle });

  const rows = [...(document.querySelector("[data-slot=list-toolbar]")?.children ?? [])].filter((row) => row.textContent !== "" || row.querySelector("button, a, textarea"));
  expect(rows).toHaveLength(width === 400 ? 2 : 1);
});

test.each([
  ["on a desktop", desktopWidth],
  ["on a phone", 400],
])("%s the view type switch is absent when no field can be a board", async (_case, width) => {
  renderToolbar({ width, fields: fields.map((field) => ({ ...field, grouping: null })) });
  fireEvent.click(await screen.findByRole("button", { name: displayTitle }));
  await screen.findByRole("dialog", { name: displayTitle });

  expect(screen.queryByRole("radiogroup", { name: viewType.label })).toBeNull();
});

test("on a desktop the view type switch stays in the tabs row and is not in Display", async () => {
  renderToolbar({ views });
  fireEvent.click(await screen.findByRole("button", { name: displayTitle }));

  const panel = await screen.findByRole("dialog", { name: displayTitle });
  expect(within(panel).queryByRole("radiogroup", { name: viewType.label })).toBeNull();
  expect(rowsOf([parts.tabs(), parts.kanban()])).toEqual([0, 0]);
});

test.each([
  ["on a desktop", desktopWidth],
  ["on a phone", 400],
])("%s a fixed view shows no view type switch and no Group box in Display", async (_case, width) => {
  renderToolbar({ width, fixed: true, initial: { viewType: "kanban", group: "kind" } });
  fireEvent.click(await screen.findByRole("button", { name: displayTitle }));

  const panel = await screen.findByRole("dialog", { name: displayTitle });
  expect(screen.queryByRole("radiogroup", { name: viewType.label })).toBeNull();
  expect(within(panel).queryByRole("button", { name: copy.lists.display.groupedBy(label.kind) })).toBeNull();
});

test("while the list loads the view type switch shows and waits", async () => {
  renderToolbar({ fields: [], matched: undefined, loading: true });
  await screen.findByRole("button", { name: displayTitle });

  expect(screen.getByRole("radio", { name: viewType.kanban })).toHaveProperty("disabled", true);
});

test.each([
  ["on a desktop", desktopWidth],
  ["on a phone", 400],
])("%s New is a filled control-size button linking to the new record's page", async (_case, width) => {
  renderToolbar({ width });
  const create = await screen.findByRole("link", { name: newOrganization });
  expect(create.getAttribute("href")).toBe("/organizations/new");
  expect(create.dataset.variant).toBe("default");
  expect(create.dataset.size).toBe("default");
});

test.each([
  ["on a desktop", desktopWidth],
  ["on a phone", 400],
])("%s the Filter button is the one way to add a filter, and the count shows", async (_case, width) => {
  renderToolbar({ width, initial: { filters: [kindFilter] } });
  await screen.findByRole("button", { name: kindChip });

  expect(screen.getAllByRole("button", { name: new RegExp(`^${filterTitle}`) })).toHaveLength(1);
  expect(screen.getByText(count(12, copy.terms.organization.sentence)).closest(".sr-only")).toBeNull();
});

test("on a phone the Display sheet holds the Sort and Group boxes and the columns, and a group choice goes back to it", async () => {
  const onChange = renderToolbar({ width: 400 });
  fireEvent.click(await screen.findByRole("button", { name: displayTitle }));

  const sheet = await screen.findByRole("dialog", { name: displayTitle });
  expect(within(sheet).getByRole("button", { name: copy.lists.display.sortedBy(label.name) }).textContent).toBe(label.name);
  expect(within(sheet).getByRole("group", { name: copy.lists.columns.title })).toBeDefined();
  fireEvent.click(within(sheet).getByRole("button", { name: copy.lists.display.noGrouping }));
  fireEvent.click(within(within(sheet).getByRole("listbox", { name: copy.lists.display.groupBy })).getByRole("option", { name: label.kind }));

  expect(onChange).toHaveBeenLastCalledWith({ group: "kind" });
  expect(screen.getByRole("dialog", { name: displayTitle })).toBe(sheet);
  expect(within(sheet).getByRole("button", { name: copy.lists.display.groupedBy(label.kind) }).textContent).toBe(label.kind);
});

test.each([
  ["the default sort and no group", {}, displayTitle],
  ["another sort", { sort: { field: "kind", direction: "asc" } }, `${displayTitle}, ${copy.lists.display.sortChanged(label.kind, false)}`],
  ["the title sorted Z to A", { sort: { field: "name", direction: "desc" } }, `${displayTitle}, ${copy.lists.display.sortChanged(label.name, true)}`],
  ["a group", { group: "kind" }, `${displayTitle}, ${copy.lists.display.groupChanged(label.kind)}`],
  ["a sort and a group", { sort: { field: "kind", direction: "asc" }, group: "kind" }, `${displayTitle}, ${copy.lists.display.sortChanged(label.kind, false)}, ${copy.lists.display.groupChanged(label.kind)}`],
  ["a filter only", { filters: [kindFilter] }, displayTitle],
  ["a column hidden", { columns: ["kind"] }, `${displayTitle}, ${copy.lists.columns.shown(2, 3)}`],
  ["a kanban", { viewType: "kanban" }, `${displayTitle}, ${copy.lists.display.kanbanChanged}`],
] as const)("on a phone with %s the Display button is named %s", async (_case, initial, name) => {
  renderToolbar({ width: 400, initial });
  expect(await screen.findByRole("button", { name })).toBeDefined();
});

test.each([
  ["on a desktop, where the switch is outside Display", desktopWidth, false],
  ["on a fixed view, which has no switch", 400, true],
])("a kanban %s does not mark Display changed", async (_case, width, fixed) => {
  renderToolbar({ width, fixed, initial: { viewType: "kanban" } });
  expect(await screen.findByRole("button", { name: displayTitle })).toBeDefined();
  expect(document.querySelector("[data-slot=display-cue]")).toBeNull();
});

test("on a phone a column unchecked in the Display sheet is hidden, and the cue shows it", async () => {
  const onChange = renderToolbar({ width: 400 });
  fireEvent.click(await screen.findByRole("button", { name: displayTitle }));
  const sheet = await screen.findByRole("dialog", { name: displayTitle });
  expect(document.querySelector("[data-slot=display-cue]")).toBeNull();

  fireEvent.click(within(within(sheet).getByRole("group", { name: copy.lists.columns.title })).getByRole("checkbox", { name: label.location }));

  expect(onChange).toHaveBeenLastCalledWith({ columns: ["kind"] });
  expect(document.querySelector(`button[aria-label="${displayTitle}, ${copy.lists.columns.shown(2, 3)}"]`)).not.toBeNull();
  expect(document.querySelector("[data-slot=display-cue]")).not.toBeNull();
});

test("on a phone the Display sheet leaves the keyboard down and sets the sort field and direction", async () => {
  const onChange = renderToolbar({ width: 400 });
  fireEvent.click(await screen.findByRole("button", { name: displayTitle }));

  const sheet = await screen.findByRole("dialog", { name: displayTitle });
  expect(document.activeElement).toBe(sheet);
  fireEvent.click(within(sheet).getByRole("button", { name: copy.lists.display.sortedBy(label.name) }));
  fireEvent.click(within(within(sheet).getByRole("listbox", { name: copy.lists.display.sortBy })).getByRole("option", { name: label.location }));
  fireEvent.click(within(sheet).getByRole("button", { name: copy.common.components.sortDirection.ascending }));

  expect(onChange).toHaveBeenNthCalledWith(1, { sort: { field: "location", direction: "asc" } });
  expect(onChange).toHaveBeenNthCalledWith(2, { sort: { field: "location", direction: "desc" } });
});

test.each([
  [1, copy.terms.organization.sentence.one],
  [12, copy.terms.organization.sentence.many],
  [0, copy.terms.organization.sentence.many],
])("a count of %i names the records in the singular or plural", async (matched, word) => {
  renderToolbar({ matched });
  expect(await screen.findByText(`${matched} ${word}`)).toHaveProperty("ariaLive", "polite");
});

test("while the list loads, search works and the menus wait, named without a field", async () => {
  const onChange = renderToolbar({ fields: [], matched: undefined, loading: true, initial: { group: "kind" } });
  const display = await screen.findByRole("button", { name: displayTitle });
  expect(display).toHaveProperty("disabled", true);
  expect(screen.getByRole("button", { name: filterTitle })).toHaveProperty("disabled", true);
  expect(document.querySelector("[aria-live]")?.textContent).toBe("");

  fireEvent.change(screen.getByRole("textbox", { name: copy.lists.search.label }), { target: { value: "acme" } });
  expect(onChange).toHaveBeenLastCalledWith({ search: "acme" });
});

test("on a phone New is a labeled button named for the record type; with no create, none shows", async () => {
  renderToolbar({ width: 400 });
  const link = await screen.findByRole("link", { name: newOrganization });
  expect(link.textContent).toBe(copy.lists.toolbar.new);
  cleanup();

  renderToolbar({ width: 400, create: undefined });
  await screen.findByRole("button", { name: displayTitle });
  expect(screen.queryByRole("link", { name: newOrganization })).toBeNull();
});
