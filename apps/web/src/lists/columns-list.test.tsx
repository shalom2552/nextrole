import { copy, type CustomFieldDefinition, defaultListState, listFieldsOf, organizationType, resolveEntityType } from "@nextrole/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { columnsChanged } from "./columns-list";
import { renderDisplay as renderWith } from "./filter-fixtures";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const base = { entityType: "organizations" } as const;
const custom: CustomFieldDefinition[] = [
  { ...base, position: 0, showInTable: true, showOnCards: false, showOnCalendar: false, id: uuid(1), label: "Headcount", kind: "number", min: null, max: null },
  { ...base, position: 1, showInTable: false, showOnCards: false, showOnCalendar: false, id: uuid(2), label: "Website", kind: "url" },
];
const fields = listFieldsOf(resolveEntityType(organizationType, custom));
const label = { name: copy.records.fields.name, kind: copy.terms.kind.title.one, location: copy.terms.location.title.one };

const renderDisplay = (options: Parameters<typeof renderWith>[0] = {}) => renderWith({ width: 400, listFields: fields, ...options });

const desktopWidth = window.innerWidth;

afterEach(() => {
  window.innerWidth = desktopWidth;
});

async function openPanel() {
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${copy.lists.display.title}`) }));
  return within(await screen.findByRole("dialog", { name: copy.lists.display.title }));
}

async function openColumns() {
  const panel = await openPanel();
  fireEvent.click(panel.getByRole("button", { name: new RegExp(`^${copy.lists.columns.title}, `) }));
  return { panel, list: within(panel.getByRole("group", { name: copy.lists.columns.title })) };
}

const rows = (list: ReturnType<typeof within>) =>
  list.getAllByRole("checkbox").map((box: HTMLElement) => [box.closest("label")?.textContent, box.getAttribute("aria-checked"), (box as HTMLButtonElement).disabled]);

test("lists every field that can be a column in the panel, the title first and fixed, the default set checked", async () => {
  renderDisplay({ width: 400 });
  const { panel, list } = await openColumns();

  expect(rows(list)).toEqual([
    [label.name, "true", true],
    [label.kind, "true", false],
    [label.location, "true", false],
    ["Headcount", "true", false],
    ["Website", "false", false],
  ]);
  expect(panel.queryByRole("button", { name: copy.lists.columns.reset })).toBeNull();
});

test("hiding and showing columns stays in the panel, keeps field order, and the Display button says so", async () => {
  const { state } = renderDisplay({ width: 400 });
  const { list } = await openColumns();

  fireEvent.click(list.getByRole("checkbox", { name: label.location }));
  fireEvent.click(list.getByRole("checkbox", { name: "Website" }));

  expect(state().columns).toEqual(["kind", uuid(1), uuid(2)]);
  expect(screen.getByRole("dialog", { name: copy.lists.columns.title })).toBeDefined();
  expect(list.getByRole("checkbox", { name: label.location }).getAttribute("aria-checked")).toBe("false");
  expect(screen.getByRole("button", { name: `${copy.lists.display.title}, ${copy.lists.columns.shown(4, 5)}`, hidden: true })).toBeDefined();
});

test("Reset columns goes back to the default set and keeps focus in the panel", async () => {
  const { state } = renderDisplay({ width: 400, initial: { columns: ["kind"] } });
  const { panel } = await openColumns();

  fireEvent.click(panel.getByRole("button", { name: copy.lists.columns.reset }));

  await waitFor(() => expect(state().columns).toBeNull());
  expect(panel.queryByRole("button", { name: copy.lists.columns.reset })).toBeNull();
  expect(document.activeElement).toBe(panel.getByRole("checkbox", { name: label.kind }));
  expect(screen.getByRole("button", { name: copy.lists.display.title, hidden: true })).toBeDefined();
});

test("changed words the shown columns only when they differ from the default", () => {
  const state = defaultListState(organizationType);
  expect(columnsChanged(state, fields)).toBeNull();
  expect(columnsChanged({ ...state, columns: ["location", "kind", uuid(1)] }, fields)).toBeNull();
  expect(columnsChanged({ ...state, columns: ["kind"] }, fields)).toBe(copy.lists.columns.shown(2, 5));
  expect(columnsChanged({ ...state, columns: ["kind"] }, [])).toBeNull();
});
