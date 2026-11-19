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
  fireEvent.click(await screen.findByRole("button", { name: /^Filter/ }));
  fireEvent.click(await screen.findByRole("option", { name: new RegExp(`^${label}`) }));
}

const condition = () => screen.getByRole("radiogroup", { name: "Condition" });
const choose = (label: string) => fireEvent.click(within(condition()).getByRole("radio", { name: label }));
const type = (box: HTMLElement, value: string) => fireEvent.change(box, { target: { value } });

test("lists only the fields that filter, built-in and custom, in a popover a screen reader names", async () => {
  renderMenu();
  fireEvent.click(await screen.findByRole("button", { name: "Filter" }));

  const popover = await screen.findByRole("dialog", { name: "Filter" });
  const rows = within(within(popover).getByRole("listbox", { name: "Filter by" })).getAllByRole("option");
  expect(rows.map((row) => row.textContent)).toEqual(["Kind", "Location", "Headcount", "Founded", "Stage", "Remote"]);
});

test("each kind of field opens its own editor", async () => {
  renderMenu();
  await openField("Headcount");
  expect(within(condition()).getAllByRole("radio")).toHaveLength(4);
  expect(screen.getByRole("textbox", { name: "Under" })).toBe(document.activeElement);

  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  fireEvent.click(await screen.findByRole("option", { name: "Founded" }));
  expect(within(condition()).getAllByRole("radio")).toHaveLength(3);
  expect(document.activeElement?.getAttribute("type")).toBe("date");

  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  fireEvent.click(await screen.findByRole("option", { name: "Stage" }));
  expect(within(screen.getByRole("listbox", { name: "Stage" })).getAllByRole("option").map((row) => row.textContent)).toEqual(["Seed", "Series A"]);

  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  fireEvent.click(await screen.findByRole("option", { name: "Remote" }));
  expect(within(screen.getByRole("listbox", { name: "Remote" })).getAllByRole("option")).toHaveLength(2);
});

test("a number applies as it is typed, a comma reads as the decimal mark, and a new condition keeps the value", async () => {
  const list = renderMenu();
  await openField("Headcount");
  type(screen.getByRole("textbox", { name: "Under" }), "2,5");
  expect(list.filters()).toEqual([{ field: ids.headcount, type: "number", op: "lt", value: 2.5 }]);

  choose("Over");
  expect(list.filters()).toEqual([{ field: ids.headcount, type: "number", op: "gt", value: 2.5 }]);
});

test("a range applies with one end as at least or at most, and with both as between", async () => {
  const list = renderMenu();
  await openField("Headcount");
  choose("Between");
  type(screen.getByRole("textbox", { name: "From" }), "10");
  expect(list.filters()).toEqual([{ field: ids.headcount, type: "number", op: "between", from: 10, to: null }]);

  type(screen.getByRole("textbox", { name: "To" }), "20");
  expect(list.filters()).toEqual([{ field: ids.headcount, type: "number", op: "between", from: 10, to: 20 }]);

  type(screen.getByRole("textbox", { name: "From" }), "");
  expect(list.filters()).toEqual([{ field: ids.headcount, type: "number", op: "between", from: null, to: 20 }]);
  expect(screen.getByText(/at most 20/)).toBeDefined();
});

test("clearing the box takes the filter off, so the list never filters by what the box does not show", async () => {
  const list = renderMenu([{ field: ids.headcount, type: "number", op: "lt", value: 5 }]);
  await openField("Headcount");
  type(screen.getByRole("textbox", { name: "Under" }), "");
  expect(list.filters()).toEqual([]);
});

test("a box that does not read takes the filter off and, once left, says what is wrong at the box", async () => {
  const list = renderMenu([{ field: ids.headcount, type: "number", op: "lt", value: 5 }]);
  await openField("Headcount");
  const box = screen.getByRole("textbox", { name: "Under" });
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
  choose("Between");
  expect(screen.getByRole("textbox", { name: "To" })).toHaveProperty("value", "5");
  expect(list.filters()).toEqual([{ field: ids.headcount, type: "number", op: "between", from: null, to: 5 }]);

  choose("Over");
  expect(screen.getByRole("textbox", { name: "Over" })).toHaveProperty("value", "5");
  expect(list.filters()).toEqual([{ field: ids.headcount, type: "number", op: "gt", value: 5 }]);

  choose("Between");
  expect(screen.getByRole("textbox", { name: "From" })).toHaveProperty("value", "5");
});

