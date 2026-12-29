import { cardSetup, copy, groupKeyOf, type ListState, organizationType, resolveEntityType } from "@nextrole/shared";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import type { KanbanHidden } from "../components/Kanban";
import type { BoardDisplay } from "./board-columns";
import { builtInFields, renderDisplay } from "./filter-fixtures";

const displayTitle = copy.lists.display.title;
const label = { name: copy.records.fields.name, kind: copy.terms.kind.title.one, location: copy.terms.location.title.one };
const desktopWidth = window.innerWidth;

afterEach(() => {
  window.innerWidth = desktopWidth;
});

async function finishClosing() {
  await waitFor(() => expect(document.querySelector("[role=dialog][data-state=closed]")).not.toBeNull());
  const sheet = document.querySelector("[role=dialog][data-state=closed]") as HTMLElement;
  const end = Object.assign(new Event("animationend", { bubbles: true }), { animationName: getComputedStyle(sheet).animationName });
  act(() => {
    sheet.dispatchEvent(end);
  });
}

async function openMenu() {
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${displayTitle}`) }));
  return within(await screen.findByRole("menu", { name: new RegExp(`^${displayTitle}`) }));
}

async function openList(title: string, box = title) {
  const menu = await openMenu();
  fireEvent.click(menu.getByRole("menuitem", { name: new RegExp(`^${box}, `) }));
  return within(await screen.findByRole("menu", { name: title }));
}

const menuControls = () => [...screen.getByRole("menu").querySelectorAll("[role^=menuitem]")].map((item) => item.getAttribute("aria-label") ?? item.textContent);

const columnsBox = (shown: number, all: number) => copy.lists.columns.box(copy.lists.columns.title, copy.lists.columns.boxText(shown, all));

test("on a desktop Display is a labeled button whose menu holds Sort, its direction, Group, Columns and Show Archived, in that order", async () => {
  renderDisplay();
  expect((await screen.findByRole("button", { name: displayTitle })).textContent).toBe(displayTitle);

  await openMenu();
  expect(menuControls()).toEqual([
    copy.lists.display.sortedBy(label.name),
    copy.common.components.sortDirection.ascending,
    copy.lists.display.noGrouping,
    columnsBox(3, 3),
    copy.lists.display.showArchived,
  ]);
});

test("on a desktop a box opens its list beside the menu, and a choice leaves both open", async () => {
  const { state } = renderDisplay();
  const menu = await openMenu();

  fireEvent.click(menu.getByRole("menuitem", { name: copy.lists.display.noGrouping }));
  const list = within(await screen.findByRole("menu", { name: copy.lists.display.group }));
  fireEvent.click(list.getByRole("menuitemradio", { name: label.kind }));

  expect(state().group).toBe("kind");
  expect(list.getByRole("menuitemradio", { name: label.kind }).getAttribute("aria-checked")).toBe("true");
  expect(menu.getByRole("menuitem", { name: copy.lists.display.groupedBy(label.kind) })).toBeDefined();
});

test("on a desktop the arrow keys open a list and go back to its box", async () => {
  renderDisplay();
  const menu = await openMenu();
  const box = menu.getByRole("menuitem", { name: columnsBox(3, 3) });
  act(() => box.focus());

  fireEvent.keyDown(box, { key: "ArrowRight" });
  const list = await screen.findByRole("menu", { name: copy.lists.columns.title });
  await waitFor(() => expect(list.contains(document.activeElement)).toBe(true));
  fireEvent.keyDown(document.activeElement as Element, { key: "ArrowLeft" });
  await waitFor(() => expect(screen.queryByRole("menu", { name: copy.lists.columns.title })).toBeNull());
  expect(document.activeElement).toBe(box);
});

test("on a desktop the direction button flips the sort and leaves the Sort list open", async () => {
  const { state } = renderDisplay();
  const menu = await openMenu();
  fireEvent.click(menu.getByRole("menuitem", { name: copy.lists.display.sortedBy(label.name) }));
  await screen.findByRole("menu", { name: copy.lists.display.sort });

  fireEvent.click(menu.getByRole("menuitem", { name: copy.common.components.sortDirection.ascending }));
  expect(state().sort).toEqual({ field: "name", direction: "desc" });
  expect(screen.getByRole("menu", { name: copy.lists.display.sort })).toBeDefined();
});

test("on a desktop a second press on Display, or Escape, closes the menu, and Escape returns to Display", async () => {
  renderDisplay();
  await openMenu();
  const button = screen.getByRole("button", { name: displayTitle });
  fireEvent.pointerDown(button, { button: 0 });
  fireEvent.click(button);
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());

  await openMenu();
  fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(button));
});

test("on a phone Display is an icon button whose sheet leaves the keyboard down, and a box opens its picker with Back", async () => {
  renderDisplay({ width: 400 });
  const button = await screen.findByRole("button", { name: displayTitle });
  expect(button.textContent).toBe("");
  fireEvent.click(button);

  const sheet = await screen.findByRole("dialog", { name: displayTitle });
  expect(document.activeElement).toBe(sheet);
  fireEvent.click(within(sheet).getByRole("button", { name: copy.lists.display.sortedBy(label.name) }));
  expect(within(sheet).getByRole("listbox", { name: copy.lists.display.sortBy })).toBeDefined();
  expect(document.activeElement).toBe(within(sheet).getByRole("button", { name: copy.common.back }));
  fireEvent.click(within(sheet).getByRole("button", { name: copy.common.back }));
  expect(document.activeElement).toBe(within(sheet).getByRole("button", { name: copy.lists.display.sortedBy(label.name) }));
});

test("on a phone a picker's title and Back are the sheet's own head", async () => {
  renderDisplay({ width: 400, initial: { viewType: "kanban", group: "kind" }, board: kinds });
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${displayTitle}`) }));
  const sheet = await screen.findByRole("dialog", { name: displayTitle });

  fireEvent.click(within(sheet).getByRole("button", { name: copy.lists.display.sortedBy(label.name) }));
  expect(screen.getByRole("dialog", { name: copy.lists.display.sort })).toBe(sheet);
  const head = within(sheet).getByRole("heading", { name: copy.lists.display.sort }).parentElement as HTMLElement;
  expect(within(head).getByRole("button", { name: copy.common.back })).toBe(document.activeElement);
  expect(within(sheet).getAllByRole("heading")).toHaveLength(1);

  fireEvent.click(within(head).getByRole("button", { name: copy.common.back }));
  expect(screen.getByRole("dialog", { name: displayTitle })).toBe(sheet);
  expect(within(sheet).queryByRole("button", { name: copy.common.back })).toBeNull();
});

