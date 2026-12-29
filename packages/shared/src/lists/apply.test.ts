import { describe, expect, test } from "vitest";
import { applicationType } from "../entities/applications.js";
import { contactType } from "../entities/contacts.js";
import { organizationType } from "../entities/organizations.js";
import { taskType } from "../entities/tasks.js";
import { defineEntityType } from "../entity-types.js";
import { type CustomFieldDefinition, resolveEntityType } from "../fields/custom-fields.js";
import type { EntityRecord } from "../fields/entity-values.js";
import type { Option } from "../option-lists/definition.js";
import { applyListState, recordOrder, resolveListState } from "./apply.js";
import { listFieldsOf } from "./fields.js";
import type { ListContext } from "./kinds.js";
import { defaultListState, type ListState, type SortDirection } from "./state.js";

const today = "2024-02-01";

const base = { entityType: "organizations", position: 0, showInTable: false, showOnCards: false, showOnCalendar: false } as const;
const definitions: CustomFieldDefinition[] = [
  { ...base, id: "score", label: "Score", kind: "number", min: null, max: null },
  { ...base, id: "founded", label: "Founded", kind: "date", time: false },
  { ...base, id: "met", label: "Met", kind: "date", time: true },
  { ...base, id: "sectors", label: "Sectors", kind: "list", list: "sectors", several: true },
  { ...base, id: "nickname", label: "Nickname", kind: "text" },
];
const type = resolveEntityType(organizationType, definitions);
const fields = listFieldsOf(type);

const option = (id: string, name: string, position: number): Option => ({ id, name, position, color: "gray", extras: {} });
const lists: Record<string, Option[]> = {
  "organization-kinds": [option("k-agency", "Agency", 1), option("k-employer", "Employer", 0)],
  locations: [option("l-zurich", "Zürich", 0)],
  sectors: [option("s-health", "Healthcare", 0), option("s-fin", "Fintech", 1)],
};
const context: ListContext = { options: (list) => lists[list] ?? [], linked: () => [] };

let next = 0;
function record(name: string, values: Record<string, unknown> = {}): EntityRecord {
  next += 1;
  return { id: `id-${String(next).padStart(3, "0")}`, createdAt: "", updatedAt: "", archivedAt: null, values: { name, ...values } };
}

const state = (patch: Partial<ListState>): ListState => ({ ...defaultListState(type), ...patch });
const names = (records: readonly EntityRecord[], patch: Partial<ListState>) => applyListState(records, state(patch), fields, context, today).records.map((found) => found.values.name);

const paragraph = (...content: unknown[]) => ({ type: "paragraph", content });
const doc = (...content: unknown[]) => ({ type: "doc", content });

test("search matches option names, ignoring case and accents", () => {
  const records = [record("Acme", { location: "l-zurich" }), record("Globex")];
  expect(names(records, { search: "ZURICH" })).toEqual(["Acme"]);
  expect(names(records, { search: "zür" })).toEqual(["Acme"]);
});

test.each([
  ["soren", "Søren Berg"],
  ["lodz", "Łódź Works"],
  ["strasse", "Straße Labs"],
  ["aeon", "Æon"],
  ["SØREN", "Søren Berg"],
])("search for %s finds %s, a letter decomposition leaves whole", (search, name) => {
  const records = [record(name), record("Globex")];
  expect(names(records, { search })).toEqual([name]);
});

test("search matches rich text and mention labels, and not across paragraphs", () => {
  const notes = doc(
    paragraph({ type: "text", text: "Met " }, { type: "mention", attrs: { id: "x", label: "Dana Levi", type: "contacts" } }),
    paragraph({ type: "text", text: "rem" }, { type: "text", text: "ote", marks: [{ type: "bold" }] }),
    paragraph({ type: "text", text: "first" }),
  );
  const records = [record("Acme", { notes }), record("Globex")];
  expect(names(records, { search: "dana" })).toEqual(["Acme"]);
  expect(names(records, { search: "remote" })).toEqual(["Acme"]);
  expect(names(records, { search: "remotefirst" })).toEqual([]);
});

