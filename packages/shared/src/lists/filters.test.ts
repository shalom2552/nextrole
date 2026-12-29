import { afterEach, describe, expect, test, vi } from "vitest";
import { interactionType } from "../entities/interactions.js";
import { organizationType } from "../entities/organizations.js";
import { type CustomFieldDefinition, type CustomFieldSettings, resolveEntityType } from "../fields/custom-fields.js";
import type { EntityRecord } from "../fields/entity-values.js";
import type { Option } from "../option-lists/definition.js";
import { applyListState, resolveListState } from "./apply.js";
import { listFieldsOf } from "./fields.js";
import { dayOf, type FilterOf, type ListFilter, localDay, readFilter, resolveFilterDay } from "./filters.js";
import { type ListContext, linkedRecordsOf, withChosen } from "./kinds.js";
import { defaultListState, type ListState } from "./state.js";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [employer, agency, staffing, health, fin, ai, gone] = [1, 2, 3, 11, 12, 13, 99].map(uuid) as [string, string, string, string, string, string, string];

const custom = (id: string, settings: CustomFieldSettings): CustomFieldDefinition => ({
  id,
  entityType: "organizations",
  label: id,
  position: 0,
  showInTable: false,
  showOnCards: false,
  showOnCalendar: false,
  ...settings,
});
const definitions = [
  custom("score", { kind: "number", min: null, max: null }),
  custom("founded", { kind: "date", time: false }),
  custom("met", { kind: "date", time: true }),
  custom("sectors", { kind: "list", list: "sectors", several: true }),
  custom("remote", { kind: "checkbox" }),
  custom("nickname", { kind: "text" }),
  custom("contact", { kind: "relation", target: "contacts", several: false }),
  custom("people", { kind: "relation", target: "contacts", several: true }),
];
const fieldsWith = (list: CustomFieldDefinition[]) => listFieldsOf(resolveEntityType(organizationType, list));
const fields = fieldsWith(definitions);

const option = (id: string, name: string, position: number): Option => ({ id, name, position, color: "gray", extras: {} });
const lists: Record<string, Option[]> = {
  "organization-kinds": [option(agency, "Agency", 1), option(employer, "Employer", 0), option(staffing, "Staffing", 2)],
  sectors: [option(health, "Healthcare", 0), option(fin, "Fintech", 1), option(ai, "AI", 2)],
};
const context: ListContext = { options: (list) => lists[list] ?? [], linked: () => [] };
const contextOf = (records: readonly EntityRecord[]): ListContext => ({ ...context, linked: linkedRecordsOf(records) });

let next = 0;
function record(name: string, values: Record<string, unknown> = {}): EntityRecord {
  next += 1;
  return { id: `id-${String(next).padStart(3, "0")}`, createdAt: "", updatedAt: "", archivedAt: null, values: { name, ...values } };
}

const state = (filters: ListFilter[], patch: Partial<ListState> = {}): ListState => ({ ...defaultListState(organizationType), filters, ...patch });
const today = "2024-02-01";
const matchedOn = (day: string, records: readonly EntityRecord[], ...filters: ListFilter[]) =>
  applyListState(records, state(filters), fields, contextOf(records), day).records.map((found) => found.values.name);
const matched = (records: readonly EntityRecord[], ...filters: ListFilter[]) => matchedOn(today, records, ...filters);

afterEach(() => {
  vi.unstubAllEnvs();
});

const scores = [record("Five", { score: 5 }), record("Ten", { score: 10 }), record("Fifteen", { score: 15 }), record("None")];

test("a number filter compares by less than, more than and equals, each excluding the bound", () => {
  expect(matched(scores, { field: "score", type: "number", op: "lt", value: 10 })).toEqual(["Five"]);
  expect(matched(scores, { field: "score", type: "number", op: "gt", value: 10 })).toEqual(["Fifteen"]);
  expect(matched(scores, { field: "score", type: "number", op: "eq", value: 10 })).toEqual(["Ten"]);
});

test("a number between includes both ends, and reads ends given in reverse in order", () => {
  expect(matched(scores, { field: "score", type: "number", op: "between", from: 5, to: 10 })).toEqual(["Five", "Ten"]);
  expect(matched(scores, { field: "score", type: "number", op: "between", from: 10, to: 5 })).toEqual(["Five", "Ten"]);
  expect(matched(scores, { field: "score", type: "number", op: "between", from: 10, to: 10 })).toEqual(["Ten"]);
});

