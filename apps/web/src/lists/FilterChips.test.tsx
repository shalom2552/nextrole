import type { ListFilter } from "@jobtracker/shared";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { FilterChips } from "./FilterChips";
import { ids, renderControls } from "./filter-fixtures";

const desktopWidth = window.innerWidth;

afterEach(() => {
  window.innerWidth = desktopWidth;
  vi.unstubAllEnvs();
});

const headcount: ListFilter = { field: ids.headcount, type: "number", op: "between", from: 200, to: 10 };
const stage: ListFilter = { field: ids.stage, type: "options", ids: [ids.seriesA, ids.seed] };
const remote: ListFilter = { field: ids.remote, type: "checkbox", checked: false };

// A button before the row, as the toolbar's last control is.
function renderChips(filters: ListFilter[]) {
  return renderControls(
    (controls) => (
      <>
        <button type="button">Before</button>
        <FilterChips {...controls} />
      </>
    ),
    filters,
  );
}

const chips = () =>
  within(screen.getByRole("list", { name: "Filters" }))
    .getAllByRole("listitem")
    .filter((item) => item.querySelector("[data-chip-edit]"));

test("each filter is a chip that says what it keeps, in the order the filters were added", async () => {
  renderChips([headcount, stage, remote]);
  await screen.findByRole("list", { name: "Filters" });
  const texts = chips().map((chip) => within(chip).getAllByRole("button")[0]?.textContent);

  expect(texts[0]).toMatch(/^Headcount: 10 to 200$/);
  expect(texts[1]).toBe("Stage: Seed, Series A");
  expect(texts[2]).toMatch(/^Remote: /);
});

const chipText = async (filter: ListFilter) => {
  renderChips([filter]);
  return (await screen.findByRole("button", { name: /^(Headcount|Founded):/ })).textContent;
};

test.each<[string, ListFilter, RegExp]>([
  ["at least", { field: ids.headcount, type: "number", op: "between", from: 5, to: null }, /^Headcount: at least 5$/],
  ["at most", { field: ids.headcount, type: "number", op: "between", from: null, to: -5 }, /^Headcount: at most -5$/],
  ["on or after", { field: ids.founded, type: "date", op: "between", from: "2024-02-29", to: null }, /^Founded: on or after Feb 29, 2024$/],
  ["on or before", { field: ids.founded, type: "date", op: "between", from: null, to: "2024-12-31" }, /^Founded: on or before Dec 31, 2024$/],
])("a range with one end reads as %s", async (_name, filter, text) => {
  expect(await chipText(filter)).toMatch(text);
});

test("a small decimal shows every digit typed, where a table cell would round it to 0", async () => {
  expect(await chipText({ field: ids.headcount, type: "number", op: "lt", value: 0.0001 })).toMatch(/0\.0001$/);
  cleanup();
  expect(await chipText({ field: ids.headcount, type: "number", op: "between", from: 0.0004, to: 0.0001 })).toMatch(/0\.0001 to 0\.0004$/);
});

test.each(["Pacific/Kiritimati", "Pacific/Pago_Pago"])("a filter day reads as itself in %s", async (zone) => {
  vi.stubEnv("TZ", zone);
  expect(await chipText({ field: ids.founded, type: "date", op: "after", date: "2024-03-10" })).toMatch(/Mar 10, 2024$/);
});