test("search needs every word, each in any searchable field", () => {
  const records = [record("Acme", { sectors: ["s-health", "s-fin"] }), record("Acme Health"), record("Fintech Labs")];
  expect(names(records, { search: "acme  fintech" })).toEqual(["Acme"]);
  expect(names(records, { search: "acme health" })).toEqual(["Acme", "Acme Health"]);
});

test("search skips fields that are not searchable", () => {
  const records = [record("Acme", { kind: "k-agency", score: 42 })];
  expect(names(records, { search: "agency" })).toEqual([]);
  expect(names(records, { search: "42" })).toEqual([]);
});

test("an ungrouped list is one group of the shown records, with no key or label", () => {
  const records = [record("B"), record("A"), record("Bee")];
  const result = applyListState(records, state({ search: "b" }), fields, context, today);
  expect(result.groups).toEqual([{ key: null, label: null, rows: result.records }]);
  expect(result.records.map((found) => found.values.name)).toEqual(["B", "Bee"]);
});

test("a blank search keeps every record and total counts all of them", () => {
  const records = [record("B"), record("A")];
  const result = applyListState(records, state({ search: "  " }), fields, context, today);
  expect(result.records.map((found) => found.values.name)).toEqual(["A", "B"]);
  expect(applyListState(records, state({ search: "zzz" }), fields, context, today)).toEqual({ total: 2, records: [], groups: [{ key: null, label: null, rows: [] }] });
});

function sortsWithEmptiesLast(field: string, values: [low: unknown, high: unknown]) {
  const records = [record("Empty B"), record("High", { [field]: values[1] }), record("Empty A"), record("Low", { [field]: values[0] })];
  const by = (direction: SortDirection) => names(records, { sort: { field, direction } });
  expect(by("asc")).toEqual(["Low", "High", "Empty A", "Empty B"]);
  expect(by("desc")).toEqual(["High", "Low", "Empty A", "Empty B"]);
}

test("a number sort puts empties last both ways", () => sortsWithEmptiesLast("score", [-3, 20]));
test("a date sort puts empties last both ways", () => sortsWithEmptiesLast("founded", ["2024-02-01", "2024-10-01"]));
test("a date-and-time sort puts empties last both ways", () => sortsWithEmptiesLast("met", ["2024-02-01T09:00:00.000Z", "2024-02-01T17:30:00.000Z"]));
test("an option sort follows list position, empties last both ways", () => sortsWithEmptiesLast("kind", ["k-employer", "k-agency"]));

test("an option missing from its list sorts as empty", () => {
  const records = [record("Gone", { kind: "k-deleted" }), record("Kept", { kind: "k-agency" })];
  expect(names(records, { sort: { field: "kind", direction: "desc" } })).toEqual(["Kept", "Gone"]);
});

test("ties break by title, then id, whatever the direction", () => {
  const records = [record("beta", { score: 1 }), record("Alpha", { score: 1 }), record("alpha", { score: 1 }), record("Zed", { score: 2 })];
  expect(names(records, { sort: { field: "score", direction: "asc" } })).toEqual(["Alpha", "alpha", "beta", "Zed"]);
  expect(names(records, { sort: { field: "score", direction: "desc" } })).toEqual(["Zed", "Alpha", "alpha", "beta"]);
});

test("the record order compares two records as the sort lists them", () => {
  const records = [record("beta", { score: 1 }), record("Alpha", { score: 1 }), record("Empty"), record("Zed", { score: 2 })];
  for (const direction of ["asc", "desc"] as const) {
    const sort = { field: "score", direction };
    const listed = names(records, { sort });
    expect(records.toSorted(recordOrder(sort, fields, context)).map((found) => found.values.name)).toEqual(listed);
  }
});

test("text sorts collate numbers and ignore case and accents", () => {
  const records = [record("Item 10"), record("item 9"), record("Émile"), record("Eva")];
  expect(names(records, {})).toEqual(["Émile", "Eva", "item 9", "Item 10"]);
  expect(names(records, { sort: { field: "name", direction: "desc" } })).toEqual(["Item 10", "item 9", "Eva", "Émile"]);
});