test("a between with one end is at least or at most, the end included", () => {
  expect(matched(scores, { field: "score", type: "number", op: "between", from: 10, to: null })).toEqual(["Fifteen", "Ten"]);
  expect(matched(scores, { field: "score", type: "number", op: "between", from: null, to: 10 })).toEqual(["Five", "Ten"]);
  expect(matched(scores, { field: "score", type: "number", op: "between", from: 15.0001, to: null })).toEqual([]);
  expect(matched(scores, { field: "score", type: "number", op: "between", from: null, to: 4.9999 })).toEqual([]);
});

test("zero and negative bounds compare as numbers, with -0 equal to 0", () => {
  const records = [record("Minus two", { score: -2 }), record("Zero", { score: 0 }), record("Minus zero", { score: -0 }), record("Two", { score: 2 })];
  expect(matched(records, { field: "score", type: "number", op: "lt", value: 0 })).toEqual(["Minus two"]);
  expect(matched(records, { field: "score", type: "number", op: "gt", value: 0 })).toEqual(["Two"]);
  expect(matched(records, { field: "score", type: "number", op: "gt", value: -2 })).toEqual(["Minus zero", "Two", "Zero"]);
  expect(matched(records, { field: "score", type: "number", op: "lt", value: -0 })).toEqual(["Minus two"]);
  expect(matched(records, { field: "score", type: "number", op: "eq", value: 0 })).toEqual(["Minus zero", "Zero"]);
  expect(matched(records, { field: "score", type: "number", op: "between", from: null, to: -0 })).toEqual(["Minus two", "Minus zero", "Zero"]);
});

test("equals on a decimal matches the number typed, exactly", () => {
  const records = [record("Typed", { score: 2.5 }), record("Long", { score: 2.4999 }), record("Negative", { score: -0.3 })];
  expect(matched(records, { field: "score", type: "number", op: "eq", value: Number("2.50") })).toEqual(["Typed"]);
  expect(matched(records, { field: "score", type: "number", op: "eq", value: Number("-0.3") })).toEqual(["Negative"]);
  expect(matched(records, { field: "score", type: "number", op: "between", from: 2.4999, to: 2.5 })).toEqual(["Long", "Typed"]);
});

const days = [record("Jan 31", { founded: "2024-01-31" }), record("Feb 1", { founded: "2024-02-01" }), record("Feb 2", { founded: "2024-02-02" }), record("None")];

test("before and after leave out the day itself", () => {
  expect(matched(days, { field: "founded", type: "date", op: "before", date: "2024-02-01" })).toEqual(["Jan 31"]);
  expect(matched(days, { field: "founded", type: "date", op: "after", date: "2024-02-01" })).toEqual(["Feb 2"]);
});

test("a date between includes both days, and reads days given in reverse in order", () => {
  expect(matched(days, { field: "founded", type: "date", op: "between", from: "2024-01-31", to: "2024-02-01" })).toEqual(["Feb 1", "Jan 31"]);
  expect(matched(days, { field: "founded", type: "date", op: "between", from: "2024-02-01", to: "2024-01-31" })).toEqual(["Feb 1", "Jan 31"]);
  expect(matched(days, { field: "founded", type: "date", op: "between", from: "2024-02-02", to: "2024-02-02" })).toEqual(["Feb 2"]);
});

test("a date between with one end is on or after, or on or before, that day", () => {
  expect(matched(days, { field: "founded", type: "date", op: "between", from: "2024-02-01", to: null })).toEqual(["Feb 1", "Feb 2"]);
  expect(matched(days, { field: "founded", type: "date", op: "between", from: null, to: "2024-02-01" })).toEqual(["Feb 1", "Jan 31"]);
  expect(matched(days, { field: "founded", type: "date", op: "between", from: "2024-02-03", to: null })).toEqual([]);
  expect(matched(days, { field: "founded", type: "date", op: "between", from: null, to: "2024-01-30" })).toEqual([]);
});

