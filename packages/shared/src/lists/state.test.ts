import { expect, test } from "vitest";
import { applicationType } from "../entities/applications.js";
import { organizationType } from "../entities/organizations.js";
import { defaultListState, isSameSetting, listStateLimits, listStateReaders, parseListState, readListSetting } from "./state.js";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

test("the default state sorts by title ascending and holds nothing else", () => {
  expect(defaultListState(organizationType)).toEqual({
    search: "",
    filters: [],
    sort: { field: "name", direction: "asc" },
    group: null,
    viewType: "table",
    columns: null,
    hiddenColumns: [],
    hideEmpty: false,
    cardFields: null,
    calendarField: null,
    calendarMode: "month",
    showArchived: false,
  });
});

test("missing keys read as the type's defaults", () => {
  expect(parseListState({}, organizationType)).toEqual({ ok: true, value: defaultListState(organizationType) });
  expect(parseListState({ search: "acme" }, organizationType)).toEqual({
    ok: true,
    value: { ...defaultListState(organizationType), search: "acme" },
  });
});

test("a full state reads back as itself", () => {
  const state = {
    search: "acme",
    filters: [{ field: "kind", type: "options", ids: [uuid(1)] }],
    sort: { field: "location", direction: "desc" },
    group: "kind",
    viewType: "table",
    columns: ["kind"],
    hiddenColumns: [uuid(2), "~none"],
    hideEmpty: true,
    cardFields: ["location"],
    calendarField: "occurredAt",
    calendarMode: "week",
    showArchived: true,
  };
  expect(parseListState(state, organizationType)).toEqual({ ok: true, value: state });
});

test("a bad direction is refused", () => {
  expect(parseListState({ sort: { field: "name", direction: "up" } }, organizationType).ok).toBe(false);
  expect(listStateReaders.sort({ field: "name", direction: "up" }).ok).toBe(false);
});

test("a sort without a field or with extra keys is refused", () => {
  expect(listStateReaders.sort({ direction: "asc" }).ok).toBe(false);
  expect(listStateReaders.sort({ field: "", direction: "asc" }).ok).toBe(false);
  expect(listStateReaders.sort({ field: "name", direction: "asc", extra: 1 }).ok).toBe(false);
});

test("search must be text and is made storable", () => {
  expect(listStateReaders.search(3).ok).toBe(false);
  expect(listStateReaders.search(`a${String.fromCharCode(0)}b`)).toEqual({ ok: true, value: "ab" });
});

test("table, kanban and calendar are the view types; any other is refused", () => {
  expect(listStateReaders.viewType("table")).toEqual({ ok: true, value: "table" });
  expect(listStateReaders.viewType("kanban")).toEqual({ ok: true, value: "kanban" });
  expect(listStateReaders.viewType("calendar")).toEqual({ ok: true, value: "calendar" });
  expect(listStateReaders.viewType("timeline").ok).toBe(false);
  expect(parseListState({ viewType: "kanban", group: "stage" }, applicationType)).toEqual({
    ok: true,
    value: { ...defaultListState(applicationType), viewType: "kanban", group: "stage" },
  });
  expect(parseListState({ viewType: "calendar", calendarField: "followUp", calendarMode: "week" }, applicationType)).toEqual({
    ok: true,
    value: { ...defaultListState(applicationType), viewType: "calendar", calendarField: "followUp", calendarMode: "week" },
  });
});

test("calendarField takes a field key or null, and calendarMode takes day, week or month", () => {
  expect(listStateReaders.calendarField(null)).toEqual({ ok: true, value: null });
  expect(listStateReaders.calendarField("occurredAt")).toEqual({ ok: true, value: "occurredAt" });
  expect(listStateReaders.calendarField(4).ok).toBe(false);
  expect(listStateReaders.calendarField("").ok).toBe(false);
  expect(listStateReaders.calendarMode("day")).toEqual({ ok: true, value: "day" });
  expect(listStateReaders.calendarMode("week")).toEqual({ ok: true, value: "week" });
  expect(listStateReaders.calendarMode("month")).toEqual({ ok: true, value: "month" });
  expect(listStateReaders.calendarMode("list").ok).toBe(false);
});

