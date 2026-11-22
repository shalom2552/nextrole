import { applicationType, boardFields, copy, defaultListState, type ListField, type ListState, listFieldsOf, organizationType, resolveEntityType } from "@nextrole/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { DisplayButton } from "./DisplayButton";
import type { ListChange } from "./use-list-state";

const fields = listFieldsOf(resolveEntityType(organizationType, []));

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

test("the Group box opens a list of no grouping and the groupable fields, no grouping checked", async () => {
  renderDisplay();
  const panel = await openPanel();
  expect(panel.getByRole("button", { name: copy.lists.display.noGrouping }).textContent).toBe(copy.lists.display.noGrouping);
  fireEvent.click(panel.getByRole("button", { name: copy.lists.display.noGrouping }));

  const options = within(panel.getByRole("listbox", { name: copy.lists.display.groupBy })).getAllByRole("option");
  const groupable = fields.filter((field) => field.grouping !== null).map((field) => field.label);
  expect(groupable.length).toBeGreaterThan(0);
  expect(options.map((option) => option.textContent)).toEqual([copy.lists.display.noGrouping, ...groupable]);
  expect(options.map((option) => option.getAttribute("aria-checked"))).toEqual(["true", ...groupable.map(() => "false")]);
});

test("a choice sets the group, goes back to the panel and shows in the Group box, and no grouping clears it", async () => {
  const { state } = renderDisplay();
  const field = fields.find((candidate) => candidate.grouping !== null);
  if (!field) throw new Error("no groupable field");
  const panel = await openPanel();
  fireEvent.click(panel.getByRole("button", { name: copy.lists.display.noGrouping }));
  fireEvent.click(panel.getByRole("option", { name: field.label }));

  expect(state().group).toBe(field.key);
  const box = panel.getByRole("button", { name: copy.lists.display.groupedBy(field.label) });
  expect(box.textContent).toBe(field.label);
  expect(screen.getByRole("button", { name: `${copy.lists.display.title}, ${copy.lists.display.groupChanged(field.label)}` })).toBeDefined();

  fireEvent.click(box);
  expect(panel.getByRole("option", { name: field.label }).getAttribute("aria-checked")).toBe("true");
  fireEvent.click(panel.getByRole("option", { name: copy.lists.display.noGrouping }));
  expect(state().group).toBeNull();
  expect(panel.getByRole("button", { name: copy.lists.display.noGrouping })).toBeDefined();
});

test("with no groupable field the list offers only no grouping", async () => {
  renderDisplay({ listFields: fields.map((field) => ({ ...field, grouping: null })) });
  const panel = await openPanel();
  fireEvent.click(panel.getByRole("button", { name: copy.lists.display.noGrouping }));

  const options = within(panel.getByRole("listbox", { name: copy.lists.display.groupBy })).getAllByRole("option");
  expect(options.map((option) => option.textContent)).toEqual([copy.lists.display.noGrouping]);
  expect(options[0]?.getAttribute("aria-checked")).toBe("true");
});

const builtIn = listFieldsOf(resolveEntityType(applicationType, []));
const several = builtIn.find((field) => field.key === "role");
if (!several?.grouping) throw new Error("no Role field");
const applicationFields = [...builtIn, { ...several, key: "tags", label: "Tags", grouping: { ...several.grouping, dropValue: null } }];
const stage = copy.terms.stage.title.one;
const role = copy.terms.role.title.one;

test("in a kanban the Group list offers only the fields a board can group by, with no No Grouping", async () => {
  const { state } = renderDisplay({ listFields: applicationFields, initial: { viewType: "kanban", group: "stage" } });
  const panel = await openPanel();
  fireEvent.click(panel.getByRole("button", { name: copy.lists.display.groupedBy(stage) }));

  const options = within(panel.getByRole("listbox", { name: copy.lists.display.groupBy })).getAllByRole("option");
  const board = boardFields(applicationFields).map((field) => field.label);
  expect(board.length).toBeLessThan(applicationFields.filter((field) => field.grouping !== null).length);
  expect(options.map((option) => option.textContent)).toEqual(board);
  expect(options.map((option) => option.getAttribute("aria-checked"))).toEqual(board.map((label) => String(label === stage)));

  fireEvent.click(panel.getByRole("option", { name: role }));
  expect(state()).toMatchObject({ viewType: "kanban", group: "role" });
});

test("in a kanban the board's default group raises no cue, and another group does", async () => {
  renderDisplay({ listFields: applicationFields, initial: { viewType: "kanban", group: "stage" } });
  const button = await screen.findByRole("button", { name: copy.lists.display.title });
  expect(button.querySelector("[data-slot=display-cue]")).toBeNull();
  cleanup();

  renderDisplay({ listFields: applicationFields, initial: { viewType: "kanban", group: "role" } });
  expect(await screen.findByRole("button", { name: `${copy.lists.display.title}, ${copy.lists.display.groupChanged(role)}` })).toBeDefined();
});

test("in a table the board's default group still raises the cue", async () => {
  renderDisplay({ listFields: applicationFields, initial: { group: "stage" } });
  expect(await screen.findByRole("button", { name: `${copy.lists.display.title}, ${copy.lists.display.groupChanged(stage)}` })).toBeDefined();
});