test("a text sort puts an empty value last", () => {
  const records = [record("B", { nickname: "" }), record("A", { nickname: "zed" }), record("C", { nickname: "amy" })];
  expect(names(records, { sort: { field: "nickname", direction: "desc" } })).toEqual(["A", "C", "B"]);
});

test("resolve falls back to the title sort when the sort field is gone or unsortable", () => {
  expect(resolveListState(state({ sort: { field: "gone", direction: "desc" } }), fields, context, today).sort).toEqual({
    field: "name",
    direction: "asc",
  });
  expect(resolveListState(state({ sort: { field: "sectors", direction: "desc" } }), fields, context, today).sort.field).toBe("name");
});

test("a sort by a field that is gone or unsortable lists by title, A to Z", () => {
  const records = [record("B", { score: 1 }), record("C", { score: 3 }), record("A", { score: 2 })];
  expect(names(records, { sort: { field: "gone", direction: "desc" } })).toEqual(["A", "B", "C"]);
  expect(names(records, { sort: { field: "notes", direction: "desc" } })).toEqual(["A", "B", "C"]);
});

test("resolve drops an ungroupable group and unknown or columnless columns", () => {
  const resolved = resolveListState(state({ group: "gone", columns: ["kind", "gone", "notes"] }), fields, context, today);
  expect(resolved.group).toBeNull();
  expect(resolved.columns).toEqual(["kind"]);
});

test("resolve returns the same state when nothing is dropped", () => {
  const clean = state({ sort: { field: "score", direction: "desc" }, columns: ["kind"] });
  expect(resolveListState(clean, fields, context, today)).toBe(clean);
});

test("resolve drops hidden columns that are no group of the board field, and card fields that are no column", () => {
  const resolved = resolveListState(
    state({ viewType: "kanban", group: "kind", hiddenColumns: ["k-agency", "l-zurich", "~none", "checked"], cardFields: ["location", "gone", "notes"] }),
    fields,
    context,
    today,
  );
  expect(resolved.hiddenColumns).toEqual(["k-agency", "~none"]);
  expect(resolved.cardFields).toEqual(["location"]);
  expect(resolveListState(state({ hiddenColumns: ["k-agency"] }), fields, context, today).hiddenColumns).toEqual([]);
});

test("resolve keeps a board's hidden columns and card fields as they were when all are live", () => {
  const clean = state({ viewType: "kanban", group: "kind", hiddenColumns: ["k-agency", "~none"], hideEmpty: true, cardFields: ["location"] });
  expect(resolveListState(clean, fields, context, today)).toBe(clean);
});

test("resolve puts hidden columns in board order and columns and card fields in field order, so a reorder is no change", () => {
  const resolved = resolveListState(
    state({ viewType: "kanban", group: "kind", hiddenColumns: ["~none", "k-agency"], columns: ["location", "kind"], cardFields: ["location", "kind"] }),
    fields,
    context,
    today,
  );
  expect(resolved.hiddenColumns).toEqual(["k-agency", "~none"]);
  expect(resolved.columns).toEqual(["kind", "location"]);
  expect(resolved.cardFields).toEqual(["kind", "location"]);
});

test("resolve drops the hidden columns when the board falls back to another field", () => {
  expect(resolveListState(state({ viewType: "kanban", group: "gone", hiddenColumns: ["~none", "k-agency"] }), fields, context, today).hiddenColumns).toEqual([]);
  expect(resolveListState(state({ viewType: "kanban", group: null, hiddenColumns: ["~none"] }), fields, context, today).hiddenColumns).toEqual(["~none"]);
});

