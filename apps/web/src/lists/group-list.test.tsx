import { applicationType, boardFields, copy, listFieldsOf, resolveEntityType } from "@nextrole/shared";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { builtInFields as fields, renderDisplay } from "./filter-fixtures";

const desktopWidth = window.innerWidth;

afterEach(() => {
  window.innerWidth = desktopWidth;
});

async function openPanel() {
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${copy.lists.display.title}`) }));
  return within(await screen.findByRole("dialog", { name: copy.lists.display.title }));
}

test("the Group box opens a list of no grouping and the groupable fields, no grouping checked", async () => {
  renderDisplay({ width: 400 });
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
  const { state } = renderDisplay({ width: 400 });
  const field = fields.find((candidate) => candidate.grouping !== null);
  if (!field) throw new Error("no groupable field");
  const panel = await openPanel();
  fireEvent.click(panel.getByRole("button", { name: copy.lists.display.noGrouping }));
  fireEvent.click(panel.getByRole("option", { name: field.label }));

  expect(state().group).toBe(field.key);
  const box = panel.getByRole("button", { name: copy.lists.display.groupedBy(field.label) });
  expect(box.textContent).toBe(field.label);
  expect(screen.getByRole("button", { name: `${copy.lists.display.title}, ${copy.lists.display.groupChanged(field.label)}`, hidden: true })).toBeDefined();

  fireEvent.click(box);
  expect(panel.getByRole("option", { name: field.label }).getAttribute("aria-checked")).toBe("true");
  fireEvent.click(panel.getByRole("option", { name: copy.lists.display.noGrouping }));
  expect(state().group).toBeNull();
  expect(panel.getByRole("button", { name: copy.lists.display.noGrouping })).toBeDefined();
});

test("with no groupable field the list offers only no grouping", async () => {
  renderDisplay({ width: 400, listFields: fields.map((field) => ({ ...field, grouping: null })) });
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

test("in a kanban the Group list offers only the fields a board can group by, with no No Grouping, and a choice shows every column", async () => {
  const { state } = renderDisplay({ width: 400, listFields: applicationFields, initial: { viewType: "kanban", group: "stage", hiddenColumns: ["~none"] } });
  const panel = await openPanel();
  fireEvent.click(panel.getByRole("button", { name: copy.lists.display.groupedBy(stage) }));

  const options = within(panel.getByRole("listbox", { name: copy.lists.display.groupBy })).getAllByRole("option");
  const board = boardFields(applicationFields).map((field) => field.label);
  expect(board.length).toBeLessThan(applicationFields.filter((field) => field.grouping !== null).length);
  expect(options.map((option) => option.textContent)).toEqual(board);
  expect(options.map((option) => option.getAttribute("aria-checked"))).toEqual(board.map((label) => String(label === stage)));
  for (const date of [copy.terms.applied.title, copy.terms.lastContact.title]) expect(board).not.toContain(date);

  fireEvent.click(panel.getByRole("option", { name: role }));
  expect(state()).toMatchObject({ viewType: "kanban", group: "role", hiddenColumns: [] });
});

test("in a table the Group list offers every date, built-in and computed", async () => {
  renderDisplay({ width: 400, listFields: applicationFields });
  const panel = await openPanel();
  fireEvent.click(panel.getByRole("button", { name: copy.lists.display.noGrouping }));

  const options = within(panel.getByRole("listbox", { name: copy.lists.display.groupBy }))
    .getAllByRole("option")
    .map((option) => option.textContent);
  for (const date of [copy.terms.applied.title, copy.terms.lastContact.title]) expect(options).toContain(date);
});

test("a relation groups a table, and is never a board's column field", async () => {
  const organization = copy.terms.organization.title.one;
  renderDisplay({ width: 400, listFields: applicationFields });
  let panel = await openPanel();
  fireEvent.click(panel.getByRole("button", { name: copy.lists.display.noGrouping }));
  expect(within(panel.getByRole("listbox", { name: copy.lists.display.groupBy })).getByRole("option", { name: organization })).toBeDefined();
  cleanup();

  renderDisplay({ width: 400, listFields: applicationFields, initial: { viewType: "kanban", group: "stage" } });
  panel = await openPanel();
  fireEvent.click(panel.getByRole("button", { name: copy.lists.display.groupedBy(stage) }));
  expect(within(panel.getByRole("listbox", { name: copy.lists.display.groupBy })).queryByRole("option", { name: organization })).toBeNull();
});

test("in a kanban the board's default group raises no cue, and another group does", async () => {
  renderDisplay({ width: 400, listFields: applicationFields, initial: { viewType: "kanban", group: "stage" } });
  const button = await screen.findByRole("button", { name: copy.lists.display.title });
  expect(button.querySelector("[data-slot=display-cue]")).toBeNull();
  cleanup();

  renderDisplay({ width: 400, listFields: applicationFields, initial: { viewType: "kanban", group: "role" } });
  expect(await screen.findByRole("button", { name: `${copy.lists.display.title}, ${copy.lists.display.groupChanged(role)}` })).toBeDefined();
});

test("in a table the board's default group still raises the cue", async () => {
  renderDisplay({ width: 400, listFields: applicationFields, initial: { group: "stage" } });
  expect(await screen.findByRole("button", { name: `${copy.lists.display.title}, ${copy.lists.display.groupChanged(stage)}` })).toBeDefined();
});

test("grouping by a date sorts the list by it, newest first, unless the list is already sorted by it", async () => {
  const applied = copy.terms.applied.title;
  const pickGroup = async (name: string) => {
    const panel = await openPanel();
    fireEvent.click(panel.getByRole("button", { name: copy.lists.display.noGrouping }));
    fireEvent.click(panel.getByRole("option", { name }));
  };
  const { state } = renderDisplay({ width: 400, listFields: applicationFields, initial: { sort: { field: "role", direction: "asc" } } });
  await pickGroup(applied);
  expect(state()).toMatchObject({ group: "applied", sort: { field: "applied", direction: "desc" } });
  cleanup();

  const again = renderDisplay({ width: 400, listFields: applicationFields, initial: { sort: { field: "applied", direction: "asc" } } });
  await pickGroup(applied);
  expect(again.state()).toMatchObject({ group: "applied", sort: { field: "applied", direction: "asc" } });
  cleanup();

  const other = renderDisplay({ width: 400, listFields: applicationFields, initial: { sort: { field: "applied", direction: "asc" } } });
  await pickGroup(role);
  expect(other.state()).toMatchObject({ group: "role", sort: { field: "applied", direction: "asc" } });
});