test("a leap day and a month's end bound a filter as any other day", () => {
  const ends = [record("Feb 28", { founded: "2024-02-28" }), record("Leap day", { founded: "2024-02-29" }), record("Mar 1", { founded: "2024-03-01" })];
  expect(matched(ends, { field: "founded", type: "date", op: "after", date: "2024-02-28" })).toEqual(["Leap day", "Mar 1"]);
  expect(matched(ends, { field: "founded", type: "date", op: "before", date: "2024-02-29" })).toEqual(["Feb 28"]);
  expect(matched(ends, { field: "founded", type: "date", op: "between", from: "2024-02-29", to: "2024-02-29" })).toEqual(["Leap day"]);
  expect(matched(ends, { field: "founded", type: "date", op: "between", from: null, to: "2024-02-29" })).toEqual(["Feb 28", "Leap day"]);
  const yearEnd = [record("Dec 31", { founded: "2023-12-31" }), record("Jan 1", { founded: "2024-01-01" })];
  expect(matched(yearEnd, { field: "founded", type: "date", op: "before", date: "2024-01-01" })).toEqual(["Dec 31"]);
  expect(matched(yearEnd, { field: "founded", type: "date", op: "between", from: "2023-12-31", to: null })).toEqual(["Dec 31", "Jan 1"]);
});

test("a one-ended date between reads an instant by its local day", () => {
  const records = [record("Late call", { met: "2024-03-10T03:30:00.000Z" })];
  vi.stubEnv("TZ", "America/New_York");
  expect(matched(records, { field: "met", type: "date", op: "between", from: null, to: "2024-03-09" })).toEqual(["Late call"]);
  expect(matched(records, { field: "met", type: "date", op: "between", from: "2024-03-10", to: null })).toEqual([]);
  vi.stubEnv("TZ", "Pacific/Kiritimati");
  expect(matched(records, { field: "met", type: "date", op: "between", from: "2024-03-10", to: null })).toEqual(["Late call"]);
});

test("a date and time is compared by the day it falls on where the list is read", () => {
  const records = [record("Late call", { met: "2024-03-10T03:30:00.000Z" })];
  const onMarch = (day: string) => matched(records, { field: "met", type: "date", op: "between", from: day, to: day });
  vi.stubEnv("TZ", "America/New_York");
  expect(onMarch("2024-03-09")).toEqual(["Late call"]);
  expect(onMarch("2024-03-10")).toEqual([]);
  expect(matched(records, { field: "met", type: "date", op: "after", date: "2024-03-09" })).toEqual([]);
  expect(matched(records, { field: "met", type: "date", op: "before", date: "2024-03-10" })).toEqual(["Late call"]);
  vi.stubEnv("TZ", "Asia/Tokyo");
  expect(onMarch("2024-03-09")).toEqual([]);
  expect(onMarch("2024-03-10")).toEqual(["Late call"]);
});

test("a date without a time is the same day in every zone", () => {
  vi.stubEnv("TZ", "Pacific/Honolulu");
  expect(matched(days, { field: "founded", type: "date", op: "between", from: "2024-02-01", to: "2024-02-01" })).toEqual(["Feb 1"]);
  vi.stubEnv("TZ", "Pacific/Kiritimati");
  expect(matched(days, { field: "founded", type: "date", op: "between", from: "2024-02-01", to: "2024-02-01" })).toEqual(["Feb 1"]);
});

test("a filter day is a day as it is, or days from today counted on the calendar", () => {
  expect(resolveFilterDay("2024-02-29", "2030-06-15")).toBe("2024-02-29");
  expect(resolveFilterDay({ days: 0 }, "2024-02-29")).toBe("2024-02-29");
  expect(resolveFilterDay({ days: 1 }, "2024-01-31")).toBe("2024-02-01");
  expect(resolveFilterDay({ days: -1 }, "2024-03-01")).toBe("2024-02-29");
  expect(resolveFilterDay({ days: -1 }, "2023-03-01")).toBe("2023-02-28");
  expect(resolveFilterDay({ days: 1 }, "2024-02-28")).toBe("2024-02-29");
  expect(resolveFilterDay({ days: 1 }, "2023-12-31")).toBe("2024-01-01");
  expect(resolveFilterDay({ days: -1 }, "2024-01-01")).toBe("2023-12-31");
  expect(resolveFilterDay({ days: 366 }, "2024-01-01")).toBe("2025-01-01");
  expect(resolveFilterDay({ days: -9999 }, "2024-02-01")).toBe("1996-09-16");
  expect(resolveFilterDay({ days: 1 }, "0050-01-01")).toBe("0050-01-02");
  expect(resolveFilterDay({ days: -1 }, "0100-01-01")).toBe("0099-12-31");
});

