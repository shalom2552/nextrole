import { cardSetup, copy, groupKeyOf, type ListState, organizationType, resolveEntityType } from "@nextrole/shared";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { follows, tabStops } from "../components/picker/PickerSurface";
import type { KanbanHidden } from "../components/Kanban";
import type { BoardDisplay } from "./board-columns";
import { builtInFields, nextControl, renderDisplay } from "./filter-fixtures";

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

const panelControls = (panel: HTMLElement) =>
  [...panel.querySelectorAll("button")].map((control) => control.getAttribute("aria-label") ?? control.closest("label")?.textContent);

test("on a desktop Display is a labeled button whose popover holds Sort, its direction, Group and the column checklist, in that order", async () => {
  renderDisplay();
  const button = await screen.findByRole("button", { name: displayTitle });
  expect(button.textContent).toBe(displayTitle);
  fireEvent.click(button);

  const panel = await screen.findByRole("dialog", { name: displayTitle });
  expect(document.activeElement).toBe(panel);
  expect(panelControls(panel)).toEqual([copy.lists.display.sortedBy(label.name), copy.common.components.sortDirection.ascending, copy.lists.display.noGrouping, label.name, label.kind, label.location]);
  expect(within(panel).getByRole("group", { name: copy.lists.columns.title })).toBeDefined();
});