test("a date applies as a day, and a range with one day is on or after it", async () => {
  const list = renderMenu();
  await openField("Founded");
  choose("After");
  const day = document.activeElement as HTMLElement;
  type(day, "2020-03-01");
  expect(list.filters()).toEqual([{ field: ids.founded, type: "date", op: "after", date: "2020-03-01" }]);

  choose("Between");
  expect(screen.getByLabelText("From")).toHaveProperty("value", "2020-03-01");
  expect(list.filters()).toEqual([{ field: ids.founded, type: "date", op: "between", from: "2020-03-01", to: null }]);
  type(screen.getByLabelText("To"), "2021-01-01");
  expect(list.filters()).toEqual([{ field: ids.founded, type: "date", op: "between", from: "2020-03-01", to: "2021-01-01" }]);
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
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Under" }), { key: "Escape" });
  expect(await screen.findByRole("listbox", { name: "Filter by" })).toBeDefined();
  expect(screen.getByRole("dialog", { name: "Filter" })).toBeDefined();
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
  fireEvent.click(screen.getByRole("option", { name: "Not checked" }));
  expect(list.filters()).toEqual([{ field: ids.remote, type: "checkbox", checked: false }]);
});

test("Back returns to the field's row, which shows what its filter keeps", async () => {
  renderMenu();
  await openField("Headcount");
  type(screen.getByRole("textbox", { name: "Under" }), "50");
  fireEvent.click(screen.getByRole("button", { name: "Back" }));

  const list = await screen.findByRole("listbox", { name: "Filter by" });
  await waitFor(() => expect(document.activeElement).toBe(list));
  const row = within(list).getByRole("option", { name: /^Headcount/ });
  expect(row.getAttribute("aria-selected")).toBe("true");
  expect(row.textContent).toMatch(/50/);
});

test("on a phone Back after a change lands on the list, the field's row active", async () => {
  window.innerWidth = 500;
  const list = renderMenu();
  await openField("Remote");
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Back" })));
  fireEvent.click(screen.getByRole("option", { name: "Checked" }));
  fireEvent.click(screen.getByRole("button", { name: "Back" }));

  expect(list.filters()).toEqual([{ field: ids.remote, type: "checkbox", checked: true }]);
  const fieldList = await screen.findByRole("listbox", { name: "Filter by" });
  await waitFor(() => expect(document.activeElement).toBe(fieldList));
  expect(within(fieldList).getByRole("option", { name: /^Remote/ }).getAttribute("aria-selected")).toBe("true");
});

test("Remove filter takes the field's filter off and goes back to the fields", async () => {
  const list = renderMenu([{ field: ids.remote, type: "checkbox", checked: true }]);
  await openField("Remote");
  fireEvent.click(screen.getByRole("button", { name: "Remove filter" }));

  expect(list.filters()).toEqual([]);
  expect(await screen.findByRole("listbox", { name: "Filter by" })).toBeDefined();
});

test("the button counts the filters, and its name says the count", async () => {
  renderMenu([
    { field: ids.remote, type: "checkbox", checked: true },
    { field: ids.stage, type: "options", ids: [ids.seed] },
  ]);
  const button = await screen.findByRole("button", { name: "Filter, 2 active" });
  expect(button.textContent).toBe("Filter2");
});

test("on a phone the menu is a sheet whose editor raises no keyboard, and its button counts too", async () => {
  window.innerWidth = 400;
  renderMenu([{ field: ids.remote, type: "checkbox", checked: true }]);
  const button = await screen.findByRole("button", { name: "Filter, 1 active" });
  expect(button.textContent).toBe("1");
  fireEvent.click(button);
  const sheet = await screen.findByRole("dialog", { name: "Filter" });
  fireEvent.click(within(sheet).getByRole("option", { name: /^Headcount/ }));

  const box = within(sheet).getByRole("textbox", { name: "Under" });
  expect(box).not.toBe(document.activeElement);
  expect(document.activeElement).toBe(within(sheet).getByRole("button", { name: "Back" }));
  expect(box.getAttribute("inputmode")).toBe("decimal");
});

test("past seven fields the list gets a search, focused on a desktop and left alone on a phone", async () => {
  renderMenu();
  fireEvent.click(await screen.findByRole("button", { name: "Filter" }));
  expect(screen.queryByPlaceholderText("Search fields")).toBeNull();
  cleanup();

  renderMenu([], manyFields);
  fireEvent.click(await screen.findByRole("button", { name: "Filter" }));
  await waitFor(() => expect(document.activeElement).toBe(screen.getByPlaceholderText("Search fields")));
  cleanup();

  window.innerWidth = 400;
  renderMenu([], manyFields);
  fireEvent.click(await screen.findByRole("button", { name: "Filter" }));
  const search = await screen.findByPlaceholderText("Search fields");
  expect(search).not.toBe(document.activeElement);
});