test.each(["America/New_York", "Australia/Lord_Howe", "Europe/London"])("days from today count whole days across a clock change in %s", (zone) => {
  vi.stubEnv("TZ", zone);
  expect(resolveFilterDay({ days: 1 }, "2024-04-06")).toBe("2024-04-07");
  expect(resolveFilterDay({ days: 1 }, "2024-10-05")).toBe("2024-10-06");
  expect(resolveFilterDay({ days: 1 }, "2024-03-09")).toBe("2024-03-10");
  expect(resolveFilterDay({ days: 1 }, "2024-03-10")).toBe("2024-03-11");
  expect(resolveFilterDay({ days: -1 }, "2024-03-31")).toBe("2024-03-30");
  expect(resolveFilterDay({ days: 7 }, "2024-10-27")).toBe("2024-11-03");
});

test("today is the calendar day where the list is read, up to its last millisecond", () => {
  vi.stubEnv("TZ", "America/New_York");
  expect(dayOf(new Date("2024-03-10T04:59:59.999Z"))).toBe("2024-03-09");
  expect(dayOf(new Date("2024-03-10T05:00:00.000Z"))).toBe("2024-03-10");
  vi.stubEnv("TZ", "Asia/Tokyo");
  expect(dayOf(new Date("2024-03-09T14:59:59.999Z"))).toBe("2024-03-09");
  expect(dayOf(new Date("2024-03-09T15:00:00.000Z"))).toBe("2024-03-10");
  expect(dayOf(new Date("0999-12-31T12:00:00.000Z"))).toBe("0999-12-31");
});

test("given a time zone, today and an instant's day are read in that zone, whatever the zone the code runs in", () => {
  vi.stubEnv("TZ", "Asia/Tokyo");
  expect(dayOf(new Date("2024-03-10T04:59:59.999Z"), "America/New_York")).toBe("2024-03-09");
  expect(dayOf(new Date("2024-03-10T05:00:00.000Z"), "America/New_York")).toBe("2024-03-10");
  expect(dayOf(new Date("0999-12-31T12:00:00.000Z"), "UTC")).toBe("0999-12-31");
  expect(localDay("2024-03-10T03:30:00.000Z", "America/New_York")).toBe("2024-03-09");
  expect(localDay("2024-03-10T03:30:00.000Z", "Asia/Tokyo")).toBe("2024-03-10");
  expect(localDay("2024-03-10", "Pacific/Honolulu")).toBe("2024-03-10");
  expect(localDay("not a date", "UTC")).toBeNull();
});

test("a date filter reads an instant by its day in the list's time zone, not the zone the code runs in", () => {
  const records = [record("Late call", { met: "2024-03-10T03:30:00.000Z" })];
  const today: ListFilter = { field: "met", type: "date", op: "on", date: { days: 0 } };
  const onIn = (day: string, timeZone: string) => applyListState(records, state([today]), fields, { ...contextOf(records), timeZone }, day).records.map((found) => found.values.name);
  vi.stubEnv("TZ", "Asia/Tokyo");
  expect(onIn("2024-03-09", "America/New_York")).toEqual(["Late call"]);
  expect(onIn("2024-03-10", "America/New_York")).toEqual([]);
  vi.stubEnv("TZ", "America/New_York");
  expect(onIn("2024-03-10", "Asia/Tokyo")).toEqual(["Late call"]);
  expect(onIn("2024-03-09", "Asia/Tokyo")).toEqual([]);
});

const around = [
  record("Week ago", { founded: "2024-01-25" }),
  record("Yesterday", { founded: "2024-01-31" }),
  record("Today", { founded: "2024-02-01" }),
  record("Tomorrow", { founded: "2024-02-02" }),
  record("Fortnight", { founded: "2024-02-15" }),
  record("None"),
];

test("on matches the one day, fixed or relative", () => {
  expect(matched(around, { field: "founded", type: "date", op: "on", date: "2024-01-31" })).toEqual(["Yesterday"]);
  expect(matched(around, { field: "founded", type: "date", op: "on", date: { days: 0 } })).toEqual(["Today"]);
  expect(matched(around, { field: "founded", type: "date", op: "on", date: { days: 1 } })).toEqual(["Tomorrow"]);
});

test("before and after days from today leave out that day", () => {
  expect(matched(around, { field: "founded", type: "date", op: "before", date: { days: 0 } })).toEqual(["Week ago", "Yesterday"]);
  expect(matched(around, { field: "founded", type: "date", op: "before", date: { days: -7 } })).toEqual([]);
  expect(matched(around, { field: "founded", type: "date", op: "after", date: { days: 0 } })).toEqual(["Fortnight", "Tomorrow"]);
});