describe("a kanban", () => {
  const kanban = (patch: Partial<ListState>) => state({ viewType: "kanban", ...patch });
  const resolved = (patch: Partial<ListState>) => {
    const { viewType, group } = resolveListState(kanban(patch), fields, context, today);
    return { viewType, group };
  };

  test("keeps a board field as its group", () => {
    expect(resolved({ group: "location" })).toEqual({ viewType: "kanban", group: "location" });
  });

  test("falls back to the first board field when the group is empty, multi select or gone", () => {
    for (const group of [null, "sectors", "gone"]) expect(resolved({ group })).toEqual({ viewType: "kanban", group: "kind" });
  });

  test("falls back to the type's board default", () => {
    const applications = listFieldsOf(resolveEntityType(applicationType, []));
    expect(resolveListState({ ...defaultListState(applicationType), viewType: "kanban" }, applications, context, today).group).toBe("stage");
  });

  test("on a type with no board field is a table", () => {
    const unboardable = listFieldsOf(resolveEntityType({ ...organizationType, fields: organizationType.fields.filter((field) => field.kind !== "singleOption") }, []));
    expect(resolveListState(kanban({ group: null }), unboardable, context, today)).toMatchObject({ viewType: "table", group: null });
  });

  test("leaves the state it was given as it was", () => {
    const given = kanban({ group: "sectors" });
    resolveListState(given, fields, context, today);
    expect(given).toEqual(kanban({ group: "sectors" }));
  });

  test("groups the records by the resolved field", () => {
    const records = [record("Acme", { kind: "k-agency" }), record("Globex")];
    expect(applyListState(records, kanban({ group: null }), fields, context, today).groups.map((group) => group.key)).toEqual(["k-employer", "k-agency", null]);
  });
});

test("a table keeps a multi select group", () => {
  expect(resolveListState(state({ group: "sectors" }), fields, context, today).group).toBe("sectors");
});

describe("a calendar view", () => {
  const calendar = (patch: Partial<ListState>) => state({ viewType: "calendar", ...patch });

  test("falls back to table when the type has no date fields", () => {
    const plainOrgs = listFieldsOf(resolveEntityType(organizationType, []));
    expect(resolveListState(calendar({ calendarField: null, calendarMode: "week" }), plainOrgs, context, today)).toMatchObject({ viewType: "table" });
  });

  test("resolves the default date field and forces month mode when the field is day-only", () => {
    const applications = listFieldsOf(resolveEntityType(applicationType, [{ ...base, entityType: "applications", id: "deadline", label: "Deadline", kind: "date", time: false }]));
    expect(resolveListState({ ...defaultListState(applicationType), viewType: "calendar", calendarField: null, calendarMode: "week" }, applications, context, today)).toMatchObject({
      viewType: "calendar",
      calendarField: "followUp",
      calendarMode: "week",
    });
    expect(resolveListState({ ...defaultListState(applicationType), viewType: "calendar", calendarField: "deadline", calendarMode: "week" }, applications, context, today)).toMatchObject({
      viewType: "calendar",
      calendarField: "deadline",
      calendarMode: "month",
    });
    expect(resolveListState({ ...defaultListState(applicationType), viewType: "calendar", calendarField: "applied", calendarMode: "day" }, applications, context, today)).toMatchObject({
      viewType: "calendar",
      calendarField: "applied",
      calendarMode: "month",
    });
  });

  test("keeps the same object when already resolved", () => {
    const clean = calendar({ calendarField: "met", calendarMode: "week" });
    expect(resolveListState(clean, fields, context, today)).toBe(clean);
  });

  test("applyListState in calendar view sorts by the calendar field and does not group rows", () => {
    const records = [record("Late", { met: "2024-02-05T10:00:00.000Z" }), record("Undated"), record("Early", { met: "2024-02-02T10:00:00.000Z" })];
    const result = applyListState(records, calendar({ calendarField: "met", group: "kind" }), fields, context, today);
    expect(result.groups).toHaveLength(1);
    expect(result.groups[0]?.key).toBeNull();
    expect(result.records.map((found) => found.values.name)).toEqual(["Early", "Late", "Undated"]);
  });
});

const jobs = resolveEntityType(
  defineEntityType({
    slug: "jobs",
    labels: { title: { one: "Job", many: "Jobs" }, sentence: { one: "job", many: "jobs" } },
    titleField: "name",
    fields: [
      { key: "name", label: "Name", kind: "text" },
      { key: "salary", label: "Salary", kind: "salary" },
    ],
    searchable: ["name"],
    recordPage: { facts: [] },
    capabilities: { taggable: true, linkable: true, inNav: true, savedViews: true },
  }),
  [],
);
const jobFields = listFieldsOf(jobs);
const jobNames = (records: readonly EntityRecord[], patch: Partial<ListState>) =>
  applyListState(records, { ...defaultListState(jobs), ...patch }, jobFields, context, today).records.map((found) => found.values.name);