test("on a desktop a box opens its picker in place with Back, and a choice goes back to the panel and its box", async () => {
  const { state: current } = renderDisplay();
  fireEvent.click(await screen.findByRole("button", { name: displayTitle }));
  const panel = await screen.findByRole("dialog", { name: displayTitle });

  fireEvent.click(within(panel).getByRole("button", { name: copy.lists.display.noGrouping }));
  const list = within(panel).getByRole("listbox", { name: copy.lists.display.groupBy });
  expect(document.activeElement).toBe(list);
  expect(within(panel).getByRole("button", { name: copy.common.back })).toBeDefined();
  fireEvent.click(within(list).getByRole("option", { name: label.kind }));

  expect(current().group).toBe("kind");
  expect(screen.getByRole("dialog", { name: displayTitle })).toBe(panel);
  expect(document.activeElement).toBe(within(panel).getByRole("button", { name: copy.lists.display.groupedBy(label.kind) }));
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

test("on a phone a picker's title and Back are the sheet's own head, and the sheet keeps the height it opened at", async () => {
  renderDisplay({ width: 400, initial: { viewType: "kanban", group: "kind" }, board: kinds });
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${displayTitle}`) }));
  const sheet = await screen.findByRole("dialog", { name: displayTitle });
  const opened = vi.spyOn(sheet, "offsetHeight", "get").mockReturnValue(700);

  fireEvent.click(within(sheet).getByRole("button", { name: copy.lists.display.sortedBy(label.name) }));
  expect(screen.getByRole("dialog", { name: copy.lists.display.sort })).toBe(sheet);
  const head = within(sheet).getByRole("heading", { name: copy.lists.display.sort }).parentElement as HTMLElement;
  expect(within(head).getByRole("button", { name: copy.common.back })).toBe(document.activeElement);
  expect(within(sheet).getAllByRole("heading")).toHaveLength(1);
  expect(sheet.style.height).toBe("700px");

  opened.mockReturnValue(300);
  fireEvent.click(within(head).getByRole("button", { name: copy.common.back }));
  expect(screen.getByRole("dialog", { name: displayTitle })).toBe(sheet);
  fireEvent.click(within(sheet).getByRole("button", { name: copy.lists.display.groupedBy(label.kind) }));
  expect(sheet.style.height).toBe("700px");
});

test.each([
  ["on a desktop", desktopWidth],
  ["on a phone", 400],
])("%s Escape in a picker goes back to the panel, and the next one closes it and returns to Display", async (_case, width) => {
  renderDisplay({ width });
  const button = await screen.findByRole("button", { name: displayTitle });
  fireEvent.click(button);
  const panel = await screen.findByRole("dialog", { name: displayTitle });
  fireEvent.click(within(panel).getByRole("button", { name: copy.lists.display.noGrouping }));

  fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
  expect(document.activeElement).toBe(within(panel).getByRole("button", { name: copy.lists.display.noGrouping }));
  fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
  if (width !== desktopWidth) await finishClosing();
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
  expect(screen.queryByRole("dialog")).toBeNull();
});

function pressTab(shift = false) {
  const from = document.activeElement as HTMLElement;
  if (!fireEvent.keyDown(from, { key: "Tab", shiftKey: shift })) return;
  const stops = tabStops(document.body);
  const next = shift ? stops.findLast((stop) => follows(stop, from) && !stop.contains(from)) : stops.find((stop) => follows(from, stop));
  act(() => next?.focus());
}

test("on a desktop Tab walks the Display popover from the top and on out of it, and Shift+Tab from its top goes back to Display", async () => {
  renderDisplay({ initial: { columns: ["kind"] } });
  const button = await screen.findByRole("button", { name: new RegExp(`^${displayTitle}`) });
  fireEvent.click(button);
  const panel = await screen.findByRole("dialog", { name: displayTitle });

  const walked: (string | null)[] = [];
  for (let step = 0; step < 6; step++) {
    pressTab();
    walked.push(document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.closest("label")?.textContent ?? document.activeElement?.textContent ?? null);
  }
  expect(walked).toEqual([copy.lists.display.sortedBy(label.name), copy.common.components.sortDirection.ascending, copy.lists.display.noGrouping, copy.lists.columns.reset, label.kind, label.location]);
  expect(panel.contains(document.activeElement)).toBe(true);

  pressTab();
  await waitFor(() => expect(screen.queryByRole("dialog", { name: displayTitle })).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: nextControl })));

  fireEvent.click(button);
  const reopened = await screen.findByRole("dialog", { name: displayTitle });
  act(() => within(reopened).getByRole("button", { name: copy.lists.display.sortedBy(label.name) }).focus());
  pressTab(true);
  await waitFor(() => expect(screen.queryByRole("dialog", { name: displayTitle })).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(button));
});

const kindsTitle = "Kinds of Organization";

const kindColumns = [{ key: "k1", label: "Agency", color: "#ff0000" }, { key: "k2", label: "Employer", color: "#00ff00" }, { key: null, label: "No Kind" }];

const boardOf =
  (columns: typeof kindColumns, empty: readonly (string | null)[] = []) =>
  ({ hiddenColumns, hideEmpty }: ListState): BoardDisplay => {
    const markOf = (key: string | null): KanbanHidden | undefined => (hiddenColumns.includes(groupKeyOf(key)) ? "picked" : hideEmpty && empty.includes(key) ? "empty" : undefined);
    const marked = columns.map((column) => ({ ...column, hidden: markOf(column.key) }));
    return {
      title: kindsTitle,
      columns: marked,
      order: kindColumns.map((column) => groupKeyOf(column.key)),
      hidden: marked.filter((column) => column.hidden).length,
      picked: marked.filter((column) => column.hidden === "picked").length,
      cards: cardSetup(resolveEntityType(organizationType, []), builtInFields, "kind"),
    };
  };

const kinds = boardOf(kindColumns);
const boardRows = (panel: HTMLElement) =>
  within(within(panel).getByRole("group", { name: kindsTitle }))
    .getAllByRole("checkbox")
    .map((box) => [box.closest("label")?.textContent, box.getAttribute("aria-checked"), !!box.closest("label")?.querySelector("[data-slot=color-dot]")]);

test("in a kanban the panel lists the board's columns in order in place of the column checklist; unchecking hides one and checking shows it", async () => {
  const { state } = renderDisplay({ initial: { viewType: "kanban", group: "kind", columns: ["kind"] }, board: kinds });
  const button = await screen.findByRole("button", { name: displayTitle });
  expect(button.querySelector("[data-slot=display-cue]")).toBeNull();
  fireEvent.click(button);

  const panel = await screen.findByRole("dialog", { name: displayTitle });
  expect(within(panel).queryByRole("group", { name: copy.lists.columns.title })).toBeNull();
  expect(boardRows(panel)).toEqual([
    ["Agency", "true", true],
    ["Employer", "true", true],
    ["No Kind", "true", false],
  ]);

  fireEvent.click(within(panel).getByRole("checkbox", { name: "No Kind" }));
  fireEvent.click(within(panel).getByRole("checkbox", { name: "Agency" }));
  expect(state().hiddenColumns).toEqual(["k1", "~none"]);
  expect(boardRows(panel).map(([, checked]) => checked)).toEqual(["false", "true", "false"]);
  expect(screen.getByRole("button", { name: `${displayTitle}, ${copy.lists.board.hidden(2)}` }).querySelector("[data-slot=display-cue]")).not.toBeNull();

  fireEvent.click(within(panel).getByRole("checkbox", { name: "Agency" }));
  expect(state().hiddenColumns).toEqual(["~none"]);
});

test("a hidden column the board does not show, as a filter left it out, sets no dot and offers no Show All", async () => {
  renderDisplay({ initial: { viewType: "kanban", group: "kind", hiddenColumns: ["k2"] }, board: boardOf(kindColumns.filter((column) => column.key !== "k2")) });
  const button = await screen.findByRole("button", { name: displayTitle });
  expect(button.querySelector("[data-slot=display-cue]")).toBeNull();
  fireEvent.click(button);
  const panel = await screen.findByRole("dialog", { name: displayTitle });
  expect(boardRows(panel).map(([, checked]) => checked)).toEqual(["true", "true"]);
  expect(within(panel).queryByRole("button", { name: copy.lists.board.showAll })).toBeNull();
});

test("Show All brings every hidden column back and keeps focus in the panel", async () => {
  const { state } = renderDisplay({ initial: { viewType: "kanban", group: "kind", hiddenColumns: ["k1", "k2"] }, board: kinds });
  fireEvent.click(await screen.findByRole("button", { name: `${displayTitle}, ${copy.lists.board.hidden(2)}` }));
  const panel = await screen.findByRole("dialog", { name: displayTitle });

  fireEvent.click(within(panel).getByRole("button", { name: copy.lists.board.showAll }));
  await waitFor(() => expect(state().hiddenColumns).toEqual([]));
  expect(document.activeElement).toBe(within(panel).getByRole("checkbox", { name: "Agency" }));
  expect(within(panel).queryByRole("button", { name: copy.lists.board.showAll })).toBeNull();
});

test("with Hide Empty on, an empty column's row is still checked and says Empty, and Show All shows it too by turning Hide Empty off", async () => {
  const { state } = renderDisplay({ initial: { viewType: "kanban", group: "kind", hideEmpty: true }, board: boardOf(kindColumns, ["k2"]) });
  fireEvent.click(await screen.findByRole("button", { name: `${displayTitle}, ${copy.lists.board.hideEmptyChanged}` }));
  const panel = await screen.findByRole("dialog", { name: displayTitle });
  const note = (name: string) => {
    const described = within(panel).getByRole("checkbox", { name }).getAttribute("aria-describedby");
    return described === null ? null : document.getElementById(described)?.textContent;
  };

  expect(within(panel).getByRole("checkbox", { name: "Employer" }).getAttribute("aria-checked")).toBe("true");
  expect(note("Employer")).toBe(copy.lists.board.emptyNote);
  expect(note("Agency")).toBeNull();
  fireEvent.click(within(panel).getByRole("button", { name: copy.lists.board.showAll }));

  await waitFor(() => expect(state()).toMatchObject({ hiddenColumns: [], hideEmpty: false }));
});

test("the Hide Empty switch sits with Sort and Group, above the board's columns, turns hiding empty columns on and off, and the Display button says so", async () => {
  const { state } = renderDisplay({ initial: { viewType: "kanban", group: "kind" }, board: kinds });
  fireEvent.click(await screen.findByRole("button", { name: displayTitle }));
  const panel = await screen.findByRole("dialog", { name: displayTitle });
  const toggle = within(panel).getByRole("switch", { name: copy.lists.board.hideEmpty });
  expect(panelControls(panel).slice(0, 4)).toEqual([copy.lists.display.sortedBy(label.name), copy.common.components.sortDirection.ascending, copy.lists.display.groupedBy(label.kind), copy.lists.board.hideEmpty]);

  fireEvent.click(toggle);
  expect(state().hideEmpty).toBe(true);
  expect(screen.getByRole("button", { name: `${displayTitle}, ${copy.lists.board.hideEmptyChanged}` })).toBeDefined();
  fireEvent.click(toggle);
  expect(state().hideEmpty).toBe(false);
});

test("on a desktop a picker opened from a tall board panel takes its own height, its list held only by the panel", async () => {
  const tall = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(860);
  try {
    renderDisplay({ initial: { viewType: "kanban", group: "kind" }, board: kinds });
    fireEvent.click(await screen.findByRole("button", { name: displayTitle }));
    const panel = await screen.findByRole("dialog", { name: displayTitle });
    fireEvent.click(within(panel).getByRole("button", { name: copy.lists.display.sortedBy(label.name) }));

    const list = within(panel).getByRole("listbox", { name: copy.lists.display.sortBy });
    const held: string[] = [];
    for (let box: HTMLElement | null = list; box && box !== panel; box = box.parentElement) held.push(box.style.minHeight);
    expect(held.filter(Boolean)).toEqual([]);
    expect(list.classList.contains("max-h-picker-list")).toBe(false);
  } finally {
    tall.mockRestore();
  }
});

test("on a fixed board the panel has Sort and the board's columns, with no Group box", async () => {
  renderDisplay({ initial: { viewType: "kanban", group: "kind" }, board: kinds, fixed: true });
  fireEvent.click(await screen.findByRole("button", { name: displayTitle }));
  const panel = await screen.findByRole("dialog", { name: displayTitle });

  expect(within(panel).queryByText(copy.lists.display.group)).toBeNull();
  expect(within(panel).getByRole("group", { name: kindsTitle })).toBeDefined();
});

const before = (first: Element, second: Element) => (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

test("on a phone a board's Display sheet keeps the view switch, Sort and Hide Empty in place; each section's heading, with its Show All, stays put over its list", async () => {
  renderDisplay({ width: 400, switchable: true, initial: { viewType: "kanban", group: "kind", hiddenColumns: ["k1"] }, board: kinds });
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${displayTitle}`) }));

  const sheet = await screen.findByRole("dialog", { name: displayTitle });
  const body = sheet.querySelector("[data-slot=toolbar-menu]") as HTMLElement;
  const scrollers = [...body.querySelectorAll<HTMLElement>("[data-menu-scroll]")];
  expect(scrollers).toHaveLength(1);
  const [scroller] = scrollers as [HTMLElement];
  const columns = within(sheet).getByRole("group", { name: kindsTitle });
  const cards = within(sheet).getByRole("group", { name: copy.lists.board.cardFields });
  expect([scroller.contains(columns), scroller.contains(cards)]).toEqual([true, true]);
  const fixed = [
    within(sheet).getByRole("radiogroup", { name: copy.lists.viewType.label }),
    within(sheet).getByRole("button", { name: copy.lists.display.sortedBy(label.name) }),
    within(sheet).getByRole("switch", { name: copy.lists.board.hideEmpty }),
  ];
  expect(fixed.map((control) => scroller.contains(control))).toEqual([false, false, false]);

  const head = within(sheet).getByText(kindsTitle).closest("[data-slot=check-section-head]") as HTMLElement;
  const showAll = within(sheet).getByRole("button", { name: copy.lists.board.showAll });
  expect([head.contains(showAll), head.contains(columns)]).toEqual([true, false]);
  expect(before(head, columns)).toBe(true);
});