test("a between of days from today includes both ends, in either order, and mixes with a fixed day", () => {
  const pastWeek = (from: number, to: number) => matched(around, { field: "founded", type: "date", op: "between", from: { days: from }, to: { days: to } });
  expect(pastWeek(-7, 0)).toEqual(["Today", "Week ago", "Yesterday"]);
  expect(pastWeek(0, -7)).toEqual(["Today", "Week ago", "Yesterday"]);
  expect(pastWeek(0, 14)).toEqual(["Fortnight", "Today", "Tomorrow"]);
  expect(matched(around, { field: "founded", type: "date", op: "between", from: "2024-02-02", to: { days: -1 } })).toEqual(["Today", "Tomorrow", "Yesterday"]);
  expect(matched(around, { field: "founded", type: "date", op: "between", from: { days: 1 }, to: null })).toEqual(["Fortnight", "Tomorrow"]);
  expect(matched(around, { field: "founded", type: "date", op: "between", from: null, to: { days: -1 } })).toEqual(["Week ago", "Yesterday"]);
});

test("days from today on a date and time compare the day it falls on where the list is read", () => {
  const records = [record("Late call", { met: "2024-03-10T03:30:00.000Z" })];
  const onToday = (day: string) => matchedOn(day, records, { field: "met", type: "date", op: "on", date: { days: 0 } });
  vi.stubEnv("TZ", "America/New_York");
  expect(onToday("2024-03-09")).toEqual(["Late call"]);
  expect(onToday("2024-03-10")).toEqual([]);
  vi.stubEnv("TZ", "Asia/Tokyo");
  expect(onToday("2024-03-09")).toEqual([]);
  expect(onToday("2024-03-10")).toEqual(["Late call"]);
});

test("the same relative filter matches other rows on another day, and a fixed one the same rows", () => {
  const pastWeek: ListFilter = { field: "founded", type: "date", op: "between", from: { days: -7 }, to: { days: 0 } };
  expect(matchedOn("2024-02-01", around, pastWeek)).toEqual(["Today", "Week ago", "Yesterday"]);
  expect(matchedOn("2024-02-15", around, pastWeek)).toEqual(["Fortnight"]);
  const fixed: ListFilter = { field: "founded", type: "date", op: "between", from: "2024-01-25", to: "2024-02-01" };
  expect(matchedOn("2024-02-01", around, fixed)).toEqual(matchedOn("2031-07-04", around, fixed));
});

test("a single select matches any of the chosen options", () => {
  const records = [record("Acme", { kind: employer }), record("Globex", { kind: agency }), record("Initech", { kind: staffing }), record("None")];
  expect(matched(records, { field: "kind", type: "options", ids: [employer, staffing] })).toEqual(["Acme", "Initech"]);
});

test("a multi select matches when it holds any of the chosen options", () => {
  const records = [record("Both", { sectors: [health, fin] }), record("Health", { sectors: [health] }), record("AI", { sectors: [ai] }), record("None", { sectors: [] })];
  expect(matched(records, { field: "sectors", type: "options", ids: [fin, ai] })).toEqual(["AI", "Both"]);
  expect(matched(records, { field: "sectors", type: "options", ids: [health] })).toEqual(["Both", "Health"]);
});

test("a list filter's Is Not keeps records holding none of the chosen options, those with none included", () => {
  const records = [record("Both", { sectors: [health, fin] }), record("Health", { sectors: [health] }), record("AI", { sectors: [ai] }), record("None", { sectors: [] }), record("Missing")];
  expect(matched(records, { field: "sectors", type: "options", ids: [health], not: true })).toEqual(["AI", "Missing", "None"]);
});

test("a list filter's No <Field> matches the records with no option, alone or with options, and Is Not of it those with one", () => {
  const records = [record("Acme", { kind: employer }), record("Globex", { kind: agency }), record("None", { kind: null }), record("Missing")];
  expect(matched(records, { field: "kind", type: "options", ids: [], empty: true })).toEqual(["Missing", "None"]);
  expect(matched(records, { field: "kind", type: "options", ids: [agency], empty: true })).toEqual(["Globex", "Missing", "None"]);
  expect(matched(records, { field: "kind", type: "options", ids: [], empty: true, not: true })).toEqual(["Acme", "Globex"]);
  expect(matched(records, { field: "kind", type: "options", ids: [agency], empty: true, not: true })).toEqual(["Acme"]);
});