test("on a phone Escape in a picker goes back to the panel, and the next one closes it and returns to Display", async () => {
  renderDisplay({ width: 400 });
  const button = await screen.findByRole("button", { name: displayTitle });
  fireEvent.click(button);
  const panel = await screen.findByRole("dialog", { name: displayTitle });
  fireEvent.click(within(panel).getByRole("button", { name: copy.lists.display.noGrouping }));

  fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
  expect(document.activeElement).toBe(within(panel).getByRole("button", { name: copy.lists.display.noGrouping }));
  fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
  await finishClosing();
  await waitFor(() => expect(screen.queryByRole("dialog", { name: displayTitle })).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(button));
});

test.each([
  ["on a desktop", desktopWidth],
  ["on a phone", 400],
])("%s the Display button carries a dot, and its name says what is set, while the list differs from its default", async (_case, width) => {
  renderDisplay({ width, initial: { group: "kind", columns: ["kind"] } });
  const button = await screen.findByRole("button", { name: `${displayTitle}, ${copy.lists.display.groupChanged(label.kind)}, ${copy.lists.columns.shown(2, 3)}` });
  expect(button.querySelector("[data-slot=display-cue]")).not.toBeNull();
  cleanup();

  renderDisplay({ width });
  expect((await screen.findByRole("button", { name: displayTitle })).querySelector("[data-slot=display-cue]")).toBeNull();
});

test("a disabled Display does not open and says nothing is set", async () => {
  renderDisplay({ initial: { group: "kind" }, disabled: true });
  const button = await screen.findByRole("button", { name: displayTitle });
  expect(button).toHaveProperty("disabled", true);
  fireEvent.click(button);
  expect(screen.queryByRole("menu")).toBeNull();
});

const kindColumns = [
  { key: "k1", label: "Agency", color: "#ff0000" },
  { key: "k2", label: "Employer", color: "#00ff00" },
  { key: null, label: "No Kind" },
];

