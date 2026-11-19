import { copy, type CustomFieldDefinition, defaultListState, type ListField, type ListState, listFieldsOf, organizationType, resolveEntityType } from "@nextrole/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { DisplayButton } from "./DisplayButton";
import { sortChanged } from "./SortPicker";
import type { ListChange } from "./use-list-state";

const fields = listFieldsOf(resolveEntityType(organizationType, []));
const label = { name: copy.records.fields.name, kind: copy.terms.kind.title.one, location: copy.terms.location.title.one, updated: copy.lists.state.updated };

const recent = { field: "updatedAt", direction: "desc" } as const;
// As a type whose list opens on its most recently updated records marks it.
const recentFirst = fields.map((field) => (field.key === "updatedAt" ? { ...field, opensOn: "desc" as const } : field));

const desktopWidth = window.innerWidth;

afterEach(() => {
  window.innerWidth = desktopWidth;
});

interface HarnessProps {
  start: ListState;
  listFields: readonly ListField[];
  touch: boolean;
  onState: (state: ListState) => void;
}

function Harness({ start, listFields, touch, onState }: HarnessProps) {
  const [state, setState] = useState(start);
  onState(state);
  const onChange = (change: ListChange) => setState((was) => ({ ...was, ...(typeof change === "function" ? change(was) : change) }));
  return <DisplayButton fields={listFields} state={state} onChange={onChange} context={{ options: () => [] }} touch={touch} disabled={false} />;
}

function renderDisplay({ width = desktopWidth, initial = {}, listFields = fields }: { width?: number; initial?: Partial<ListState>; listFields?: readonly ListField[] } = {}) {
  window.innerWidth = width;
  let latest: ListState = { ...defaultListState(organizationType), ...initial };
  const start = latest;
  const component = () => <Harness start={start} listFields={listFields} touch={width < 768} onState={(state) => (latest = state)} />;
  const router = createRouter({ routeTree: createRootRoute({ component }), history: createMemoryHistory() });
  render(
    <TooltipProvider>
      <RouterProvider router={router} />
    </TooltipProvider>,
  );
  return { state: () => latest };
}

async function openPanel() {
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${copy.lists.display.title}`) }));
  return within(await screen.findByRole("dialog", { name: copy.lists.display.title }));
}

test("the Sort box opens a list of only the fields that sort, then Updated, the current one checked", async () => {
  renderDisplay();
  const panel = await openPanel();
  fireEvent.click(panel.getByRole("button", { name: copy.lists.display.sortedBy(label.name) }));

  const options = within(panel.getByRole("listbox", { name: copy.lists.display.sortBy })).getAllByRole("option");
  expect(options.map((option) => option.textContent)).toEqual([label.name, label.kind, label.location, label.updated]);
  expect(options.map((option) => option.getAttribute("aria-checked"))).toEqual(["true", "false", "false", "false"]);
});

test("a field choice keeps the direction, goes back to the panel, and shows in the Sort box", async () => {
  const { state } = renderDisplay({ initial: { sort: { field: "name", direction: "desc" } } });
  const panel = await openPanel();
  fireEvent.click(panel.getByRole("button", { name: copy.lists.display.sortedBy(label.name) }));
  fireEvent.click(panel.getByRole("option", { name: label.kind }));

  expect(state().sort).toEqual({ field: "kind", direction: "desc" });
  expect(panel.getByRole("button", { name: copy.lists.display.sortedBy(label.kind) }).textContent).toBe(label.kind);
  expect(screen.getByRole("button", { name: `${copy.lists.display.title}, ${copy.lists.display.sortChanged(label.kind, true)}` })).toBeDefined();
});

test("leaving the order a list opens on starts the new field A to Z; going back takes its own direction again", async () => {
  const { state } = renderDisplay({ initial: { sort: recent }, listFields: recentFirst });
  const panel = await openPanel();
  fireEvent.click(panel.getByRole("button", { name: copy.lists.display.sortedBy(label.updated) }));
  fireEvent.click(panel.getByRole("option", { name: label.name }));
  expect(state().sort).toEqual({ field: "name", direction: "asc" });

  fireEvent.click(panel.getByRole("button", { name: copy.lists.display.sortedBy(label.name) }));
  fireEvent.click(panel.getByRole("option", { name: label.updated }));
  expect(state().sort).toEqual(recent);
});

test("the direction button says which way the list runs and flips it", async () => {
  const { state } = renderDisplay();
  const panel = await openPanel();

  fireEvent.click(panel.getByRole("button", { name: copy.common.components.sortDirection.ascending }));
  expect(state().sort).toEqual({ field: "name", direction: "desc" });
  fireEvent.click(panel.getByRole("button", { name: copy.common.components.sortDirection.descending }));
  expect(state().sort).toEqual({ field: "name", direction: "asc" });
});

const base = { entityType: "organizations", position: 0, showInTable: false, kind: "number", min: null, max: null } as const;
const many: CustomFieldDefinition[] = [1, 2, 3, 4, 5].map((n) => ({ ...base, id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, label: `Score ${n}` }));

test("past seven fields the list has a search that finds a field by its name", async () => {
  renderDisplay({ listFields: listFieldsOf(resolveEntityType(organizationType, many)) });
  const panel = await openPanel();
  fireEvent.click(panel.getByRole("button", { name: copy.lists.display.sortedBy(label.name) }));

  fireEvent.change(panel.getByPlaceholderText(copy.lists.searchFields), { target: { value: "score 4" } });
  expect(within(panel.getByRole("listbox", { name: copy.lists.display.sortBy })).getAllByRole("option").map((option) => option.textContent)).toEqual(["Score 4"]);
});

test("changed words the sort only when it is not the title, A to Z", () => {
  const state = defaultListState(organizationType);
  expect(sortChanged(state, fields)).toBeNull();
  expect(sortChanged({ ...state, sort: { field: "name", direction: "desc" } }, fields)).toBe(copy.lists.display.sortChanged(label.name, true));
  expect(sortChanged({ ...state, sort: { field: "kind", direction: "asc" } }, fields)).toBe(copy.lists.display.sortChanged(label.kind, false));
  expect(sortChanged(state, [])).toBeNull();
});

test("a list that opens on another order words the sort only when it differs from that one", () => {
  const recent = { field: "updatedAt", direction: "desc" } as const;
  const state = { ...defaultListState(organizationType), sort: recent };
  expect(sortChanged(state, recentFirst)).toBeNull();
  expect(sortChanged({ ...state, sort: { field: "name", direction: "asc" } }, recentFirst)).toBe(copy.lists.display.sortChanged(label.name, false));
  expect(sortChanged({ ...state, sort: { field: "updatedAt", direction: "asc" } }, recentFirst)).toBe(copy.lists.display.sortChanged(label.updated, false));
});