describe("a relation filter", () => {
  const [dana, eli, ava] = [801, 802, 803].map(uuid) as [string, string, string];
  const named: Record<string, string> = { [dana]: "Dana", [eli]: "Eli", [ava]: "Ava" };
  const linked = (name: string, people: string[], contact: string | null = null): EntityRecord => ({
    ...record(name, { people, contact }),
    related: Object.fromEntries([...people, ...(contact ? [contact] : [])].map((id) => [id, { id, title: named[id] ?? "", oneLine: named[id] ?? "", archived: false }])),
  });
  const records = [linked("Both", [dana, eli], dana), linked("Dana", [dana]), linked("Ava", [ava], ava), linked("None", [])];

  test.each<[string, Omit<FilterOf<"options">, "field" | "type">, string[]]>([
    ["Is any of the chosen", { ids: [eli, ava] }, ["Ava", "Both"]],
    ["Is Not any of the chosen", { ids: [dana], not: true }, ["Ava", "None"]],
    ["Is empty", { ids: [], empty: true }, ["None"]],
    ["Is Not empty", { ids: [], empty: true, not: true }, ["Ava", "Both", "Dana"]],
    ["Is one of them or empty", { ids: [ava], empty: true }, ["Ava", "None"]],
    ["Is Not one of them nor empty", { ids: [ava], empty: true, not: true }, ["Both", "Dana"]],
  ])("on several links: %s", (_name, condition, names) => {
    expect(matched(records, { field: "people", type: "options", ...condition })).toEqual(names);
  });

  test("on a single link matches its one record", () => {
    expect(matched(records, { field: "contact", type: "options", ids: [dana] })).toEqual(["Both"]);
    expect(matched(records, { field: "contact", type: "options", ids: [], empty: true })).toEqual(["Dana", "None"]);
  });

  test("offers the records the list links to through the field, A to Z, each once", () => {
    const field = fields.find((candidate) => candidate.key === "people");
    expect(field?.filter).toBe("options");
    expect(field?.options?.(contextOf(records)).map((choice) => choice.name)).toEqual(["Ava", "Dana", "Eli"]);
  });

  test("resolve drops a record no row links to any more, and the filter once none are left, but keeps No <Field>", () => {
    const filters: ListFilter[] = [
      { field: "people", type: "options", ids: [eli, dana] },
      { field: "contact", type: "options", ids: [ava] },
    ];
    const held = state(filters);
    const left = [linked("Dana", [dana]), linked("None", [])];
    expect(resolveListState(held, fields, contextOf(left), today).filters).toEqual([{ field: "people", type: "options", ids: [dana] }]);
    expect(held.filters).toEqual(filters);
    expect(resolveListState(state([{ field: "contact", type: "options", ids: [ava], empty: true }]), fields, contextOf(left), today).filters).toEqual([
      { field: "contact", type: "options", ids: [], empty: true },
    ]);
    expect(resolveListState(held, fields, contextOf(records), today).filters).toEqual(filters);
  });

  test("a chosen record that still exists but no row links to stays chosen, named and checked, and the list shows nothing", () => {
    const left = [linked("Dana", [dana]), linked("None", [])];
    const filters: ListFilter[] = [{ field: "contact", type: "options", ids: [ava] }];
    const kept = withChosen(contextOf(left), new Map([["contact", { kept: [{ id: ava, name: "Ava" }], pending: [] }]]));
    expect(resolveListState(state(filters), fields, kept, today).filters).toEqual(filters);
    expect(
      fields
        .find((field) => field.key === "contact")
        ?.options?.(kept)
        .map((choice) => choice.name),
    ).toEqual(["Ava"]);
    expect(applyListState(left, state(filters), fields, kept, today).records).toEqual([]);
  });

  test("a chosen record not yet known to exist or be gone stays chosen while its read is pending, and drops once it is not", () => {
    const left = [linked("Dana", [dana])];
    const filters: ListFilter[] = [{ field: "people", type: "options", ids: [dana, ava] }];
    const pending = withChosen(contextOf(left), new Map([["people", { kept: [], pending: [ava] }]]));
    expect(resolveListState(state(filters), fields, pending, today).filters).toEqual(filters);
    expect(
      fields
        .find((field) => field.key === "people")
        ?.options?.(pending)
        .map((choice) => choice.name),
    ).toEqual(["Dana"]);
    expect(resolveListState(state(filters), fields, contextOf(left), today).filters).toEqual([{ field: "people", type: "options", ids: [dana] }]);
  });

  test("with nothing chosen outside the links the context is the same one", () => {
    const plain = contextOf(records);
    expect(withChosen(plain, new Map())).toBe(plain);
  });
});

