import { copy, type FilterOf, type ListFilter } from "@nextrole/shared";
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

const chips = () => within(screen.getByRole("list", { name: copy.lists.filter.filters })).getAllByRole("listitem");

test("each filter is a chip that says what it keeps, in the order the filters were added", async () => {
  renderChips([headcount, stage, remote]);
  await screen.findByRole("list", { name: copy.lists.filter.filters });
  const texts = chips().map((chip) => within(chip).getAllByRole("button")[0]?.textContent);

  expect(texts[0]).toBe(`Headcount: ${copy.lists.filter.range("10", "200")}`);
  expect(texts[1]).toBe("Stage: Seed or Series A");
  expect(texts[2]).toMatch(/^Remote: /);
});

const chipText = async (filter: ListFilter) => {
  renderChips([filter]);
  return (await screen.findByRole("button", { name: /^(Headcount|Founded):/ })).textContent;
};

test.each<[string, ListFilter, string]>([
  ["at least", { field: ids.headcount, type: "number", op: "between", from: 5, to: null }, `Headcount: ${copy.lists.filter.atLeast("5")}`],
  ["at most", { field: ids.headcount, type: "number", op: "between", from: null, to: -5 }, `Headcount: ${copy.lists.filter.atMost("-5")}`],
  ["on or after", { field: ids.founded, type: "date", op: "between", from: "2024-02-29", to: null }, `Founded: ${copy.lists.filter.onOrAfter("Feb 29, 2024")}`],
  ["on or before", { field: ids.founded, type: "date", op: "between", from: null, to: "2024-12-31" }, `Founded: ${copy.lists.filter.onOrBefore("Dec 31, 2024")}`],
])("a range with one end reads as %s", async (_name, filter, text) => {
  expect(await chipText(filter)).toBe(text);
});

const founded = { field: ids.founded, type: "date" } as const;
const { filter: words } = copy.lists;

test.each<[string, ListFilter, string]>([
  ["on today", { ...founded, op: "on", date: { days: 0 } }, words.today],
  ["on a day", { ...founded, op: "on", date: "2024-02-01" }, "Feb 1, 2024"],
  ["before yesterday", { ...founded, op: "before", date: { days: -1 } }, words.before(words.yesterday)],
  ["after tomorrow", { ...founded, op: "after", date: { days: 1 } }, words.after(words.tomorrow)],
  ["before days ago", { ...founded, op: "before", date: { days: -14 } }, words.before(words.daysAgo(14))],
  ["after days from now", { ...founded, op: "after", date: { days: 30 } }, words.after(words.daysFromNow(30))],
  ["the past days", { ...founded, op: "between", from: { days: -7 }, to: { days: 0 } }, words.pastDays(7)],
  ["the past day", { ...founded, op: "between", from: { days: -1 }, to: { days: 0 } }, words.pastDays(1)],
  ["the next days given in reverse", { ...founded, op: "between", from: { days: 14 }, to: { days: 0 } }, words.nextDays(14)],
  ["a relative range off today", { ...founded, op: "between", from: { days: -7 }, to: { days: -1 } }, words.range(words.daysAgo(7), words.yesterday)],
  ["a relative range given in reverse", { ...founded, op: "between", from: { days: 14 }, to: { days: -2 } }, words.range(words.daysAgo(2), words.daysFromNow(14))],
  ["a relative range of one day", { ...founded, op: "between", from: { days: 0 }, to: { days: 0 } }, words.today],
  ["a range of one day", { ...founded, op: "between", from: "2024-02-01", to: "2024-02-01" }, "Feb 1, 2024"],
  ["a range mixing a day and days from today", { ...founded, op: "between", from: { days: 7 }, to: "2024-01-01" }, words.range(words.daysFromNow(7), "Jan 1, 2024")],
  ["on or after today", { ...founded, op: "between", from: { days: 0 }, to: null }, words.onOrAfter(words.today)],
  ["on or before days ago", { ...founded, op: "between", from: null, to: { days: -3 } }, words.onOrBefore(words.daysAgo(3))],
])("a date filter reads %s", async (_name, filter, condition) => {
  expect(await chipText(filter)).toBe(`Founded: ${condition}`);
});

test.each<[string, Omit<FilterOf<"options">, "field" | "type">, string]>([
  ["is some options", { ids: [ids.seed, ids.seriesA] }, "Seed or Series A"],
  ["is not some options", { ids: [ids.seed, ids.seriesA], not: true }, "not Seed, not Series A"],
  ["is empty", { ids: [], empty: true }, "empty"],
  ["is an option or empty", { ids: [ids.seed], empty: true }, "Seed or empty"],
  ["is not empty", { ids: [], empty: true, not: true }, "not empty"],
  ["is neither an option nor empty", { ids: [ids.seed], empty: true, not: true }, "not Seed, not empty"],
  ["counted while a choice has no name yet", { ids: [ids.seed, ids.dana] }, words.chosen(2)],
  ["counted under Is Not while a choice has no name yet", { ids: [ids.seed, ids.dana], not: true, empty: true }, words.picked([words.chosen(3)], { not: true })],
])("a list filter reads %s", async (_name, condition, text) => {
  renderChips([{ field: ids.stage, type: "options", ...condition }]);
  expect((await screen.findByRole("button", { name: /^Stage:/ })).textContent).toBe(`Stage: ${text}`);
});