test("on a fixed view the panel has no Group box, and its group raises no cue", async () => {
  renderDisplay({ initial: { viewType: "kanban", group: "location" }, fixed: true });
  const button = await screen.findByRole("button", { name: displayTitle });
  expect(button.querySelector("[data-slot=display-cue]")).toBeNull();
  fireEvent.click(button);

  const panel = await screen.findByRole("dialog", { name: displayTitle });
  expect(panelControls(panel)).toEqual([copy.lists.display.sortedBy(label.name), copy.common.components.sortDirection.ascending]);
  expect(within(panel).queryByText(copy.lists.display.group)).toBeNull();
});

test("on a phone only the Columns section scrolls in the Display sheet, its heading and Reset held over its rows; the view switch, Sort and Group stay outside it", async () => {
  renderDisplay({ width: 400, switchable: true, initial: { columns: ["kind"] } });
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${displayTitle}`) }));

  const sheet = await screen.findByRole("dialog", { name: displayTitle });
  const body = sheet.querySelector("[data-slot=toolbar-menu]") as HTMLElement;
  const scrollers = [...body.querySelectorAll<HTMLElement>("[data-menu-scroll]")];
  expect(scrollers).toHaveLength(1);
  const [scroller] = scrollers as [HTMLElement];
  const columns = within(sheet).getByRole("group", { name: copy.lists.columns.title });
  const reset = within(sheet).getByRole("button", { name: copy.lists.columns.reset });
  const head = within(sheet).getByText(copy.lists.columns.title).closest("[data-slot=check-section-head]") as HTMLElement;
  expect([scroller.contains(columns), head.contains(reset), head.contains(columns)]).toEqual([true, true, false]);
  const outside = [
    within(sheet).getByRole("radiogroup", { name: copy.lists.viewType.label }),
    within(sheet).getByRole("button", { name: copy.lists.display.sortedBy(label.name) }),
    within(sheet).getByRole("button", { name: copy.lists.display.noGrouping }),
  ];
  expect(outside.map((control) => scroller.contains(control))).toEqual([false, false, false]);
  expect(before(reset, columns)).toBe(true);
  expect(within(columns).getAllByRole("checkbox")).toHaveLength(3);
});

const cardRows = (panel: HTMLElement) =>
  within(within(panel).getByRole("group", { name: copy.lists.board.cardFields }))
    .getAllByRole("checkbox")
    .map((box) => [box.closest("label")?.textContent, box.getAttribute("aria-checked"), (box as HTMLButtonElement).disabled]);

test("Card Fields lists what a card can show, the title fixed and the type's own lines checked; a change says so and Reset goes back", async () => {
  const { state } = renderDisplay({ initial: { viewType: "kanban", group: "kind" }, board: kinds });
  fireEvent.click(await screen.findByRole("button", { name: displayTitle }));
  const panel = await screen.findByRole("dialog", { name: displayTitle });
  expect(cardRows(panel)).toEqual([
    [label.name, "true", true],
    [label.location, "true", false],
  ]);

  fireEvent.click(within(panel).getByRole("checkbox", { name: label.location }));
  expect(state().cardFields).toEqual([]);
  expect(screen.getByRole("button", { name: `${displayTitle}, ${copy.lists.board.cardFieldsChanged(0)}` }).querySelector("[data-slot=display-cue]")).not.toBeNull();

  fireEvent.click(within(panel).getByRole("button", { name: copy.lists.board.cardFieldsReset }));
  await waitFor(() => expect(state().cardFields).toBeNull());
  expect(screen.getByRole("button", { name: displayTitle })).toBeDefined();
});

test("on a phone a section heading shows an edge under it once its list scrolls under it, and none at rest", async () => {
  renderDisplay({ width: 400, initial: { viewType: "kanban", group: "kind" }, board: kinds });
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${displayTitle}`) }));
  const sheet = await screen.findByRole("dialog", { name: displayTitle });
  const list = within(sheet).getByRole("group", { name: kindsTitle });
  const head = within(sheet).getByText(kindsTitle).closest("[data-slot=check-section-head]") as HTMLElement;
  const scroller = head.closest("[data-menu-scroll]") as HTMLElement;
  let listTop = 100;
  head.getBoundingClientRect = () => new DOMRect(0, 0, 400, 88);
  list.getBoundingClientRect = () => new DOMRect(0, listTop, 400, 300);

  fireEvent.scroll(scroller);
  expect(head.hasAttribute("data-stuck")).toBe(false);

  listTop = 40;
  fireEvent.scroll(scroller);
  expect(head.hasAttribute("data-stuck")).toBe(true);
});

test("Stages and Card Fields share one scroller with no rule in it: the Card Fields heading carries the line, so two never stack", async () => {
  renderDisplay({ initial: { viewType: "kanban", group: "kind" }, board: kinds });
  fireEvent.click(await screen.findByRole("button", { name: displayTitle }));
  const panel = await screen.findByRole("dialog", { name: displayTitle });
  const scroller = within(panel).getByRole("group", { name: kindsTitle }).closest("[data-menu-scroll]") as HTMLElement;

  expect(scroller.contains(within(panel).getByRole("group", { name: copy.lists.board.cardFields }))).toBe(true);
  expect(scroller.querySelector("[data-slot=menu-rule]")).toBeNull();
  expect(scroller.querySelectorAll("[data-slot=check-section-head]")).toHaveLength(2);
});
