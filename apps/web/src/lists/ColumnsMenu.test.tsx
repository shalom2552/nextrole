import { type CustomFieldDefinition, defaultListState, type ListState, listFieldsOf, organizationType, resolveEntityType } from "@jobtracker/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { expect, test } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { columnsMenu } from "./ColumnsMenu";
import { ToolbarMenuButton } from "./ToolbarMenu";
import type { ListChange } from "./use-list-state";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const base = { entityType: "organizations" } as const;
const custom: CustomFieldDefinition[] = [
  { ...base, position: 0, showInTable: true, id: uuid(1), label: "Headcount", kind: "number", min: null, max: null },
  { ...base, position: 1, showInTable: false, id: uuid(2), label: "Website", kind: "url" },
];
const fields = listFieldsOf(resolveEntityType(organizationType, custom));
const context = { options: () => [] };

interface HarnessProps {
  initial: ListState;
  listFields: typeof fields;
  disabled: boolean;
  onState: (state: ListState) => void;
}

function Harness({ initial, listFields, disabled, onState }: HarnessProps) {
  const [state, setState] = useState(initial);
  onState(state);
  const onChange = (change: ListChange) => setState((current) => ({ ...current, ...(typeof change === "function" ? change(current) : change) }));
  return <ToolbarMenuButton menu={columnsMenu} fields={listFields} state={state} onChange={onChange} context={context} touch={false} disabled={disabled} />;
}

function renderColumns(initial: Partial<ListState> = {}, listFields = fields, disabled = false) {
  let latest: ListState = { ...defaultListState(organizationType), ...initial };
  const start = latest;
  const component = () => <Harness initial={start} listFields={listFields} disabled={disabled} onState={(state) => (latest = state)} />;
  const router = createRouter({ routeTree: createRootRoute({ component }), history: createMemoryHistory() });
  render(
    <TooltipProvider>
      <RouterProvider router={router} />
    </TooltipProvider>,
  );
  return { columns: () => latest.columns };
}

const button = () => screen.findByRole("button", { name: /^Columns/ });

async function openMenu() {
  fireEvent.click(await button());
  return within(await screen.findByRole("listbox", { name: "Shown columns" }));
}

const rows = (list: Awaited<ReturnType<typeof openMenu>>) =>
  list.getAllByRole("option").map((option) => [option.textContent, option.getAttribute("aria-checked"), option.getAttribute("aria-disabled") === "true"]);

test("columnsMenu shows in the Display sheet on a phone", () => {
  expect(columnsMenu.display).toBe(true);
});

test("lists every field that can be a column, the title first and fixed, the default set checked", async () => {
  renderColumns();
  expect((await button()).textContent).toBe("Columns");

  const list = await openMenu();

  expect(rows(list)).toEqual([
    ["Name", "true", true],
    ["Kind", "true", false],
    ["Location", "true", false],
    ["Headcount", "true", false],
    ["Website", "false", false],
  ]);
  expect(screen.queryByRole("button", { name: "Reset columns" })).toBeNull();
});

test("hiding and showing columns stays open, keeps field order, and shows the change on the button", async () => {
  const { columns } = renderColumns();
  const list = await openMenu();

  fireEvent.click(list.getByRole("option", { name: "Location" }));
  fireEvent.click(list.getByRole("option", { name: "Website" }));

  await waitFor(() => expect(columns()).toEqual(["kind", uuid(1), uuid(2)]));
  expect(screen.getByRole("dialog", { name: "Columns" })).toBeDefined();
  expect(list.getByRole("option", { name: "Location" }).getAttribute("aria-checked")).toBe("false");
  const changed = await button();
  expect(changed.textContent).toBe("Columns: 4 of 5");
  expect(changed.getAttribute("aria-label")).toBe("Columns, 4 of 5 shown");
});

test("Reset columns goes back to the default set and keeps focus in the menu", async () => {
  const { columns } = renderColumns({ columns: ["kind"] });
  expect((await button()).textContent).toBe("Columns: 2 of 5");
  await openMenu();

  fireEvent.click(screen.getByRole("button", { name: "Reset columns" }));

  await waitFor(() => expect(columns()).toBeNull());
  expect(screen.queryByRole("button", { name: "Reset columns" })).toBeNull();
  expect(screen.getByRole("dialog", { name: "Columns" }).contains(document.activeElement)).toBe(true);
  expect((await button()).textContent).toBe("Columns");
});

test("checking back the one hidden column of the default set reads as the default again", async () => {
  const { columns } = renderColumns();
  const list = await openMenu();

  fireEvent.click(list.getByRole("option", { name: "Kind" }));
  await waitFor(() => expect(columns()).toEqual(["location", uuid(1)]));
  fireEvent.click(list.getByRole("option", { name: "Kind" }));

  await waitFor(() => expect(columns()).toBeNull());
  expect((await button()).textContent).toBe("Columns");
});

test("the title cannot be hidden", async () => {
  const { columns } = renderColumns();
  const list = await openMenu();

  fireEvent.click(list.getByRole("option", { name: "Name" }));

  expect(columns()).toBeNull();
});

test("while the list loads the button waits, named without a count", async () => {
  renderColumns({ columns: ["kind"] }, [], true);
  const loading = await button();
  expect(loading.textContent).toBe("Columns");
  expect(loading).toHaveProperty("disabled", true);
});

test("changed words the shown columns only when they differ from the default", () => {
  const state = defaultListState(organizationType);
  expect(columnsMenu.changed(state, fields)).toBeNull();
  expect(columnsMenu.changed({ ...state, columns: ["location", "kind", uuid(1)] }, fields)).toBeNull();
  expect(columnsMenu.changed({ ...state, columns: ["kind"] }, fields)).toBe("2 of 5 columns shown");
  expect(columnsMenu.face({ ...state, columns: ["kind"] }, fields).value).toBe("2 of 5");
  expect(columnsMenu.face(state, fields).value).toBe("Default");
});