test("a small decimal shows every digit typed, where a table cell would round it to 0", async () => {
  expect(await chipText({ field: ids.headcount, type: "number", op: "lt", value: 0.0001 })).toMatch(/0\.0001$/);
  cleanup();
  expect(await chipText({ field: ids.headcount, type: "number", op: "between", from: 0.0004, to: 0.0001 })).toBe(`Headcount: ${copy.lists.filter.range("0.0001", "0.0004")}`);
});

test.each(["Pacific/Kiritimati", "Pacific/Pago_Pago"])("a filter day reads as itself in %s", async (zone) => {
  vi.stubEnv("TZ", zone);
  expect(await chipText({ field: ids.founded, type: "date", op: "after", date: "2024-03-10" })).toMatch(/Mar 10, 2024$/);
});

test("no filters: the row holds nothing", async () => {
  renderChips([]);
  const list = await screen.findByRole("list", { name: copy.lists.filter.filters });
  expect(list.childElementCount).toBe(0);
});

test("× removes its filter, and focus moves to the chip now in its place", async () => {
  const list = renderChips([headcount, stage, remote]);
  const remove = await screen.findByRole("button", { name: copy.lists.filter.removeChip("Stage") });
  act(() => remove.focus());
  fireEvent.click(remove);

  expect(list.filters()).toEqual([headcount, remote]);
  await waitFor(() => expect(document.activeElement?.textContent).toMatch(/^Remote: /));
});

test("removing the last chip sends focus to the control before the row", async () => {
  renderChips([remote]);
  const remove = await screen.findByRole("button", { name: copy.lists.filter.removeChip("Remote") });
  act(() => remove.focus());
  fireEvent.click(remove);

  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Before" })));
});

test("pressing a chip opens its filter's editor, where a change applies and keeps the chip's place", async () => {
  const list = renderChips([headcount, remote]);
  fireEvent.click(await screen.findByRole("button", { name: /^Headcount:/ }));
  const editor = await screen.findByRole("dialog", { name: copy.lists.filter.title });
  const to = within(editor).getByRole("textbox", { name: copy.lists.filter.to });
  expect(within(editor).getByRole("textbox", { name: copy.lists.filter.from })).toBe(document.activeElement);

  fireEvent.change(to, { target: { value: "50" } });
  expect(list.filters()).toEqual([{ ...headcount, to: 50 }, remote]);
  expect(chips()[0]?.textContent).toMatch(new RegExp(`^Headcount: ${copy.lists.filter.range("50", "200")}`));
});

test("Remove filter in a chip's editor removes the chip", async () => {
  const list = renderChips([headcount, remote]);
  fireEvent.click(await screen.findByRole("button", { name: /^Remote:/ }));
  fireEvent.click(within(await screen.findByRole("dialog", { name: copy.lists.filter.title })).getByRole("button", { name: copy.lists.filter.remove }));

  expect(list.filters()).toEqual([headcount]);
  await waitFor(() => expect(screen.queryByRole("dialog", { name: copy.lists.filter.title })).toBeNull());
  expect(chips()).toHaveLength(1);
});

test("unchecking a chip's last option keeps its editor open until it closes, then the chip goes", async () => {
  const list = renderChips([{ field: ids.stage, type: "options", ids: [ids.seed] }, remote]);
  fireEvent.click(await screen.findByRole("button", { name: /^Stage:/ }));
  const editor = await screen.findByRole("dialog", { name: copy.lists.filter.title });
  fireEvent.click(within(editor).getByRole("option", { name: "Seed" }));

  expect(list.filters()).toEqual([remote]);
  expect(screen.getByRole("dialog", { name: copy.lists.filter.title })).toBe(editor);
  fireEvent.click(within(editor).getByRole("option", { name: "Series A" }));
  expect(list.filters()).toEqual([remote, { field: ids.stage, type: "options", ids: [ids.seriesA] }]);
  fireEvent.click(within(editor).getByRole("option", { name: "Series A" }));

  fireEvent.keyDown(editor, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog", { name: copy.lists.filter.title })).toBeNull());
  expect(chips().map((chip) => chip.textContent)).toEqual([expect.stringMatching(/^Remote: /)]);
  await waitFor(() => expect(document.activeElement?.textContent).toMatch(/^Remote: /));
});

test("on a phone a chip's editor is a sheet titled by its field, Remove at its head, that raises no keyboard", async () => {
  window.innerWidth = 400;
  renderChips([headcount]);
  fireEvent.click(await screen.findByRole("button", { name: /^Headcount:/ }));

  const sheet = await screen.findByRole("dialog", { name: "Headcount" });
  const head = within(sheet).getByRole("heading", { name: "Headcount" }).parentElement as HTMLElement;
  expect(within(head).getByRole("button", { name: copy.lists.filter.remove })).toBeDefined();
  expect(within(sheet).getAllByText("Headcount")).toHaveLength(1);
  for (const box of within(sheet).getAllByRole("textbox")) expect(box).not.toBe(document.activeElement);
});

test("a chip of a shortcut's days opens its editor with that shortcut pressed", async () => {
  renderChips([{ ...founded, op: "between", from: { days: 0 }, to: { days: 7 } }]);
  fireEvent.click(await screen.findByRole("button", { name: /^Founded:/ }));
  const editor = await screen.findByRole("dialog", { name: copy.lists.filter.title });
  const shortcuts = within(within(editor).getByRole("group", { name: words.shortcuts })).getAllByRole("button");
  expect(shortcuts.filter((button) => button.getAttribute("aria-pressed") === "true").map((button) => button.textContent)).toEqual([words.shortcut.next(7)]);
});