test("no filters: the row holds only Add filter and is not marked as filtered, which keeps the toolbar's row hidden", async () => {
  renderChips([]);
  const list = await screen.findByRole("list", { name: "Filters" });
  expect(within(list).getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual(["Add filter"]);
  expect(list.hasAttribute("data-filtered")).toBe(false);
});

test("× removes its filter, and focus moves to the chip now in its place", async () => {
  const list = renderChips([headcount, stage, remote]);
  const remove = await screen.findByRole("button", { name: "Remove Stage filter" });
  act(() => remove.focus());
  fireEvent.click(remove);

  expect(list.filters()).toEqual([headcount, remote]);
  await waitFor(() => expect(document.activeElement?.textContent).toMatch(/^Remote: /));
});

test("removing the last chip sends focus to the control before the row", async () => {
  renderChips([remote]);
  const remove = await screen.findByRole("button", { name: "Remove Remote filter" });
  act(() => remove.focus());
  fireEvent.click(remove);

  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Before" })));
});

test("Add filter ends the row and opens the Filter menu's fields, where a field adds its filter", async () => {
  const list = renderChips([remote]);
  const add = await screen.findByRole("button", { name: "Add filter" });
  expect(screen.getAllByRole("listitem").at(-1)?.contains(add)).toBe(true);
  expect(screen.queryByRole("button", { name: /^Clear/ })).toBeNull();
  fireEvent.click(add);

  const menu = await screen.findByRole("dialog", { name: "Filter" });
  fireEvent.click(within(within(menu).getByRole("listbox", { name: "Filter by" })).getByRole("option", { name: "Stage" }));
  fireEvent.click(within(menu).getByRole("option", { name: "Seed" }));
  expect(list.filters()).toEqual([remote, { field: ids.stage, type: "options", ids: [ids.seed] }]);
});

test("pressing a chip opens its filter's editor, where a change applies and keeps the chip's place", async () => {
  const list = renderChips([headcount, remote]);
  fireEvent.click(await screen.findByRole("button", { name: /^Headcount:/ }));
  const editor = await screen.findByRole("dialog", { name: "Filter" });
  const to = within(editor).getByRole("textbox", { name: "To" });
  expect(within(editor).getByRole("textbox", { name: "From" })).toBe(document.activeElement);

  fireEvent.change(to, { target: { value: "50" } });
  expect(list.filters()).toEqual([{ ...headcount, to: 50 }, remote]);
  expect(chips()[0]?.textContent).toMatch(/^Headcount: 50 to 200/);
});

test("Remove filter in a chip's editor removes the chip", async () => {
  const list = renderChips([headcount, remote]);
  fireEvent.click(await screen.findByRole("button", { name: /^Remote:/ }));
  fireEvent.click(within(await screen.findByRole("dialog", { name: "Filter" })).getByRole("button", { name: "Remove filter" }));

  expect(list.filters()).toEqual([headcount]);
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Filter" })).toBeNull());
  expect(chips()).toHaveLength(1);
});

test("unchecking a chip's last option keeps its editor open until it closes, then the chip goes", async () => {
  const list = renderChips([{ field: ids.stage, type: "options", ids: [ids.seed] }, remote]);
  fireEvent.click(await screen.findByRole("button", { name: /^Stage:/ }));
  const editor = await screen.findByRole("dialog", { name: "Filter" });
  fireEvent.click(within(editor).getByRole("option", { name: "Seed" }));

  expect(list.filters()).toEqual([remote]);
  expect(screen.getByRole("dialog", { name: "Filter" })).toBe(editor);
  fireEvent.click(within(editor).getByRole("option", { name: "Series A" }));
  expect(list.filters()).toEqual([remote, { field: ids.stage, type: "options", ids: [ids.seriesA] }]);
  fireEvent.click(within(editor).getByRole("option", { name: "Series A" }));

  fireEvent.keyDown(editor, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Filter" })).toBeNull());
  expect(chips().map((chip) => chip.textContent)).toEqual([expect.stringMatching(/^Remote: /)]);
  await waitFor(() => expect(document.activeElement?.textContent).toMatch(/^Remote: /));
});

test("on a phone a chip's editor is a sheet that raises no keyboard", async () => {
  window.innerWidth = 400;
  renderChips([headcount]);
  fireEvent.click(await screen.findByRole("button", { name: /^Headcount:/ }));

  const sheet = await screen.findByRole("dialog", { name: "Filter" });
  for (const box of within(sheet).getAllByRole("textbox")) expect(box).not.toBe(document.activeElement);
});
