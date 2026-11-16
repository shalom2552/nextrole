import { type CustomFieldDefinition, defaultListState, type ListField, type ListState, listFieldsOf, organizationType, resolveEntityType } from "@jobtracker/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { columnsChanged } from "./ColumnsSection";
import { DisplayButton } from "./DisplayButton";
import type { ListChange } from "./use-list-state";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const base = { entityType: "organizations" } as const;
const custom: CustomFieldDefinition[] = [
  { ...base, position: 0, showInTable: true, id: uuid(1), label: "Headcount", kind: "number", min: null, max: null },
  { ...base, position: 1, showInTable: false, id: uuid(2), label: "Website", kind: "url" },
];
const fields = listFieldsOf(resolveEntityType(organizationType, custom));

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
  fireEvent.click(await screen.findByRole("button", { name: /^Display/ }));
  return within(await screen.findByRole("dialog", { name: "Display" }));
}

async function openColumns() {
  const panel = await openPanel();
  return { panel, list: within(panel.getByRole("group", { name: "Columns" })) };
}

const rows = (list: ReturnType<typeof within>) =>
  list.getAllByRole("checkbox").map((box: HTMLElement) => [box.closest("label")?.textContent, box.getAttribute("aria-checked"), (box as HTMLButtonElement).disabled]);

test("lists every field that can be a column in the panel, the title first and fixed, the default set checked", async () => {
  renderDisplay();
  const { panel, list } = await openColumns();

  expect(rows(list)).toEqual([
    ["Name", "true", true],
    ["Kind", "true", false],
    ["Location", "true", false],
    ["Headcount", "true", false],
    ["Website", "false", false],
  ]);
  expect(panel.queryByRole("button", { name: "Reset columns" })).toBeNull();
});

test("hiding and showing columns stays in the panel, keeps field order, and the Display button says so", async () => {
  const { state } = renderDisplay();
  const { list } = await openColumns();

  fireEvent.click(list.getByRole("checkbox", { name: "Location" }));
  fireEvent.click(list.getByRole("checkbox", { name: "Website" }));

  expect(state().columns).toEqual(["kind", uuid(1), uuid(2)]);
  expect(screen.getByRole("dialog", { name: "Display" })).toBeDefined();
  expect(list.getByRole("checkbox", { name: "Location" }).getAttribute("aria-checked")).toBe("false");
  expect(screen.getByRole("button", { name: "Display, 4 of 5 columns shown" })).toBeDefined();
});

test("Reset columns goes back to the default set and keeps focus in the panel", async () => {
  const { state } = renderDisplay({ initial: { columns: ["kind"] } });
  const { panel } = await openColumns();

  fireEvent.click(panel.getByRole("button", { name: "Reset columns" }));

  await waitFor(() => expect(state().columns).toBeNull());
  expect(panel.queryByRole("button", { name: "Reset columns" })).toBeNull();
  expect(document.activeElement).toBe(panel.getByRole("checkbox", { name: "Kind" }));
  expect(screen.getByRole("button", { name: "Display" })).toBeDefined();
});

test("checking back the one hidden column of the default set reads as the default again", async () => {
  const { state } = renderDisplay();
  const { list } = await openColumns();

  fireEvent.click(list.getByRole("checkbox", { name: "Kind" }));
  expect(state().columns).toEqual(["location", uuid(1)]);
  fireEvent.click(list.getByRole("checkbox", { name: "Kind" }));

  expect(state().columns).toBeNull();
});

test("the title cannot be hidden", async () => {
  const { state } = renderDisplay();
  const { list } = await openColumns();

  fireEvent.click(list.getByRole("checkbox", { name: "Name" }));

  expect(state().columns).toBeNull();
});

test("changed words the shown columns only when they differ from the default", () => {
  const state = defaultListState(organizationType);
  expect(columnsChanged(state, fields)).toBeNull();
  expect(columnsChanged({ ...state, columns: ["location", "kind", uuid(1)] }, fields)).toBeNull();
  expect(columnsChanged({ ...state, columns: ["kind"] }, fields)).toBe("2 of 5 columns shown");
  expect(columnsChanged({ ...state, columns: ["kind"] }, [])).toBeNull();
});