const boardOf =
  (columns: typeof kindColumns, empty: readonly (string | null)[] = []) =>
  ({ hiddenColumns, hideEmpty }: ListState): BoardDisplay => {
    const markOf = (key: string | null): KanbanHidden | undefined => (hiddenColumns.includes(groupKeyOf(key)) ? "picked" : hideEmpty && empty.includes(key) ? "empty" : undefined);
    const marked = columns.map((column) => ({ ...column, hidden: markOf(column.key) }));
    return {
      columns: marked,
      order: kindColumns.map((column) => groupKeyOf(column.key)),
      hidden: marked.filter((column) => column.hidden).length,
      picked: marked.filter((column) => column.hidden === "picked").length,
      cards: cardSetup(resolveEntityType(organizationType, []), builtInFields, "kind"),
    };
  };

const kinds = boardOf(kindColumns);
const openBoardColumns = () => openList(copy.lists.board.columns, copy.lists.columns.title);
const rowsOf = (list: ReturnType<typeof within>) => list.getAllByRole("menuitemcheckbox").map((row: HTMLElement): (string | null)[] => [row.textContent, row.getAttribute("aria-checked")]);
const columnRows = (list: ReturnType<typeof within>): (string | null)[][] => rowsOf(list).slice(1);

test("in a kanban Columns lists the board's columns in order; unchecking hides one and checking shows it", async () => {
  const { state } = renderDisplay({ initial: { viewType: "kanban", group: "kind", columns: ["kind"] }, board: kinds });
  const list = await openBoardColumns();
  expect(columnRows(list)).toEqual([
    ["Agency", "true"],
    ["Employer", "true"],
    ["No Kind", "true"],
  ]);

  fireEvent.click(list.getByRole("menuitemcheckbox", { name: "No Kind" }));
  fireEvent.click(list.getByRole("menuitemcheckbox", { name: "Agency" }));
  expect(state().hiddenColumns).toEqual(["k1", "~none"]);
  expect(columnRows(list).map(([, checked]) => checked)).toEqual(["false", "true", "false"]);
  expect(screen.getByRole("menuitem", { name: columnsBox(1, 3) })).toBeDefined();
  expect(screen.getByRole("button", { name: `${displayTitle}, ${copy.lists.board.hidden(2)}` }).querySelector("[data-slot=display-cue]")).not.toBeNull();

  fireEvent.click(list.getByRole("menuitemcheckbox", { name: "Agency" }));
  expect(state().hiddenColumns).toEqual(["~none"]);
});

test("a hidden column the board does not show, as a filter left it out, sets no dot and offers no Show All", async () => {
  renderDisplay({ initial: { viewType: "kanban", group: "kind", hiddenColumns: ["k2"] }, board: boardOf(kindColumns.filter((column) => column.key !== "k2")) });
  expect((await screen.findByRole("button", { name: displayTitle })).querySelector("[data-slot=display-cue]")).toBeNull();
  const list = await openBoardColumns();
  expect(columnRows(list).map(([, checked]) => checked)).toEqual(["true", "true"]);
  expect(list.queryByRole("menuitem", { name: copy.lists.board.showAll })).toBeNull();
});

test("Show All brings every hidden column back and keeps focus in the list", async () => {
  const { state } = renderDisplay({ initial: { viewType: "kanban", group: "kind", hiddenColumns: ["k1", "k2"] }, board: kinds });
  const list = await openBoardColumns();

  fireEvent.click(list.getByRole("menuitem", { name: copy.lists.board.showAll }));
  await waitFor(() => expect(state().hiddenColumns).toEqual([]));
  expect(list.queryByRole("menuitem", { name: copy.lists.board.showAll })).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("menu", { name: copy.lists.board.columns }));
});

test("with Hide Empty on, an empty column's row is still checked and says Empty, and Show All shows it too by turning Hide Empty off", async () => {
  const { state } = renderDisplay({ initial: { viewType: "kanban", group: "kind", hideEmpty: true }, board: boardOf(kindColumns, ["k2"]) });
  const list = await openBoardColumns();
  expect(columnRows(list)).toEqual([
    ["Agency", "true"],
    [`Employer${copy.lists.board.emptyNote}`, "true"],
    ["No Kind", "true"],
  ]);

  fireEvent.click(list.getByRole("menuitem", { name: copy.lists.board.showAll }));
  await waitFor(() => expect(state()).toMatchObject({ hiddenColumns: [], hideEmpty: false }));
});