test("a salary sorts by its yearly value, empties last both ways", () => {
  const records = [
    record("Empty B"),
    record("Monthly 10k", { salary: { amount: 10000, period: "month" } }),
    record("Empty A", { salary: null }),
    record("Yearly 100k", { salary: { amount: 100000, period: "year" } }),
    record("Monthly 5k", { salary: { amount: 5000, period: "month" } }),
  ];
  const by = (direction: SortDirection) => jobNames(records, { sort: { field: "salary", direction } });
  expect(by("asc")).toEqual(["Monthly 5k", "Yearly 100k", "Monthly 10k", "Empty A", "Empty B"]);
  expect(by("desc")).toEqual(["Monthly 10k", "Yearly 100k", "Monthly 5k", "Empty A", "Empty B"]);
});

test("a salary filter compares the yearly value", () => {
  const records = [record("Monthly 10k", { salary: { amount: 10000, period: "month" } }), record("Yearly 100k", { salary: { amount: 100000, period: "year" } }), record("Empty")];
  const over = (value: number) => jobNames(records, { filters: [{ field: "salary", type: "number", op: "gt", value }] });
  expect(over(110000)).toEqual(["Monthly 10k"]);
  expect(over(50000)).toEqual(["Monthly 10k", "Yearly 100k"]);
  expect(jobNames(records, { filters: [{ field: "salary", type: "number", op: "eq", value: 120000 }] })).toEqual(["Monthly 10k"]);
});

test("a list filters by when a record was last updated, read on the local day", () => {
  const touched = (name: string, updatedAt: string): EntityRecord => ({ ...record(name), updatedAt });
  const records = [touched("Fresh", "2024-01-31T09:00:00.000Z"), touched("Stale", "2024-01-02T09:00:00.000Z"), record("Never")];
  expect(names(records, { filters: [{ field: "updatedAt", type: "date", op: "between", from: { days: -7 }, to: { days: 0 } }] })).toEqual(["Fresh"]);
  expect(names(records, { filters: [{ field: "updatedAt", type: "date", op: "before", date: { days: -14 } }] })).toEqual(["Stale"]);
});

test("Applications sort by Applied with empties last, and filter it to the past 7 days", () => {
  const applicationFields = listFieldsOf(resolveEntityType(applicationType, []));
  const application = (role: string, applied: string | null) => record(role, { role, applied });
  const records = [application("Old", "2024-01-10T12:00:00.000Z"), application("Never", null), application("Recent", "2024-01-30T12:00:00.000Z"), application("Today", "2024-02-01T12:00:00.000Z")];
  const shown = (patch: Partial<ListState>) => applyListState(records, { ...defaultListState(applicationType), ...patch }, applicationFields, context, today).records.map((found) => found.values.role);

  expect(shown({ sort: { field: "applied", direction: "desc" } })).toEqual(["Today", "Recent", "Old", "Never"]);
  expect(shown({ sort: { field: "applied", direction: "asc" } })).toEqual(["Old", "Recent", "Today", "Never"]);
  expect(shown({ filters: [{ field: "applied", type: "date", op: "between", from: { days: -7 }, to: { days: 0 } }], sort: { field: "applied", direction: "desc" } })).toEqual(["Today", "Recent"]);
});

