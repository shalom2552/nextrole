import { copy } from "@nextrole/shared";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { FilterButton } from "./FilterButton";
import { fields, ids, manyFields, renderControls } from "./filter-fixtures";

const desktopWidth = window.innerWidth;

afterEach(() => {
  window.innerWidth = desktopWidth;
});

function renderMenu(filters: Parameters<typeof renderControls>[1] = [], listFields = fields) {
  const touch = window.innerWidth < 768;
  return renderControls((controls) => <FilterButton {...controls} touch={touch} disabled={false} />, filters, listFields);
}

async function openField(label: string) {
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${copy.lists.filter.title}`) }));
  fireEvent.click(await screen.findByRole("option", { name: new RegExp(`^${label}`) }));
}

const condition = () => screen.getByRole("radiogroup", { name: copy.lists.filter.condition });
const choose = (label: string) => fireEvent.click(within(condition()).getByRole("radio", { name: label }));
const type = (box: HTMLElement, value: string) => fireEvent.change(box, { target: { value } });

test("lists only the fields that filter, built-in and custom, in a popover a screen reader names", async () => {
  renderMenu();
  fireEvent.click(await screen.findByRole("button", { name: copy.lists.filter.title }));

  const popover = await screen.findByRole("dialog", { name: copy.lists.filter.title });
  const rows = within(within(popover).getByRole("listbox", { name: copy.lists.filter.filterBy })).getAllByRole("option");
  expect(rows.map((row) => row.textContent)).toEqual([copy.terms.kind.title.one, copy.terms.location.title.one, "Headcount", "Founded", "Stage", "Remote"]);
});

test("each kind of field opens its own editor", async () => {
  renderMenu();
  await openField("Headcount");
  expect(within(condition()).getAllByRole("radio")).toHaveLength(4);
  expect(screen.getByRole("textbox", { name: copy.lists.filter.ops.lt })).toBe(document.activeElement);

  fireEvent.click(screen.getByRole("button", { name: copy.common.back }));
  fireEvent.click(await screen.findByRole("option", { name: "Founded" }));
  expect(within(condition()).getAllByRole("radio").map((radio) => radio.textContent)).toEqual([
    copy.lists.filter.ops.on,
    copy.lists.filter.ops.before,
    copy.lists.filter.ops.after,
    copy.lists.filter.ops.between,
  ]);
  expect(within(condition()).getByRole("radio", { name: copy.lists.filter.ops.on }).getAttribute("aria-checked")).toBe("true");
  expect(document.activeElement?.getAttribute("type")).toBe("date");

  fireEvent.click(screen.getByRole("button", { name: copy.common.back }));
  fireEvent.click(await screen.findByRole("option", { name: "Stage" }));
  expect(within(screen.getByRole("listbox", { name: "Stage" })).getAllByRole("option").map((row) => row.textContent)).toEqual(["Seed", "Series A"]);

  fireEvent.click(screen.getByRole("button", { name: copy.common.back }));
  fireEvent.click(await screen.findByRole("option", { name: "Remote" }));
  expect(within(screen.getByRole("listbox", { name: "Remote" })).getAllByRole("option")).toHaveLength(2);
});

test("a number applies as it is typed, a comma reads as the decimal mark, and a new condition keeps the value", async () => {
  const list = renderMenu();
  await openField("Headcount");
  type(screen.getByRole("textbox", { name: copy.lists.filter.ops.lt }), "2,5");
  expect(list.filters()).toEqual([{ field: ids.headcount, type: "number", op: "lt", value: 2.5 }]);

  choose(copy.lists.filter.ops.gt);
  expect(list.filters()).toEqual([{ field: ids.headcount, type: "number", op: "gt", value: 2.5 }]);
});

test("a range applies with one end as at least or at most, and with both as between", async () => {
  const list = renderMenu();
  await openField("Headcount");
  choose(copy.lists.filter.ops.between);
  type(screen.getByRole("textbox", { name: copy.lists.filter.from }), "10");
  expect(list.filters()).toEqual([{ field: ids.headcount, type: "number", op: "between", from: 10, to: null }]);

  type(screen.getByRole("textbox", { name: copy.lists.filter.to }), "20");
  expect(list.filters()).toEqual([{ field: ids.headcount, type: "number", op: "between", from: 10, to: 20 }]);

  type(screen.getByRole("textbox", { name: copy.lists.filter.from }), "");
  expect(list.filters()).toEqual([{ field: ids.headcount, type: "number", op: "between", from: null, to: 20 }]);
  expect(screen.getByText(new RegExp(copy.lists.filter.atMost("20")))).toBeDefined();
});

test("clearing the box takes the filter off, so the list never filters by what the box does not show", async () => {
  const list = renderMenu([{ field: ids.headcount, type: "number", op: "lt", value: 5 }]);
  await openField("Headcount");
  type(screen.getByRole("textbox", { name: copy.lists.filter.ops.lt }), "");
  expect(list.filters()).toEqual([]);
});

test("a box that does not read takes the filter off and, once left, says what is wrong at the box", async () => {
  const list = renderMenu([{ field: ids.headcount, type: "number", op: "lt", value: 5 }]);
  await openField("Headcount");
  const box = screen.getByRole("textbox", { name: copy.lists.filter.ops.lt });
  type(box, "-");
  expect(list.filters()).toEqual([]);
  expect(box.getAttribute("aria-invalid")).toBeNull();

  fireEvent.blur(box);
  expect(box.getAttribute("aria-invalid")).toBe("true");
  expect(screen.getByRole("alert").textContent).toMatch(/Headcount/);

  type(box, "-5");
  expect(box.getAttribute("aria-invalid")).toBeNull();
  expect(list.filters()).toEqual([{ field: ids.headcount, type: "number", op: "lt", value: -5 }]);
});

test("switching to a range carries the value to the end its condition bounds, and back", async () => {
  const list = renderMenu([{ field: ids.headcount, type: "number", op: "lt", value: 5 }]);
  await openField("Headcount");
  choose(copy.lists.filter.ops.between);
  expect(screen.getByRole("textbox", { name: copy.lists.filter.to })).toHaveProperty("value", "5");
  expect(list.filters()).toEqual([{ field: ids.headcount, type: "number", op: "between", from: null, to: 5 }]);

  choose(copy.lists.filter.ops.gt);
  expect(screen.getByRole("textbox", { name: copy.lists.filter.ops.gt })).toHaveProperty("value", "5");
  expect(list.filters()).toEqual([{ field: ids.headcount, type: "number", op: "gt", value: 5 }]);

  choose(copy.lists.filter.ops.between);
  expect(screen.getByRole("textbox", { name: copy.lists.filter.from })).toHaveProperty("value", "5");
});

test("a date applies as a day, and a range with one day is on or after it", async () => {
  const list = renderMenu();
  await openField("Founded");
  choose(copy.lists.filter.ops.after);
  const day = document.activeElement as HTMLElement;
  type(day, "2020-03-01");
  expect(list.filters()).toEqual([{ field: ids.founded, type: "date", op: "after", date: "2020-03-01" }]);

  choose(copy.lists.filter.ops.between);
  expect(screen.getByLabelText(copy.lists.filter.from)).toHaveProperty("value", "2020-03-01");
  expect(list.filters()).toEqual([{ field: ids.founded, type: "date", op: "between", from: "2020-03-01", to: null }]);
  type(screen.getByLabelText(copy.lists.filter.to), "2021-01-01");
  expect(list.filters()).toEqual([{ field: ids.founded, type: "date", op: "between", from: "2020-03-01", to: "2021-01-01" }]);
});

test("a new date filter starts on On, which keeps the one day", async () => {
  const list = renderMenu();
  await openField("Founded");
  type(document.activeElement as HTMLElement, "2020-03-01");
  expect(list.filters()).toEqual([{ field: ids.founded, type: "date", op: "on", date: "2020-03-01" }]);
});

test("the menu row of a filter of days from today says them in words", async () => {
  renderMenu([{ field: ids.founded, type: "date", op: "before", date: { days: -14 } }]);
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${copy.lists.filter.title}`) }));
  const row = await screen.findByRole("option", { name: /^Founded/ });
  expect(row.textContent).toBe(`Founded${copy.lists.filter.before(copy.lists.filter.daysAgo(14))}`);
});