test("group and columns take a field key or empty", () => {
  expect(listStateReaders.group(null)).toEqual({ ok: true, value: null });
  expect(listStateReaders.group(4).ok).toBe(false);
  expect(listStateReaders.columns(null)).toEqual({ ok: true, value: null });
  expect(listStateReaders.columns(["kind", 2]).ok).toBe(false);
});

const everyFilter = [
  { field: "a", type: "number", op: "lt", value: -1.5 },
  { field: "b", type: "number", op: "gt", value: 0 },
  { field: "c", type: "number", op: "eq", value: 2.25 },
  { field: "d", type: "number", op: "between", from: 9, to: 1 },
  { field: "e", type: "date", op: "before", date: "2024-02-29" },
  { field: "f", type: "date", op: "after", date: "2024-01-01" },
  { field: "g", type: "date", op: "between", from: "2024-12-31", to: "2024-01-01" },
  { field: "j", type: "number", op: "between", from: 0, to: null },
  { field: "k", type: "number", op: "between", from: null, to: -2 },
  { field: "l", type: "date", op: "between", from: "2024-02-29", to: null },
  { field: "m", type: "date", op: "between", from: null, to: "2024-01-31" },
  { field: "n", type: "date", op: "on", date: "2024-02-29" },
  { field: "o", type: "date", op: "on", date: { days: 0 } },
  { field: "p", type: "date", op: "before", date: { days: -7 } },
  { field: "q", type: "date", op: "after", date: { days: 9999 } },
  { field: "r", type: "date", op: "between", from: { days: -9999 }, to: { days: 0 } },
  { field: "s", type: "date", op: "between", from: "2024-01-01", to: { days: 14 } },
  { field: "t", type: "date", op: "between", from: null, to: { days: -1 } },
  { field: "h", type: "options", ids: [uuid(1), uuid(2)] },
  { field: "i", type: "checkbox", checked: false },
];

test("every complete filter reads back as itself, ends in reverse and one-ended ranges included", () => {
  expect(listStateReaders.filters(everyFilter)).toEqual({ ok: true, value: everyFilter });
  expect(listStateReaders.filters([])).toEqual({ ok: true, value: [] });
});

test.each([
  ["a between missing a key", { field: "a", type: "number", op: "between", from: 1 }],
  ["a between with neither end", { field: "a", type: "number", op: "between", from: null, to: null }],
  ["a between with an end given as text", { field: "a", type: "number", op: "between", from: "1", to: null }],
  ["a number given as text", { field: "a", type: "number", op: "eq", value: "5" }],
  ["a number that is not finite", { field: "a", type: "number", op: "gt", value: Number.POSITIVE_INFINITY }],
  ["an operator of another type", { field: "a", type: "number", op: "before", value: 1 }],
  ["a date that is no calendar day", { field: "a", type: "date", op: "before", date: "2024-02-30" }],
  ["a date with a time", { field: "a", type: "date", op: "after", date: "2024-02-01T10:00:00.000Z" }],
  ["a date between missing a key", { field: "a", type: "date", op: "between", to: "2024-02-01" }],
  ["a date between with neither end", { field: "a", type: "date", op: "between", from: null, to: null }],
  ["a date between with one end no calendar day", { field: "a", type: "date", op: "between", from: null, to: "2023-02-29" }],
  ["days that are not whole", { field: "a", type: "date", op: "before", date: { days: 1.5 } }],
  ["days over the limit", { field: "a", type: "date", op: "after", date: { days: 10000 } }],
  ["days under the limit", { field: "a", type: "date", op: "after", date: { days: -10000 } }],
  ["days given as text", { field: "a", type: "date", op: "on", date: { days: "7" } }],
  ["days that are not finite", { field: "a", type: "date", op: "on", date: { days: Number.NaN } }],
  ["days with a unit", { field: "a", type: "date", op: "before", date: { days: 7, unit: "week" } }],
  ["an empty day", { field: "a", type: "date", op: "on", date: {} }],
  ["days as a list", { field: "a", type: "date", op: "on", date: [7] }],
  ["a between with a bad relative end", { field: "a", type: "date", op: "between", from: { days: 1 }, to: { days: 0.5 } }],
  ["an on with a range", { field: "a", type: "date", op: "on", from: "2024-01-01", to: null }],
  ["a number operator on a date", { field: "a", type: "date", op: "eq", date: "2024-01-01" }],
  ["no options", { field: "a", type: "options", ids: [] }],
  ["an option id that is not a uuid", { field: "a", type: "options", ids: ["k-agency"] }],
  ["the same option twice", { field: "a", type: "options", ids: [uuid(1), uuid(1)] }],
  ["a checkbox that is not true or false", { field: "a", type: "checkbox", checked: "yes" }],
  ["an extra key", { field: "a", type: "checkbox", checked: true, op: "eq" }],
  ["an unknown type", { field: "a", type: "text", value: "x" }],
  ["no field", { type: "checkbox", checked: true }],
])("a filter with %s is refused", (_name, filter) => {
  expect(listStateReaders.filters([filter]).ok).toBe(false);
});