test("the Hide Empty switch leads the board's columns, turns hiding empty columns on and off, and the Display button says so", async () => {
  const { state } = renderDisplay({ initial: { viewType: "kanban", group: "kind" }, board: kinds });
  const list = await openBoardColumns();
  const toggle = list.getByRole("menuitemcheckbox", { name: copy.lists.board.hideEmpty });
  expect(list.getAllByRole("menuitemcheckbox")[0]).toBe(toggle);

  fireEvent.click(toggle);
  expect(state().hideEmpty).toBe(true);
  expect(screen.getByRole("button", { name: `${displayTitle}, ${copy.lists.board.hideEmptyChanged}` })).toBeDefined();
  fireEvent.click(toggle);
  expect(state().hideEmpty).toBe(false);
});

test.each([
  ["on a desktop", desktopWidth],
  ["on a phone", 400],
])("%s the Show Archived switch turns showing archived records on and off, and the Display button says so", async (_case, width) => {
  const { state } = renderDisplay({ width });
  fireEvent.click(await screen.findByRole("button", { name: displayTitle }));
  const toggle = await screen.findByRole(width === desktopWidth ? "menuitemcheckbox" : "switch", { name: copy.lists.display.showArchived });

  fireEvent.click(toggle);
  expect(state().showArchived).toBe(true);
  expect(screen.getByRole("button", { name: `${displayTitle}, ${copy.lists.display.showArchivedChanged}`, hidden: true })).toBeDefined();
  fireEvent.click(toggle);
  expect(state().showArchived).toBe(false);
});

test("on a fixed board the menu has Sort and the board's columns, with no Group box", async () => {
  renderDisplay({ initial: { viewType: "kanban", group: "kind" }, board: kinds, fixed: true });
  const menu = await openMenu();

  expect(menu.queryByText(copy.lists.display.group)).toBeNull();
  expect(menu.getByRole("menuitem", { name: columnsBox(3, 3) })).toBeDefined();
});

test("on a phone a board's Columns opens in the sheet, with Hide Empty and Show All, and Back returns to its box", async () => {
  const { state } = renderDisplay({ width: 400, switchable: true, initial: { viewType: "kanban", group: "kind", hiddenColumns: ["k1"] }, board: kinds });
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${displayTitle}`) }));
  const sheet = within(await screen.findByRole("dialog", { name: displayTitle }));
  fireEvent.click(sheet.getByRole("button", { name: columnsBox(2, 3) }));

  expect(sheet.getByRole("switch", { name: copy.lists.board.hideEmpty })).toBeDefined();
  fireEvent.click(sheet.getByRole("button", { name: copy.lists.board.showAll }));
  await waitFor(() => expect(state().hiddenColumns).toEqual([]));
  expect(document.activeElement).toBe(sheet.getByRole("checkbox", { name: "Agency" }));

  fireEvent.click(sheet.getByRole("button", { name: copy.common.back }));
  expect(document.activeElement).toBe(sheet.getByRole("button", { name: columnsBox(3, 3) }));
});

test("on a fixed view the menu has no Group box, and its group raises no cue", async () => {
  renderDisplay({ initial: { viewType: "kanban", group: "location" }, fixed: true });
  expect((await screen.findByRole("button", { name: displayTitle })).querySelector("[data-slot=display-cue]")).toBeNull();

  await openMenu();
  expect(menuControls()).toEqual([copy.lists.display.sortedBy(label.name), copy.common.components.sortDirection.ascending, copy.lists.display.showArchived]);
});

test("Card Fields lists what a card can show, the title fixed and the type's own lines checked; a change says so and Reset goes back", async () => {
  const { state } = renderDisplay({ initial: { viewType: "kanban", group: "kind" }, board: kinds });
  const list = await openList(copy.lists.board.cardFields);
  expect(rowsOf(list)).toEqual([
    [label.name, "true"],
    [label.location, "true"],
  ]);
  expect(list.getByRole("menuitemcheckbox", { name: label.name }).getAttribute("aria-disabled")).toBe("true");

  fireEvent.click(list.getByRole("menuitemcheckbox", { name: label.location }));
  expect(state().cardFields).toEqual([]);
  expect(screen.getByRole("button", { name: `${displayTitle}, ${copy.lists.board.cardFieldsChanged(0)}` }).querySelector("[data-slot=display-cue]")).not.toBeNull();

  fireEvent.click(list.getByRole("menuitem", { name: copy.lists.board.cardFieldsReset }));
  await waitFor(() => expect(state().cardFields).toBeNull());
  expect(screen.getByRole("button", { name: displayTitle })).toBeDefined();
});
