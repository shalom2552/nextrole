import { applicationType, copy, type ListFilter, listFieldsOf, paletteList, relativeDaysMax, resolveEntityType } from "@nextrole/shared";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { fakeOptionListsApi } from "../option-lists/fake-api";
import { FilterButton } from "./FilterButton";
import { fields, ids, manyFields, relationContext, relationFields, renderControls } from "./filter-fixtures";

const desktopWidth = window.innerWidth;

afterEach(() => {
  window.innerWidth = desktopWidth;
  vi.unstubAllGlobals();
});

function renderMenu(filters: Parameters<typeof renderControls>[1] = [], listFields = fields, listContext?: Parameters<typeof renderControls>[3]) {
  const touch = window.innerWidth < 768;
  return renderControls((controls) => <FilterButton {...controls} touch={touch} disabled={false} />, filters, listFields, listContext);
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
  expect(rows.map((row) => row.textContent)).toEqual([copy.terms.kind.title.one, copy.terms.location.title.one, "Headcount", "Founded", "Stage", "Remote", copy.lists.state.updated]);
});

test("each kind of field opens its own editor", async () => {
  renderMenu();
  await openField("Headcount");
  expect(within(condition()).getAllByRole("radio")).toHaveLength(4);
  expect(screen.getByRole("textbox", { name: copy.lists.filter.ops.lt })).toBe(document.activeElement);

  fireEvent.click(screen.getByRole("button", { name: copy.common.back }));
  fireEvent.click(await screen.findByRole("option", { name: "Founded" }));
  expect(
    within(condition())
      .getAllByRole("radio")
      .map((radio) => radio.textContent),
  ).toEqual([copy.lists.filter.ops.on, copy.lists.filter.ops.before, copy.lists.filter.ops.after, copy.lists.filter.ops.between]);
  expect(within(condition()).getByRole("radio", { name: copy.lists.filter.ops.on }).getAttribute("aria-checked")).toBe("true");
  expect(document.activeElement?.getAttribute("type")).toBe("date");

  fireEvent.click(screen.getByRole("button", { name: copy.common.back }));
  fireEvent.click(await screen.findByRole("option", { name: "Stage" }));
  expect(
    within(screen.getByRole("listbox", { name: "Stage" }))
      .getAllByRole("option")
      .map((row) => row.textContent),
  ).toEqual([copy.lists.state.noValue("Stage"), "Seed", "Series A"]);
  expect(
    within(condition())
      .getAllByRole("radio")
      .map((radio) => radio.textContent),
  ).toEqual([copy.lists.filter.is, copy.lists.filter.isNot]);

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

const { filter: words } = copy.lists;
const founded = { field: ids.founded, type: "date" } as const;
const kindGroup = (label: string) => (label === words.from || label === words.to ? words.dayKind(label) : words.dayType);
const kinds = (label: string) => screen.getByRole("radiogroup", { name: kindGroup(label) });
const kindOf = (label: string, kind: string) => within(kinds(label)).getByRole("radio", { name: kind });
const pickKind = (label: string, kind: string) => {
  fireEvent.pointerDown(kindOf(label, kind));
  fireEvent.click(kindOf(label, kind));
};
const days = (label: string) => screen.getByRole("textbox", { name: label });
const checked = (radio: HTMLElement) => radio.getAttribute("aria-checked") === "true";
const described = (box: HTMLElement) => (box.getAttribute("aria-describedby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent);

test("a box set to Ago or From Now filters by days from today, and 0 is today", async () => {
  const list = renderMenu();
  await openField("Founded");
  choose(words.ops.before);
  expect(screen.queryByText(words.zeroIsToday)).toBeNull();
  pickKind(words.ops.before, words.dayKinds.ago);
  type(days(words.ops.before), "14");
  expect(list.filters()).toEqual([{ ...founded, op: "before", date: { days: -14 } }]);
  expect(screen.getByText(words.agoUnit(14))).toBeDefined();
  expect(screen.getByText(words.zeroIsToday)).toBeDefined();
  expect(described(days(words.ops.before))).toEqual([words.agoUnit(14), words.zeroIsToday]);
  expect(days(words.ops.before).getAttribute("inputmode")).toBe("numeric");

  pickKind(words.ops.before, words.dayKinds.fromNow);
  expect(days(words.ops.before)).toHaveProperty("value", "14");
  expect(list.filters()).toEqual([{ ...founded, op: "before", date: { days: 14 } }]);
  expect(screen.getByText(words.fromNowUnit(14))).toBeDefined();

  type(days(words.ops.before), "0");
  expect(list.filters()).toEqual([{ ...founded, op: "before", date: { days: 0 } }]);

  pickKind(words.ops.before, words.dayKinds.date);
  expect(list.filters()).toEqual([]);
  expect(screen.getByLabelText(words.ops.before)).toHaveProperty("value", "");
  expect(screen.queryByText(words.zeroIsToday)).toBeNull();
});

test("an empty relative box keeps its kind and filters by nothing", async () => {
  const list = renderMenu([{ ...founded, op: "after", date: "2020-01-01" }]);
  await openField("Founded");
  pickKind(words.ops.after, words.dayKinds.fromNow);
  expect(list.filters()).toEqual([]);
  expect(checked(kindOf(words.ops.after, words.dayKinds.fromNow))).toBe(true);
  expect(days(words.ops.after)).toHaveProperty("value", "");
  fireEvent.blur(days(words.ops.after));
  expect(screen.queryByRole("alert")).toBeNull();
});

test("Between takes days from today at both ends, and a new condition carries a relative box as it carries a day", async () => {
  const list = renderMenu();
  await openField("Founded");
  choose(words.ops.between);
  pickKind(words.from, words.dayKinds.ago);
  type(days(words.from), "7");
  pickKind(words.to, words.dayKinds.ago);
  type(days(words.to), "0");
  expect(list.filters()).toEqual([{ ...founded, op: "between", from: { days: -7 }, to: { days: 0 } }]);

  choose(words.ops.before);
  expect(list.filters()).toEqual([{ ...founded, op: "before", date: { days: 0 } }]);
  expect(checked(kindOf(words.ops.before, words.dayKinds.ago))).toBe(true);

  choose(words.ops.between);
  expect(list.filters()).toEqual([{ ...founded, op: "between", from: null, to: { days: 0 } }]);
  expect(days(words.to)).toHaveProperty("value", "0");
  expect(checked(kindOf(words.from, words.dayKinds.date))).toBe(true);
});

test.each([words.ops.on, words.ops.after])("leaving Between for %s keeps the typed day when the other box is an empty Ago box", async (op) => {
  const list = renderMenu();
  await openField("Founded");
  choose(words.ops.between);
  pickKind(words.from, words.dayKinds.ago);
  type(screen.getByLabelText(words.to), "2026-11-30");
  expect(list.filters()).toEqual([{ ...founded, op: "between", from: null, to: "2026-11-30" }]);

  choose(op);
  expect(screen.getByLabelText(op)).toHaveProperty("value", "2026-11-30");
  expect(list.filters()).toEqual([{ ...founded, op: op === words.ops.on ? "on" : "after", date: "2026-11-30" }]);
});

test("a filter of days from today opens with each box's kind and number", async () => {
  renderMenu([{ ...founded, op: "between", from: { days: -30 }, to: "2026-01-01" }]);
  await openField("Founded");
  expect(checked(kindOf(words.from, words.dayKinds.ago))).toBe(true);
  expect(days(words.from)).toHaveProperty("value", "30");
  expect(checked(kindOf(words.to, words.dayKinds.date))).toBe(true);
  expect(screen.getByLabelText(words.to)).toHaveProperty("value", "2026-01-01");
  cleanup();

  renderMenu([{ ...founded, op: "between", from: { days: 0 }, to: { days: 7 } }]);
  await openField("Founded");
  expect(checked(kindOf(words.from, words.dayKinds.fromNow))).toBe(true);
  expect(days(words.from)).toHaveProperty("value", "0");
  expect(checked(kindOf(words.to, words.dayKinds.fromNow))).toBe(true);
  expect(days(words.to)).toHaveProperty("value", "7");
});

test.each(["1.5", "-3", String(relativeDaysMax + 1), "seven"])("days typed as %s take the filter off and are called wrong at the box", async (text) => {
  const list = renderMenu([{ ...founded, op: "on", date: { days: -2 } }]);
  await openField("Founded");
  const box = days(words.ops.on);
  type(box, text);
  expect(list.filters()).toEqual([]);
  expect(box.getAttribute("aria-invalid")).toBeNull();
  fireEvent.blur(box);
  expect(box.getAttribute("aria-invalid")).toBe("true");
  expect(screen.getByRole("alert").textContent).toBe(words.daysError(relativeDaysMax));
});

test("on a desktop picking a kind moves to its box, on a phone focus stays on the kind", async () => {
  renderMenu();
  await openField("Founded");
  pickKind(words.ops.on, words.dayKinds.ago);
  expect(document.activeElement).toBe(days(words.ops.on));
  pickKind(words.ops.on, words.dayKinds.date);
  expect(document.activeElement).toBe(screen.getByLabelText(words.ops.on));
  const fromKeys = kindOf(words.ops.on, words.dayKinds.fromNow);
  act(() => fromKeys.focus());
  fireEvent.click(fromKeys);
  expect(document.activeElement).toBe(kindOf(words.ops.on, words.dayKinds.fromNow));
  cleanup();

  window.innerWidth = 400;
  renderMenu();
  fireEvent.click(await screen.findByRole("button", { name: copy.lists.filter.title }));
  fireEvent.click(await screen.findByRole("option", { name: /^Founded/ }));
  const ago = kindOf(words.ops.on, words.dayKinds.ago);
  act(() => ago.focus());
  fireEvent.click(ago);
  expect(document.activeElement).toBe(kindOf(words.ops.on, words.dayKinds.ago));
});

test("on a phone tapping Ago or From Now on an empty box moves to it, since typing is all that is left; with days in it, focus stays", async () => {
  window.innerWidth = 400;
  renderMenu();
  fireEvent.click(await screen.findByRole("button", { name: copy.lists.filter.title }));
  fireEvent.click(await screen.findByRole("option", { name: /^Founded/ }));
  pickKind(words.ops.on, words.dayKinds.ago);
  expect(document.activeElement).toBe(days(words.ops.on));
  type(days(words.ops.on), "3");

  const fromNow = kindOf(words.ops.on, words.dayKinds.fromNow);
  act(() => fromNow.focus());
  pickKind(words.ops.on, words.dayKinds.fromNow);
  expect(document.activeElement).toBe(kindOf(words.ops.on, words.dayKinds.fromNow));

  pickKind(words.ops.on, words.dayKinds.date);
  expect(document.activeElement).not.toBe(screen.getByLabelText(words.ops.on));
});

test("every kind group and box has a name of its own", async () => {
  renderMenu();
  await openField("Founded");
  choose(words.ops.between);
  pickKind(words.from, words.dayKinds.ago);
  pickKind(words.to, words.dayKinds.fromNow);
  const groups = screen.getAllByRole("radiogroup").map((group) => group.getAttribute("aria-label"));
  expect(groups).toEqual([words.condition, words.dayKind(words.from), words.dayKind(words.to)]);
  expect(screen.getAllByRole("textbox").map((box) => box.getAttribute("aria-label"))).toEqual([words.from, words.to]);

  choose(words.ops.before);
  expect(screen.getAllByRole("radiogroup").map((group) => group.getAttribute("aria-label"))).toEqual([words.condition, words.dayType]);
});

const shortcuts: [string, ListFilter][] = [
  [words.shortcut.today, { ...founded, op: "on", date: { days: 0 } }],
  [words.shortcut.past(7), { ...founded, op: "between", from: { days: -7 }, to: { days: 0 } }],
  [words.shortcut.past(30), { ...founded, op: "between", from: { days: -30 }, to: { days: 0 } }],
  [words.shortcut.next(7), { ...founded, op: "between", from: { days: 0 }, to: { days: 7 } }],
];

const shortcut = (label: string) => within(screen.getByRole("group", { name: words.shortcuts })).getByRole("button", { name: label });
const pressed = () =>
  within(screen.getByRole("group", { name: words.shortcuts }))
    .getAllByRole("button")
    .filter((button) => button.getAttribute("aria-pressed") === "true")
    .map((button) => button.textContent);

test.each(shortcuts)("the %s shortcut fills the boxes with its days and shows pressed, and a second tap takes the filter off", async (label, shortcutFilter) => {
  const list = renderMenu([{ ...founded, op: "after", date: "2020-01-01" }]);
  await openField("Founded");
  expect(pressed()).toEqual([]);
  fireEvent.click(shortcut(label));
  expect(list.filters()).toEqual([shortcutFilter]);
  expect(pressed()).toEqual([label]);
  fireEvent.click(shortcut(label));
  expect(list.filters()).toEqual([]);
  expect(pressed()).toEqual([]);
  expect(checked(within(condition()).getByRole("radio", { name: words.ops.on }))).toBe(true);
  expect(screen.getByLabelText(words.ops.on)).toHaveProperty("value", "");
});

test("a shortcut fills the editor's boxes, and changing a box lets it go", async () => {
  const list = renderMenu();
  await openField("Founded");
  fireEvent.click(shortcut(words.shortcut.past(7)));
  expect(checked(within(condition()).getByRole("radio", { name: words.ops.between }))).toBe(true);
  expect(days(words.from)).toHaveProperty("value", "7");
  expect(days(words.to)).toHaveProperty("value", "0");

  fireEvent.click(shortcut(words.shortcut.today));
  expect(checked(within(condition()).getByRole("radio", { name: words.ops.on }))).toBe(true);
  expect(days(words.ops.on)).toHaveProperty("value", "0");

  type(days(words.ops.on), "1");
  expect(list.filters()).toEqual([{ ...founded, op: "on", date: { days: -1 } }]);
  expect(pressed()).toEqual([]);
});

test.each(shortcuts)("a filter that matches %s opens with that shortcut pressed", async (label, shortcutFilter) => {
  renderMenu([shortcutFilter]);
  await openField("Founded");
  expect(pressed()).toEqual([label]);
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

test("Is Not keeps the records without the chosen options, and No <Field> those with none, each change landing at once", async () => {
  const list = renderMenu();
  await openField("Stage");
  const none = screen.getByRole("option", { name: copy.lists.state.noValue("Stage") });
  choose(copy.lists.filter.isNot);
  expect(list.filters()).toEqual([]);

  fireEvent.click(screen.getByRole("option", { name: "Seed" }));
  expect(list.filters()).toEqual([{ field: ids.stage, type: "options", ids: [ids.seed], not: true }]);
  fireEvent.click(none);
  expect(list.filters()).toEqual([{ field: ids.stage, type: "options", ids: [ids.seed], not: true, empty: true }]);
  expect(none.getAttribute("aria-checked")).toBe("true");

  choose(copy.lists.filter.is);
  expect(list.filters()).toEqual([{ field: ids.stage, type: "options", ids: [ids.seed], empty: true }]);
  fireEvent.click(screen.getByRole("option", { name: "Seed" }));
  expect(list.filters()).toEqual([{ field: ids.stage, type: "options", ids: [], empty: true }]);
  fireEvent.click(none);
  expect(list.filters()).toEqual([]);
});

test("a filter that is Is Not opens on Is Not, and its row says so", async () => {
  renderMenu([{ field: ids.stage, type: "options", ids: [ids.seed], not: true }]);
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${copy.lists.filter.title}`) }));
  expect(screen.getByRole("option", { name: /^Stage/ }).textContent).toBe("Stagenot Seed");
  fireEvent.click(screen.getByRole("option", { name: /^Stage/ }));
  expect(within(condition()).getByRole("radio", { name: copy.lists.filter.isNot }).getAttribute("aria-checked")).toBe("true");
});

test("a relation filters by the records the list links to, with No <Field> first", async () => {
  const list = renderMenu([], relationFields, relationContext);
  await openField("Referrer");
  expect(
    within(screen.getByRole("listbox", { name: "Referrer" }))
      .getAllByRole("option")
      .map((row) => row.textContent),
  ).toEqual([copy.lists.state.noValue("Referrer"), "Dana Cole", "Eli Brandt"]);
  fireEvent.click(screen.getByRole("option", { name: "Eli Brandt" }));
  expect(list.filters()).toEqual([{ field: ids.referrer, type: "options", ids: [ids.eli] }]);
  choose(copy.lists.filter.isNot);
  expect(list.filters()).toEqual([{ field: ids.referrer, type: "options", ids: [ids.eli], not: true }]);
});

const drawn: string[] = [];
let realItemName: (props: { name: string }) => ReactNode = () => null;

function CountedItemName(props: { name: string }) {
  drawn.push(props.name);
  return realItemName(props);
}

test("picking a record redraws its row, not the other choices", async ({ onTestFinished }) => {
  onTestFinished(() => {
    vi.doUnmock("../components/picker/PickerMenu");
    vi.resetModules();
  });
  drawn.length = 0;
  vi.resetModules();
  vi.doMock("../components/picker/PickerMenu", async (original) => {
    const actual = await original<typeof import("../components/picker/PickerMenu")>();
    realItemName = actual.PickerItemName;
    return { ...actual, PickerItemName: CountedItemName };
  });
  const { FilterButton: Counted } = await import("./FilterButton");
  const fixtures = await import("./filter-fixtures");
  fixtures.renderControls((controls) => <Counted {...controls} touch={false} disabled={false} />, [], fixtures.relationFields, fixtures.relationContext);
  await openField("Referrer");
  drawn.length = 0;
  fireEvent.click(screen.getByRole("option", { name: "Eli Brandt" }));
  expect(screen.getByRole("option", { name: "Eli Brandt" }).getAttribute("aria-checked")).toBe("true");
  expect(drawn).not.toContain("Dana Cole");
});

test("a required field offers no No <Field> row", async () => {
  const stage = copy.terms.stage.title.one;
  renderMenu([], listFieldsOf(resolveEntityType(applicationType, [])));
  await openField(stage);
  expect(within(screen.getByRole("listbox", { name: stage })).queryByRole("option", { name: copy.lists.state.noValue(stage) })).toBeNull();
});

test("an option's name, cut in a narrow menu, shows in full on hover", async () => {
  renderMenu();
  await openField("Stage");
  expect(within(screen.getByRole("option", { name: "Series A" })).getByTitle("Series A")).toBeDefined();
});

test("an option list with its Color switch on shows each option's dot by its name", async () => {
  const api = fakeOptionListsApi([paletteList], { palette: [{ id: "gray", name: "Gray", position: 0, color: "#6b7280", extras: {} }] });
  api.userLists.push({ id: ids.stageList, title: "Stage", colored: true });
  vi.stubGlobal("fetch", api.fetch);
  renderMenu();
  await openField("Stage");

  const options = () => screen.getAllByRole("option").map((option) => option.querySelector("[data-slot=color-dot]") !== null);
  await waitFor(() => expect(options()).toEqual([false, true, true]));
  expect(within(screen.getByRole("option", { name: "Seed" })).getByTitle("Seed")).toBeDefined();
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
  expect(
    within(fieldList)
      .getByRole("option", { name: /^Remote/ })
      .getAttribute("aria-selected"),
  ).toBe("true");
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

test("Tab from Is / Is Not lands on a short list with no search, so the menu stays open; a list with a search keeps the search as its stop", async () => {
  renderMenu();
  await openField("Stage");
  const list = screen.getByRole("listbox", { name: "Stage" });
  expect(list.tabIndex).toBe(0);
  const is = within(condition()).getByRole("radio", { name: copy.lists.filter.is });
  is.focus();
  fireEvent.keyDown(is, { key: "Tab" });
  expect(screen.getByRole("dialog", { name: copy.lists.filter.title })).toBeDefined();
  cleanup();

  renderMenu([], manyFields);
  fireEvent.click(await screen.findByRole("button", { name: copy.lists.filter.title }));
  expect((await screen.findByRole("listbox", { name: copy.lists.filter.filterBy })).tabIndex).toBe(-1);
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

test("Back from a field picked from a search clears the search, so every field shows again", async () => {
  renderMenu([], manyFields);
  fireEvent.click(await screen.findByRole("button", { name: copy.lists.filter.title }));
  fireEvent.change(await screen.findByPlaceholderText(copy.common.search), { target: { value: "head" } });
  fireEvent.click(await screen.findByRole("option", { name: /^Headcount/ }));
  fireEvent.click(screen.getByRole("button", { name: copy.common.back }));

  expect(screen.getByPlaceholderText(copy.common.search)).toHaveProperty("value", "");
  const list = screen.getByRole("listbox", { name: copy.lists.filter.filterBy });
  expect(within(list).getAllByRole("option")).toHaveLength(manyFields.filter((field) => field.filter !== null).length);
});

test("on a touch screen as wide as a desktop the menu leaves the keyboard down: no search or box takes focus as it or a field opens", async () => {
  const media = window.matchMedia;
  window.matchMedia = (query) => (query === "(any-hover: hover)" ? { ...media(query), matches: false } : media(query));
  try {
    renderMenu([], manyFields);
    fireEvent.click(await screen.findByRole("button", { name: copy.lists.filter.title }));
    const search = await screen.findByPlaceholderText(copy.common.search);
    await waitFor(() => expect(screen.getByRole("dialog", { name: copy.lists.filter.title }).contains(document.activeElement)).toBe(true));
    expect(search).not.toBe(document.activeElement);

    fireEvent.click(screen.getByRole("option", { name: /^Headcount/ }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: copy.common.back }));
  } finally {
    window.matchMedia = media;
  }
});