test("a date the list's reader would refuse takes the filter off and is called wrong at the box", async () => {
  const list = renderMenu([{ field: ids.founded, type: "date", op: "before", date: "2020-01-01" }]);
  await openField("Founded");
  const day = document.activeElement as HTMLElement;
  type(day, "20210-01-01");
  expect(day).toHaveProperty("value", "20210-01-01");
  expect(list.filters()).toEqual([]);
  fireEvent.blur(day);
  expect(day.getAttribute("aria-invalid")).toBe("true");
  expect(screen.getByRole("alert").textContent).toMatch(/Founded/);
});

test("Escape in a field's filter goes back to the fields before it closes the menu", async () => {
  renderMenu();
  await openField("Headcount");
  fireEvent.keyDown(screen.getByRole("textbox", { name: copy.lists.filter.ops.lt }), { key: "Escape" });
  expect(await screen.findByRole("listbox", { name: copy.lists.filter.filterBy })).toBeDefined();
  expect(screen.getByRole("dialog", { name: copy.lists.filter.title })).toBeDefined();
});

test("options are any of, two quick taps both land, and unchecking the last removes the filter", async () => {
  const list = renderMenu();
  await openField("Stage");
  const seed = screen.getByRole("option", { name: "Seed" });
  const seriesA = screen.getByRole("option", { name: "Series A" });
  act(() => {
    fireEvent.click(seed);
    fireEvent.click(seriesA);
  });
  expect(list.filters()).toEqual([{ field: ids.stage, type: "options", ids: [ids.seed, ids.seriesA] }]);
  expect(seed.getAttribute("aria-checked")).toBe("true");

  fireEvent.click(seed);
  fireEvent.click(seriesA);
  expect(list.filters()).toEqual([]);
});

