import { copy, count, defaultListState, type ListState, listFieldsOf, organizationType, resolveEntityType } from "@nextrole/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { ListChange } from "./use-list-state";
import { ListToolbar, type ListToolbarProps } from "./ListToolbar";
import { availableViewTypes } from "./ViewTypeSwitch";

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
const context = { options: (list: string) => (list === "organization-kinds" ? [{ id: employer, name: "Employer", position: 0, color: "gray", extras: {} }] : []), linked: () => [] };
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
      viewTypes={availableViewTypes(props.fields ?? fields)}
      loading={false}
      create={{ label: newOrganization, to: "/organizations/new" }}
      searching={{ typeSearch: (search) => change({ search }), settleSearch: () => {} }}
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

const kindFilter = { field: "kind", type: "options", ids: [employer] } as const;

const views = { tabs: <div role="tablist" aria-label={copy.lists.views.tabs} />, actions: <button type="button">{copy.lists.views.resetChanges}</button> };

const order = () => [...document.querySelectorAll("[role=tablist], textarea, button, a")].map((each) => each.getAttribute("aria-label") ?? each.textContent);

const gridRow = (cell: Element) => Number(/\brow-(\d+)\b/.exec(cell.className)?.[1]) - 1;

function rowsOf(elements: readonly HTMLElement[]) {
  const children = [...(document.querySelector("[data-slot=list-toolbar]")?.children ?? [])];
  const grid = children.find((child) => child.classList.contains("grid"));
  const cells = [...(grid?.children ?? [])];
  const tall = Math.max(0, ...cells.map((cell) => gridRow(cell) + 1));
  const rest = children.filter((row) => row !== grid);
  return elements.map((element) => {
    const cell = cells.find((one) => one.contains(element));
    if (cell) return gridRow(cell);
    const at = rest.findIndex((row) => row.contains(element));
    return at === -1 ? -1 : tall + at;
  });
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

test("on a desktop the left side holds the tabs with Reset and Save, then search, Filter and Display; the right side New, then the count and the view type; the chips go below", async () => {
  renderToolbar({ initial: { filters: [kindFilter] }, views });
  await screen.findByRole("button", { name: kindChip });

  expect(order()).toEqual([
    copy.lists.views.tabs,
    copy.lists.views.resetChanges,
    copy.lists.search.label,
    filterOne,
    displayTitle,
    newOrganization,
    viewType.table,
    viewType.kanban,
    kindChip,
    removeKind,
  ]);
  const { tabs, reset, create, search, filter, display, count, kanban, chip } = parts;
  expect(rowsOf([tabs(), reset(), create(), search(), filter(), display(), count(), kanban(), chip()])).toEqual([0, 0, 0, 1, 1, 1, 1, 1, 2]);
  expect(count().compareDocumentPosition(kanban()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test("on a phone the rows are the tabs alone; search, Filter, Display and New; the chips; then Reset and Save", async () => {
  renderToolbar({ width: 400, initial: { filters: [kindFilter] }, views });
  await screen.findByRole("button", { name: kindChip });

  expect(order()).toEqual([copy.lists.views.tabs, copy.lists.search.label, filterOne, displayTitle, newOrganization, kindChip, removeKind, copy.lists.views.resetChanges]);
  const { tabs, reset, create, search, filter, display, chip } = parts;
  expect(rowsOf([tabs(), search(), filter(), display(), create(), chip(), reset()])).toEqual([0, 1, 1, 1, 1, 2, 3]);
  expect(tabs().parentElement?.childElementCount).toBe(1);
  expect(screen.queryByRole("radiogroup", { name: viewType.label })).toBeNull();
});

const shownRows = () =>
  [...(document.querySelector("[data-slot=list-toolbar]")?.children ?? [])].filter((row) => !row.matches("[aria-live]") && (row.textContent !== "" || row.querySelector("button, a, textarea")));

test("on a phone an unchanged view adds no row after the chips", async () => {
  renderToolbar({ width: 400, views: { tabs: null, actions: null } });
  await screen.findByRole("button", { name: displayTitle });

  expect(shownRows()).toHaveLength(1);
});

test("on a phone the view type is the Display sheet's first row, as text, and a choice writes only the view type and keeps the sheet open", async () => {
  const onChange = renderToolbar({ width: 400, views });
  fireEvent.click(await screen.findByRole("button", { name: displayTitle }));

  const sheet = await screen.findByRole("dialog", { name: displayTitle });
  const group = within(sheet).getByRole("radiogroup", { name: viewType.label });
  expect(
    within(group)
      .getAllByRole("radio")
      .map((radio) => radio.textContent),
  ).toEqual([viewType.table, viewType.kanban]);
  const sort = within(sheet).getByRole("button", { name: copy.lists.display.sortedBy(label.name) });
  expect(group.compareDocumentPosition(sort) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

  fireEvent.click(within(group).getByRole("radio", { name: viewType.kanban }));
  expect(onChange).toHaveBeenLastCalledWith({ viewType: "kanban" });
  expect(screen.getByRole("dialog", { name: displayTitle })).toBe(sheet);
});

const fixedViews = { tabs: null, actions: views.actions };

test("on a desktop a fixed view has one row: search, Filter, Display, Reset and Save on the left, New on the right, then the chips", async () => {
  renderToolbar({ fixed: true, initial: { filters: [kindFilter] }, views: fixedViews });
  await screen.findByRole("button", { name: kindChip });

  expect(order()).toEqual([copy.lists.search.label, filterOne, displayTitle, copy.lists.views.resetChanges, newOrganization, kindChip, removeKind]);
  const { reset, create, search, filter, display, chip } = parts;
  expect(rowsOf([search(), filter(), display(), reset(), create(), chip()])).toEqual([0, 0, 0, 0, 0, 1]);
});

test("on a desktop a fixed view with changes and no chips keeps Reset and Save in the search row and adds no row", async () => {
  renderToolbar({ fixed: true, initial: { sort: { field: "kind", direction: "asc" } }, views: fixedViews });
  await screen.findByRole("button", { name: copy.lists.views.resetChanges });

  const { reset, search } = parts;
  expect(rowsOf([search(), reset()])).toEqual([0, 0]);
  expect(shownRows()).toHaveLength(1);
});

test("on a phone a fixed view has no tabs row: search, Filter, Display and New, then the chips, then Reset and Save", async () => {
  renderToolbar({ width: 400, fixed: true, initial: { filters: [kindFilter] }, views: fixedViews });
  await screen.findByRole("button", { name: kindChip });

  expect(order()).toEqual([copy.lists.search.label, filterOne, displayTitle, newOrganization, kindChip, removeKind, copy.lists.views.resetChanges]);
  const { reset, create, search, filter, display, chip } = parts;
  expect(rowsOf([search(), filter(), display(), create(), chip(), reset()])).toEqual([0, 0, 0, 0, 1, 2]);
});

test.each([
  ["on a desktop", desktopWidth],
  ["on a phone", 400],
])("%s a fixed view that is unchanged adds no row for Reset and Save", async (_case, width) => {
  renderToolbar({ width, fixed: true, views: { tabs: null, actions: null } });
  await screen.findByRole("button", { name: displayTitle });

  expect(shownRows()).toHaveLength(1);
});

test.each([
  ["on a desktop", desktopWidth],
  ["on a phone", 400],
])("%s the view type switch is absent when no field can be a board", async (_case, width) => {
  renderToolbar({ width, fields: fields.map((field) => ({ ...field, grouping: null })) });
  fireEvent.click(await screen.findByRole("button", { name: displayTitle }));
  await screen.findByRole(width === desktopWidth ? "menu" : "dialog", { name: displayTitle });

  expect(screen.queryByRole("radiogroup", { name: viewType.label })).toBeNull();
});

test("on a desktop the view type switch stays in the search row and is not in Display", async () => {
  renderToolbar({ views });
  fireEvent.click(await screen.findByRole("button", { name: displayTitle }));

  const panel = await screen.findByRole("menu", { name: displayTitle });
  expect(within(panel).queryByRole("radiogroup", { name: viewType.label })).toBeNull();
  expect(rowsOf([parts.search(), parts.kanban()])).toEqual([1, 1]);
});

test("on a phone a fixed view shows no view type switch and no Group box in Display", async () => {
  renderToolbar({ width: 400, fixed: true, initial: { viewType: "kanban", group: "kind" } });
  fireEvent.click(await screen.findByRole("button", { name: displayTitle }));

  const panel = await screen.findByRole("dialog", { name: displayTitle });
  expect(screen.queryByRole("radiogroup", { name: viewType.label })).toBeNull();
  expect(within(panel).queryByRole("button", { name: copy.lists.display.groupedBy(label.kind) })).toBeNull();
});

test("while the list loads the view type switch shows and waits", async () => {
  renderToolbar({ fields: [], viewTypes: availableViewTypes(fields), matched: undefined, loading: true });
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
])("%s the Filter button is the one way to add a filter", async (_case, width) => {
  renderToolbar({ width, initial: { filters: [kindFilter] } });
  await screen.findByRole("button", { name: kindChip });

  expect(screen.getAllByRole("button", { name: new RegExp(`^${filterTitle}`) })).toHaveLength(1);
});

test.each([
  ["desktop list", desktopWidth, false, true],
  ["phone list", 400, false, false],
  ["desktop fixed view", desktopWidth, true, false],
  ["phone fixed view", 400, true, false],
])("%s: the count is in the one polite region", async (_case, width, fixed, shown) => {
  renderToolbar({ width, fixed });
  await screen.findByRole("button", { name: displayTitle });

  const regions = document.querySelectorAll("[data-slot=list-toolbar] [aria-live=polite]");
  expect(regions).toHaveLength(1);
  expect(regions[0]?.textContent).toBe(count(12, copy.terms.organization.sentence));
  expect(regions[0]?.getAttribute("data-shown")).toBe(String(shown));
});

test("on a phone the Display sheet holds the Sort and Group boxes and the columns, and a group choice goes back to it", async () => {
  const onChange = renderToolbar({ width: 400 });
  fireEvent.click(await screen.findByRole("button", { name: displayTitle }));

  const sheet = await screen.findByRole("dialog", { name: displayTitle });
  expect(within(sheet).getByRole("button", { name: copy.lists.display.sortedBy(label.name) }).textContent).toBe(label.name);
  expect(within(sheet).getByRole("button", { name: new RegExp(`^${copy.lists.columns.title}, `) })).toBeDefined();
  fireEvent.click(within(sheet).getByRole("button", { name: copy.lists.display.noGrouping }));
  fireEvent.click(within(within(sheet).getByRole("listbox", { name: copy.lists.display.groupBy })).getByRole("option", { name: label.kind }));

  expect(onChange).toHaveBeenLastCalledWith({ group: "kind", hiddenColumns: [] });
  expect(screen.getByRole("dialog", { name: displayTitle })).toBe(sheet);
  expect(within(sheet).getByRole("button", { name: copy.lists.display.groupedBy(label.kind) }).textContent).toBe(label.kind);
});

test.each([
  [
    "a sort and a group",
    { sort: { field: "kind", direction: "asc" }, group: "kind" },
    `${displayTitle}, ${copy.lists.display.sortChanged(label.kind, false)}, ${copy.lists.display.groupChanged(label.kind)}`,
  ],
  ["a filter only", { filters: [kindFilter] }, displayTitle],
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

test("the count names the records in the type's words and is read out politely", async () => {
  renderToolbar({ matched: 1 });
  expect(await screen.findByText(`1 ${copy.terms.organization.sentence.one}`)).toHaveProperty("ariaLive", "polite");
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

const hiddenCount = () => document.querySelector<HTMLElement>("[data-slot=hidden-count]");
const liveRegion = () => document.querySelector("[data-slot=list-toolbar] [aria-live=polite]")?.textContent;

test.each([
  ["a desktop list, under New after the count and before the view type", desktopWidth, false, 1],
  ["a desktop fixed view, in the search row before Reset and Save", desktopWidth, true, 0],
  ["a tablet fixed view, in the search row before Reset and Save", 800, true, 0],
  ["a wide phone list, in the Reset and Save row after the chips", 700, false, 3],
  ["a wide phone fixed view, in the Reset and Save row after the chips", 700, true, 2],
])("on %s the toolbar says how many columns are hidden, and the live region says it too", async (_case, width, fixed, row) => {
  renderToolbar({ width, fixed, hidden: 2, views: fixed ? { tabs: null, actions: null } : { tabs: views.tabs, actions: null } });
  await screen.findByRole("button", { name: displayTitle });

  const shown = hiddenCount() as HTMLElement;
  expect(shown.textContent).toBe(copy.lists.board.hidden(2));
  expect(rowsOf([shown])).toEqual([row]);
  expect(liveRegion()).toBe(`${count(12, copy.terms.organization.sentence)}, ${copy.lists.board.hidden(2)}`);
  if (width === desktopWidth && !fixed) expect(parts.count().compareDocumentPosition(shown) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test.each([
  ["list", false],
  ["fixed view", true],
])("on a narrow phone a %s leaves the hidden count to the Display button and the live region, and adds no row", async (_case, fixed) => {
  renderToolbar({ width: 400, fixed, hidden: 2, views: { tabs: null, actions: null } });
  await screen.findByRole("button", { name: displayTitle });

  expect(hiddenCount()).toBeNull();
  expect(liveRegion()).toBe(`${count(12, copy.terms.organization.sentence)}, ${copy.lists.board.hidden(2)}`);
  expect(shownRows()).toHaveLength(1);
});

test.each([
  ["on a desktop", desktopWidth],
  ["on a phone", 400],
])("%s with nothing hidden the toolbar says nothing of hidden columns and adds no row", async (_case, width) => {
  renderToolbar({ width, fixed: true, hidden: 0, views: { tabs: null, actions: null } });
  await screen.findByRole("button", { name: displayTitle });

  expect(hiddenCount()).toBeNull();
  expect(liveRegion()).toBe(count(12, copy.terms.organization.sentence));
  expect(shownRows()).toHaveLength(1);
});

test.each([
  ["on a desktop", desktopWidth],
  ["on a phone", 400],
])("%s showing archived records is a chip after the filters, and its X turns it off", async (_case, width) => {
  const onChange = renderToolbar({ width, archived: 3, initial: { filters: [kindFilter], showArchived: true } });
  const chips = await screen.findByRole("list", { name: copy.lists.filter.filters });

  expect(within(chips).getAllByRole("listitem").at(-1)?.textContent).toBe(copy.lists.display.showingArchived(3));
  fireEvent.click(within(chips).getByRole("button", { name: copy.lists.display.hideArchived }));
  expect(onChange).toHaveBeenLastCalledWith({ showArchived: false });
  expect(screen.queryByText(copy.lists.display.showingArchived(3))).toBeNull();
});