test("a record holding only ids with no linked record reads as having none, in the No <Field> filter as in its band", () => {
  const [dana, gone] = [801, 899].map(uuid) as [string, string];
  const dangling: EntityRecord = { ...record("Dangling", { people: [gone] }), related: {} };
  const rows = [{ ...record("Dana", { people: [dana] }), related: { [dana]: { id: dana, title: "Dana", oneLine: "Dana", archived: false } } }, dangling];
  expect(matched(rows, { field: "people", type: "options", ids: [], empty: true })).toEqual(["Dangling"]);
  expect(matched(rows, { field: "people", type: "options", ids: [], empty: true, not: true })).toEqual(["Dana"]);
  const bands = applyListState(rows, state([], { group: "people" }), fields, contextOf(rows), today).groups;
  expect(bands.map((band) => [band.key, band.rows.map((row) => row.values.name)])).toEqual([
    [dana, ["Dana"]],
    [null, ["Dangling"]],
  ]);
});

test("Interactions filtered by an Organization keep only those linked to it, not those on its Applications", () => {
  const [acme, backend] = [811, 812].map(uuid) as [string, string];
  const interactions = listFieldsOf(resolveEntityType(interactionType, []));
  const related = { [acme]: { id: acme, title: "Acme", oneLine: "Acme", archived: false }, [backend]: { id: backend, title: "Acme", oneLine: "Acme · Backend", archived: false } };
  const rows: EntityRecord[] = [
    { id: uuid(821), createdAt: "", updatedAt: "", archivedAt: null, values: { occurredAt: "2024-01-02T09:00:00.000Z", organizations: [acme], applications: [], contacts: [] }, related },
    { id: uuid(822), createdAt: "", updatedAt: "", archivedAt: null, values: { occurredAt: "2024-01-01T09:00:00.000Z", organizations: [], applications: [backend], contacts: [] }, related },
  ];
  const filters: ListFilter[] = [{ field: "organizations", type: "options", ids: [acme] }];
  const shown = applyListState(rows, { ...defaultListState(interactionType), filters }, interactions, contextOf(rows), today).records;
  expect(shown.map((found) => found.id)).toEqual([uuid(821)]);
});

test("a list filter saved before Is Not and No <Field> reads unchanged", () => {
  const old = { field: "kind", type: "options", ids: [employer] };
  expect(readFilter(JSON.parse(JSON.stringify(old)))).toEqual(old);
  expect(Object.keys(readFilter(old) ?? {})).toEqual(["field", "type", "ids"]);
});

test.each<[string, unknown]>([
  ["Is Not written as false", { field: "kind", type: "options", ids: [employer], not: false }],
  ["No <Field> written as false", { field: "kind", type: "options", ids: [employer], empty: false }],
  ["no options and no No <Field>", { field: "kind", type: "options", ids: [], not: true }],
  ["an unknown setting", { field: "kind", type: "options", ids: [employer], op: "none" }],
])("a list filter with %s is refused", (_name, input) => {
  expect(readFilter(input)).toBeNull();
});

test("a checkbox filter matches checked boxes, or boxes not checked including those never set", () => {
  const records = [record("On", { remote: true }), record("Off", { remote: false }), record("Unset")];
  expect(matched(records, { field: "remote", type: "checkbox", checked: true })).toEqual(["On"]);
  expect(matched(records, { field: "remote", type: "checkbox", checked: false })).toEqual(["Off", "Unset"]);
});