test("minus zero days read as zero days", () => {
  const read = listStateReaders.filters([{ field: "a", type: "date", op: "on", date: { days: -0 } }]);
  expect(read.ok && read.value[0]).toEqual({ field: "a", type: "date", op: "on", date: { days: 0 } });
});

test("filters must be a list with one filter per field", () => {
  expect(listStateReaders.filters({ field: "a", type: "checkbox", checked: true }).ok).toBe(false);
  expect(
    listStateReaders.filters([
      { field: "a", type: "number", op: "gt", value: 1 },
      { field: "a", type: "number", op: "lt", value: 5 },
    ]).ok,
  ).toBe(false);
});

test("the tolerant read drops an unreadable filter or column alone, and a second filter on one field", () => {
  const kind = { field: "kind", type: "options", ids: [uuid(1)] };
  const size = { field: "size", type: "number", op: "gt", value: 1 };
  expect(readListSetting("filters", [kind, { field: "x", type: "text" }, { ...kind, ids: [uuid(2)] }, size])).toEqual({ ok: true, value: [kind, size] });
  expect(readListSetting("columns", ["kind", 3, "", "location"])).toEqual({ ok: true, value: ["kind", "location"] });
});

test("hidden columns are a list of group keys, each once", () => {
  expect(listStateReaders.hiddenColumns([uuid(1), "checked", "~none"])).toEqual({ ok: true, value: [uuid(1), "checked", "~none"] });
  const refusals = [null, "checked", [uuid(1), 2], [""], [uuid(1), uuid(1)]].map((input) => listStateReaders.hiddenColumns(input));
  expect(refusals.map((read) => read.ok)).toEqual([false, false, false, false, false]);
  expect(new Set(refusals.map((read) => (read.ok ? "" : read.message))).size).toBe(3);
  expect(readListSetting("hiddenColumns", [uuid(1), 3, uuid(1), "checked"])).toEqual({ ok: true, value: [uuid(1), "checked"] });
});

test("hide empty is on or off", () => {
  expect(listStateReaders.hideEmpty(true)).toEqual({ ok: true, value: true });
  expect(listStateReaders.hideEmpty(false)).toEqual({ ok: true, value: false });
  expect(listStateReaders.hideEmpty("true").ok).toBe(false);
  expect(listStateReaders.hideEmpty(null).ok).toBe(false);
});

test("show archived is on or off", () => {
  expect(listStateReaders.showArchived(true)).toEqual({ ok: true, value: true });
  expect(listStateReaders.showArchived(false)).toEqual({ ok: true, value: false });
  expect(listStateReaders.showArchived("true").ok).toBe(false);
  expect(listStateReaders.showArchived(null).ok).toBe(false);
});

test("card fields take field keys, each once, or empty for the default set", () => {
  expect(listStateReaders.cardFields(null)).toEqual({ ok: true, value: null });
  expect(listStateReaders.cardFields([])).toEqual({ ok: true, value: [] });
  expect(listStateReaders.cardFields(["role", 2]).ok).toBe(false);
  expect(listStateReaders.cardFields(["role", "role"]).ok).toBe(false);
  expect(readListSetting("cardFields", ["role", "", "role", "source"])).toEqual({ ok: true, value: ["role", "source"] });
});