test("Contacts sort and filter by the Follow-Up's date, empties last, and group by its day", () => {
  const contactFields = listFieldsOf(resolveEntityType(contactType, []));
  const contact = (name: string, at: string | null) => record(name, { followUp: at && { at, timed: false, note: "Ask" } });
  const records = [contact("Later", "2024-03-04T00:00:00.000Z"), contact("None", null), contact("Due", "2024-01-30T00:00:00.000Z"), contact("Soon", "2024-02-03T00:00:00.000Z")];
  const shown = (patch: Partial<ListState>) => applyListState(records, { ...defaultListState(contactType), ...patch }, contactFields, context, today);
  const shownNames = (patch: Partial<ListState>) => shown(patch).records.map((found) => found.values.name);

  expect(shownNames({ sort: { field: "followUp", direction: "asc" } })).toEqual(["Due", "Soon", "Later", "None"]);
  expect(shownNames({ sort: { field: "followUp", direction: "desc" } })).toEqual(["Later", "Soon", "Due", "None"]);
  expect(shownNames({ filters: [{ field: "followUp", type: "date", op: "between", from: { days: 0 }, to: { days: 7 } }] })).toEqual(["Soon"]);
  expect(shownNames({ filters: [{ field: "followUp", type: "date", op: "before", date: { days: 0 } }] })).toEqual(["Due"]);
  expect(shown({ group: "followUp" }).groups.map((group) => [group.key, group.rows.map((row) => row.values.name)])).toEqual([
    ["2024-03-04", ["Later"]],
    ["2024-02-03", ["Soon"]],
    ["2024-01-30", ["Due"]],
    [null, ["None"]],
  ]);
});

test("a Contacts view stored with Waiting in its filter, sort, group, columns and hidden groups opens on Relevance and keeps the rest", () => {
  const contactFields = listFieldsOf(resolveEntityType(contactType, []));
  const stored = {
    ...defaultListState(contactType),
    filters: [{ field: "waiting", type: "fixed", values: ["waitingOnMe"] }],
    sort: { field: "waiting", direction: "desc" },
    group: "waiting",
    columns: ["name", "waiting", "email"],
    hiddenColumns: ["waitingOnMe"],
  } as ListState;

  expect(resolveListState(stored, contactFields, context, today)).toMatchObject({
    filters: [],
    sort: { field: "relevance", direction: "asc" },
    group: null,
    columns: ["name", "email"],
    hiddenColumns: [],
  });
});

test("an Applications view stored with Waiting on Me or Waiting on Them in Needs You keeps only the values that still exist", () => {
  const applicationFields = listFieldsOf(resolveEntityType(applicationType, []));
  const stored = {
    ...defaultListState(applicationType),
    filters: [
      { field: "waiting", type: "fixed", values: ["waitingOnMe", "quiet", "notStarted"] },
      { field: "waiting", type: "fixed", values: ["waitingOnThem"] },
    ],
    sort: { field: "waiting", direction: "asc" },
    group: "waiting",
    columns: ["organization", "stage", "waiting"],
    hiddenColumns: ["waitingOnMe", "closed", "quiet"],
  } as ListState;

  expect(resolveListState(stored, applicationFields, context, today)).toMatchObject({
    filters: [{ field: "waiting", type: "fixed", values: ["quiet"] }],
    sort: { field: "waiting", direction: "asc" },
    group: "waiting",
    columns: ["organization", "stage", "waiting"],
    hiddenColumns: ["quiet"],
  });
});

test("a sort by a Task's Due is the To Do order: open by day, no day next, done last, oldest made first on a tie, whatever the direction", () => {
  const tasks = listFieldsOf(resolveEntityType(taskType, []));
  const at = (day: string) => ({ at: `${day}T00:00:00.000Z`, timed: false, repeat: "never", days: [], anchor: null });
  const task = (title: string, values: Record<string, unknown>, createdAt = "2024-01-01T00:00:00.000Z"): EntityRecord => ({ ...record(title), createdAt, values: { title, state: "open", ...values } });
  const records = [
    task("Done early", { day: at("2024-01-02"), state: "done" }),
    task("Later", { day: at("2024-02-09") }),
    task("No day", {}),
    task("Early", { day: at("2024-01-20") }),
    task("Same day, made second", { day: at("2024-01-20") }, "2024-01-03T00:00:00.000Z"),
  ];
  const order = (direction: SortDirection) =>
    applyListState(records, { ...defaultListState(resolveEntityType(taskType, [])), sort: { field: "day", direction } }, tasks, context, today).records.map((found) => found.values.title);
  expect(order("asc")).toEqual(["Early", "Same day, made second", "Later", "No day", "Done early"]);
  expect(order("desc")).toEqual(["Later", "Early", "Same day, made second", "No day", "Done early"]);
});