test.each<[string, ListFilter, unknown[]]>([
  ["less than", { field: "score", type: "number", op: "lt", value: 100 }, [null, "5", Number.NaN]],
  ["more than", { field: "score", type: "number", op: "gt", value: -100 }, [null, "5"]],
  ["equals", { field: "score", type: "number", op: "eq", value: 0 }, [null, "0", false]],
  ["number between", { field: "score", type: "number", op: "between", from: -100, to: 100 }, [null, ""]],
  ["at least", { field: "score", type: "number", op: "between", from: -100, to: null }, [null, "", Number.NaN]],
  ["at most", { field: "score", type: "number", op: "between", from: null, to: 100 }, [null, "", false]],
  ["before", { field: "founded", type: "date", op: "before", date: "9999-12-31" }, [null, "", "not a date"]],
  ["after", { field: "founded", type: "date", op: "after", date: "0001-01-01" }, [null, ""]],
  ["on", { field: "founded", type: "date", op: "on", date: { days: 0 } }, [null, "", "not a date"]],
  ["days between", { field: "founded", type: "date", op: "between", from: { days: -9999 }, to: { days: 9999 } }, [null, "", "not a date"]],
  ["date between", { field: "founded", type: "date", op: "between", from: "0001-01-01", to: "9999-12-31" }, [null, ""]],
  ["on or after", { field: "founded", type: "date", op: "between", from: "0001-01-01", to: null }, [null, "", "not a date"]],
  ["on or before", { field: "founded", type: "date", op: "between", from: null, to: "9999-12-31" }, [null, ""]],
  ["any of", { field: "sectors", type: "options", ids: [health, fin, ai] }, [null, [], ""]],
])("%s never matches an empty or unreadable value", (_name, filter, empties) => {
  const records = [record("Missing"), ...empties.map((value, index) => record(`Empty ${index}`, { [filter.field]: value }))];
  expect(matched(records, filter)).toEqual([]);
});

test("filters on different fields must all match, and work with search", () => {
  const records = [
    record("Acme Labs", { score: 8, kind: employer }),
    record("Acme Works", { score: 2, kind: employer }),
    record("Globex", { score: 9, kind: employer }),
    record("Acme Agency", { score: 9, kind: agency }),
  ];
  const filters: ListFilter[] = [
    { field: "score", type: "number", op: "gt", value: 5 },
    { field: "kind", type: "options", ids: [employer] },
  ];
  expect(matched(records, ...filters)).toEqual(["Acme Labs", "Globex"]);
  const result = applyListState(records, state(filters, { search: "acme" }), fields, context, today);
  expect(result.records.map((found) => found.values.name)).toEqual(["Acme Labs"]);
  expect(result.total).toBe(4);
});

test("resolve drops a filter whose field is gone, and the state still holds it for when the field returns", () => {
  const filters: ListFilter[] = [
    { field: "score", type: "number", op: "gt", value: 5 },
    { field: "nickname-gone", type: "checkbox", checked: true },
  ];
  const held = state(filters);
  const withoutScore = fieldsWith(definitions.filter((definition) => definition.id !== "score"));
  expect(resolveListState(held, withoutScore, context, today).filters).toEqual([]);
  expect(held.filters).toEqual(filters);
  expect(resolveListState(held, fields, context, today).filters).toEqual([filters[0]]);
});

test("resolve drops a filter whose field changed type, or never could filter", () => {
  const changed = fieldsWith([custom("score", { kind: "date", time: false }), custom("founded", { kind: "text" }), custom("sectors", { kind: "list", list: "sectors", several: false })]);
  const filters: ListFilter[] = [
    { field: "score", type: "number", op: "gt", value: 5 },
    { field: "founded", type: "date", op: "before", date: "2024-01-01" },
    { field: "sectors", type: "options", ids: [health] },
    { field: "name", type: "checkbox", checked: true },
  ];
  expect(resolveListState(state(filters), changed, context, today).filters).toEqual([{ field: "sectors", type: "options", ids: [health] }]);
});

test("resolve drops option ids the list no longer has, and the filter once none are left", () => {
  const filters: ListFilter[] = [
    { field: "sectors", type: "options", ids: [gone, fin] },
    { field: "kind", type: "options", ids: [gone] },
  ];
  expect(resolveListState(state(filters), fields, context, today).filters).toEqual([{ field: "sectors", type: "options", ids: [fin] }]);
  const records = [record("Stale", { kind: gone }), record("Fin", { sectors: [fin] })];
  expect(matched(records, ...filters)).toEqual(["Fin"]);
});

test("resolve keeps the same state and filters when nothing is dropped", () => {
  const clean = state([
    { field: "sectors", type: "options", ids: [fin, health] },
    { field: "score", type: "number", op: "between", from: 9, to: 1 },
  ]);
  expect(resolveListState(clean, fields, context, today)).toBe(clean);
});