test("each list setting refuses with its own words", () => {
  const words = (["columns", "hiddenColumns", "hideEmpty", "cardFields", "calendarField", "calendarMode", "showArchived"] as const).map((key) => {
    const read = listStateReaders[key](4);
    return read.ok ? "" : read.message;
  });
  expect(new Set(words).size).toBe(7);
});

test("a key list that is not a list and one with an entry that is not a key refuse with different words", () => {
  for (const key of ["columns", "hiddenColumns", "cardFields"] as const) {
    const words = [listStateReaders[key]("x"), listStateReaders[key]([2])].map((read) => (read.ok ? "" : read.message));
    expect(new Set(words).size).toBe(2);
  }
});

test("a column is listed once", () => {
  expect(listStateReaders.columns(["kind", "kind"]).ok).toBe(false);
  expect(readListSetting("columns", ["kind", "location", "kind"])).toEqual({ ok: true, value: ["kind", "location"] });
});

test("a search, the filters and the columns are bounded, whether read strictly or tolerantly", () => {
  const checkboxes = (count: number) => Array.from({ length: count }, (_, n) => ({ field: `f${n}`, type: "checkbox", checked: true }));
  const keys = (count: number) => Array.from({ length: count }, (_, n) => `f${n}`);
  const { search, filters, columns, hiddenColumns, cardFields } = listStateLimits;
  for (const read of [(key: "search" | "filters" | "columns" | "hiddenColumns" | "cardFields", input: unknown) => listStateReaders[key](input), readListSetting]) {
    expect(read("hiddenColumns", keys(hiddenColumns)).ok).toBe(true);
    expect(read("hiddenColumns", keys(hiddenColumns + 1)).ok).toBe(false);
    expect(read("cardFields", keys(cardFields)).ok).toBe(true);
    expect(read("cardFields", keys(cardFields + 1)).ok).toBe(false);
    expect(read("search", "a".repeat(search)).ok).toBe(true);
    expect(read("search", "a".repeat(search + 1)).ok).toBe(false);
    expect(read("filters", checkboxes(filters)).ok).toBe(true);
    expect(read("filters", checkboxes(filters + 1)).ok).toBe(false);
    expect(read("columns", keys(columns)).ok).toBe(true);
    expect(read("columns", keys(columns + 1)).ok).toBe(false);
  }
});

test("the tolerant read refuses what is no list at all, and reads other settings as the strict one does", () => {
  expect(readListSetting("filters", "x").ok).toBe(false);
  expect(readListSetting("columns", "kind").ok).toBe(false);
  expect(readListSetting("columns", null)).toEqual({ ok: true, value: null });
  expect(readListSetting("sort", { field: "name", direction: "up" }).ok).toBe(false);
});

test("a state that is not an object, or names an unknown key, is refused", () => {
  expect(parseListState("x", organizationType).ok).toBe(false);
  expect(parseListState({ page: 2 }, organizationType).ok).toBe(false);
});

test("settings match by value, not by object", () => {
  expect(isSameSetting({ field: "name", direction: "asc" }, { direction: "asc", field: "name" })).toBe(true);
  expect(isSameSetting(["kind", "location"], ["kind", "location"])).toBe(true);
  expect(isSameSetting(null, null)).toBe(true);
  expect(isSameSetting({ field: "name", direction: "asc" }, { field: "name", direction: "desc" })).toBe(false);
  expect(isSameSetting(["kind"], ["kind", "location"])).toBe(false);
  expect(isSameSetting(["kind"], { 0: "kind" })).toBe(false);
  expect(isSameSetting([], null)).toBe(false);
  expect(isSameSetting({ a: undefined }, { b: undefined })).toBe(false);
});

test("a type can open its list on another order: Applications on Relevance", () => {
  expect(defaultListState(applicationType).sort).toEqual({ field: "relevance", direction: "asc" });
});