test("an option's name, cut in a narrow menu, shows in full on hover", async () => {
  renderMenu();
  await openField("Stage");
  expect(within(screen.getByRole("option", { name: "Series A" })).getByTitle("Series A")).toBeDefined();
});

test("a checkbox field filters by checked or not", async () => {
  const list = renderMenu();
  await openField("Remote");
  fireEvent.click(screen.getByRole("option", { name: copy.lists.filter.notChecked }));
  expect(list.filters()).toEqual([{ field: ids.remote, type: "checkbox", checked: false }]);
});

test("Back returns to the field's row, which shows what its filter keeps", async () => {
  renderMenu();
  await openField("Headcount");
  type(screen.getByRole("textbox", { name: copy.lists.filter.ops.lt }), "50");
  fireEvent.click(screen.getByRole("button", { name: copy.common.back }));

  const list = await screen.findByRole("listbox", { name: copy.lists.filter.filterBy });
  await waitFor(() => expect(document.activeElement).toBe(list));
  const row = within(list).getByRole("option", { name: /^Headcount/ });
  expect(row.getAttribute("aria-selected")).toBe("true");
  expect(row.textContent).toMatch(/50/);
});

test("on a phone Back after a change lands on the list, the field's row active", async () => {
  window.innerWidth = 500;
  const list = renderMenu();
  await openField("Remote");
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: copy.common.back })));
  fireEvent.click(screen.getByRole("option", { name: copy.lists.filter.checked }));
  fireEvent.click(screen.getByRole("button", { name: copy.common.back }));

  expect(list.filters()).toEqual([{ field: ids.remote, type: "checkbox", checked: true }]);
  const fieldList = await screen.findByRole("listbox", { name: copy.lists.filter.filterBy });
  await waitFor(() => expect(document.activeElement).toBe(fieldList));
  expect(within(fieldList).getByRole("option", { name: /^Remote/ }).getAttribute("aria-selected")).toBe("true");
});

test("Remove filter takes the field's filter off and goes back to the fields", async () => {
  const list = renderMenu([{ field: ids.remote, type: "checkbox", checked: true }]);
  await openField("Remote");
  fireEvent.click(screen.getByRole("button", { name: copy.lists.filter.remove }));

  expect(list.filters()).toEqual([]);
  expect(await screen.findByRole("listbox", { name: copy.lists.filter.filterBy })).toBeDefined();
});

test("the button counts the filters, and its name says the count", async () => {
  renderMenu([
    { field: ids.remote, type: "checkbox", checked: true },
    { field: ids.stage, type: "options", ids: [ids.seed] },
  ]);
  const button = await screen.findByRole("button", { name: copy.lists.filter.active(copy.lists.filter.title, 2) });
  expect(button.textContent).toBe(`${copy.lists.filter.title}2`);
});

test("on a phone the menu is a sheet whose editor raises no keyboard, and its button counts too", async () => {
  window.innerWidth = 400;
  renderMenu([{ field: ids.remote, type: "checkbox", checked: true }]);
  const button = await screen.findByRole("button", { name: copy.lists.filter.active(copy.lists.filter.title, 1) });
  expect(button.textContent).toBe("1");
  fireEvent.click(button);
  const sheet = await screen.findByRole("dialog", { name: copy.lists.filter.title });
  fireEvent.click(within(sheet).getByRole("option", { name: /^Headcount/ }));

  const box = within(sheet).getByRole("textbox", { name: copy.lists.filter.ops.lt });
  expect(box).not.toBe(document.activeElement);
  expect(document.activeElement).toBe(within(sheet).getByRole("button", { name: copy.common.back }));
  expect(box.getAttribute("inputmode")).toBe("decimal");
});

test("past seven fields the list gets a search, focused on a desktop and left alone on a phone", async () => {
  renderMenu();
  fireEvent.click(await screen.findByRole("button", { name: copy.lists.filter.title }));
  expect(screen.queryByPlaceholderText(copy.common.search)).toBeNull();
  cleanup();

  renderMenu([], manyFields);
  fireEvent.click(await screen.findByRole("button", { name: copy.lists.filter.title }));
  await waitFor(() => expect(document.activeElement).toBe(screen.getByPlaceholderText(copy.common.search)));
  cleanup();

  window.innerWidth = 400;
  renderMenu([], manyFields);
  fireEvent.click(await screen.findByRole("button", { name: copy.lists.filter.title }));
  const search = await screen.findByPlaceholderText(copy.common.search);
  expect(search).not.toBe(document.activeElement);
});
