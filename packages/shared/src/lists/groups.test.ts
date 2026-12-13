import { afterEach, describe, expect, test, vi } from "vitest";
import { copy } from "../copy/index.js";
import { applicationType } from "../entities/applications.js";
import { contactType } from "../entities/contacts.js";
import { taskType } from "../entities/tasks.js";
import { organizationType } from "../entities/organizations.js";
import { type CustomFieldDefinition, type CustomFieldSettings, resolveEntityType } from "../fields/custom-fields.js";
import type { EntityRecord } from "../fields/entity-values.js";
import type { Option } from "../option-lists/definition.js";
import { applyListState, resolveListState } from "./apply.js";
import { boardFields, groupHidesColumn, listFieldsOf } from "./fields.js";
import { type ListContext, linkedRecordsOf } from "./kinds.js";
import { defaultListState, type ListState } from "./state.js";
import { readStoredState } from "./views.js";

const today = "2024-02-01";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [employer, agency, staffing, health, gone] = [1, 2, 3, 11, 99].map(uuid) as [string, string, string, string, string];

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
  custom("sectors", { kind: "list", list: "sectors", several: true }),
  custom("remote", { kind: "checkbox" }),
  custom("contact", { kind: "relation", target: "contacts", several: false }),
];
const fieldsWith = (list: CustomFieldDefinition[]) => listFieldsOf(resolveEntityType(organizationType, list));
const fields = fieldsWith(definitions);

const option = (id: string, name: string, position: number): Option => ({ id, name, position, color: "gray", extras: {} });
const lists: Record<string, Option[]> = {
  "organization-kinds": [option(agency, "Agency", 1), option(staffing, "Staffing", 2), option(employer, "Employer", 0)],
  sectors: [option(health, "Healthcare", 0)],
};
const context: ListContext = { options: (list) => lists[list] ?? [], linked: () => [] };

let next = 0;
function record(name: string, values: Record<string, unknown> = {}): EntityRecord {
  next += 1;
  return { id: `id-${String(next).padStart(3, "0")}`, createdAt: "", updatedAt: "", archivedAt: null, values: { name, ...values } };
}

const state = (patch: Partial<ListState>): ListState => ({ ...defaultListState(organizationType), ...patch });
const grouped = (records: readonly EntityRecord[], patch: Partial<ListState>) =>
  applyListState(records, state(patch), fields, context, today).groups.map((group) => ({
    key: group.key,
    label: group.label,
    names: group.rows.map((row) => row.values.name),
  }));

const records = [
  record("Initech", { kind: agency, remote: true }),
  record("Acme", { kind: employer }),
  record("Globex", { kind: agency }),
  record("Hooli"),
  record("Umbrella", { kind: gone, remote: false }),
];

test("groups follow list order, every option is kept even when empty, and No comes last", () => {
  expect(grouped(records, { group: "kind" })).toEqual([
    { key: employer, label: "Employer", names: ["Acme"] },
    { key: agency, label: "Agency", names: ["Globex", "Initech"] },
    { key: staffing, label: "Staffing", names: [] },
    { key: null, label: copy.lists.state.noValue(copy.terms.kind.title.one), names: ["Hooli", "Umbrella"] },
  ]);
});

test("an option's group carries the option's color and its list; the No group and checkbox groups carry none", () => {
  const colors = (patch: Partial<ListState>) => applyListState(records, state(patch), fields, context, today).groups.map((group) => group.color);
  expect(colors({ group: "kind" })).toEqual([{ list: "organization-kinds", color: "gray" }, { list: "organization-kinds", color: "gray" }, { list: "organization-kinds", color: "gray" }, undefined]);
  expect(colors({ group: "remote" })).toEqual([undefined, undefined]);
  expect(colors({})).toEqual([undefined]);
});

test("a record holding an option since deleted sits in the No group", () => {
  expect(grouped([records[4] as EntityRecord], { group: "kind" }).at(-1)).toEqual({ key: null, label: copy.lists.state.noValue(copy.terms.kind.title.one), names: ["Umbrella"] });
});

test("rows inside each group follow the sort, and the group order ignores it", () => {
  const sorted = grouped(records, { group: "kind", sort: { field: "kind", direction: "desc" } });
  expect(sorted.map((group) => group.key)).toEqual([employer, agency, staffing, null]);
  expect(grouped(records, { group: "kind", sort: { field: "name", direction: "desc" } }).map((group) => group.names)).toEqual([["Acme"], ["Initech", "Globex"], [], ["Umbrella", "Hooli"]]);
});

test("groups hold only matched records, keep their empty groups, and records run group by group", () => {
  const result = applyListState(records, state({ group: "kind", search: "l" }), fields, context, today);
  expect(result.groups.map((group) => group.rows.length)).toEqual([0, 1, 0, 2]);
  expect(result.records.map((found) => found.values.name)).toEqual(["Globex", "Hooli", "Umbrella"]);
  expect(result.total).toBe(5);
});

test("a checkbox groups into checked, then unchecked including boxes never set", () => {
  expect(grouped(records, { group: "remote" })).toEqual([
    { key: "checked", label: copy.lists.filter.checked, names: ["Initech"] },
    { key: null, label: copy.lists.filter.notChecked, names: ["Acme", "Globex", "Hooli", "Umbrella"] },
  ]);
});

test("single and multi selects, checkboxes, dates and relations group; other kinds do not", () => {
  expect(fields.filter((field) => field.grouping).map((field) => field.key)).toEqual(["kind", "location", "contact", "founded", "remote", "sectors", "updatedAt"]);
});

test("a card dropped in a column takes that column's value; a multi select has none", () => {
  const dropValue = (key: string) => fields.find((field) => field.key === key)?.grouping?.dropValue ?? null;
  expect(dropValue("kind")?.(employer, null, context)).toBe(employer);
  expect(dropValue("kind")?.(null, null, context)).toBeNull();
  expect(dropValue("remote")?.("checked", null, context)).toBe(true);
  expect(dropValue("remote")?.(null, null, context)).toBe(false);
  expect(dropValue("sectors")).toBeNull();
});

describe("a multi select", () => {
  const [tech, finance] = [12, 13].map(uuid) as [string, string];
  const sectored = [
    record("Initech", { sectors: [finance, tech] }),
    record("Acme", { sectors: [health] }),
    record("Globex", { sectors: [tech, gone] }),
    record("Hooli", { sectors: [] }),
    record("Umbrella", { sectors: [gone] }),
  ];
  const withSectors = (run: () => void) => {
    lists.sectors = [option(health, "Healthcare", 0), option(finance, "Finance", 2), option(tech, "Tech", 1)];
    try {
      run();
    } finally {
      lists.sectors = [option(health, "Healthcare", 0)];
    }
  };

  test("puts a record in the band of each option it holds, in list order, and one with none or only deleted ones in No", () => {
    withSectors(() => {
      expect(grouped(sectored, { group: "sectors" })).toEqual([
        { key: health, label: "Healthcare", names: ["Acme"] },
        { key: tech, label: "Tech", names: ["Globex", "Initech"] },
        { key: finance, label: "Finance", names: ["Initech"] },
        { key: null, label: copy.lists.state.noValue("sectors"), names: ["Hooli", "Umbrella"] },
      ]);
    });
  });

  test("rows in each band follow the sort; the matched records count each record once, in the order first shown", () => {
    withSectors(() => {
      const result = applyListState(sectored, state({ group: "sectors", sort: { field: "name", direction: "desc" } }), fields, context, today);
      expect(result.groups.map((group) => group.rows.map((row) => row.values.name))).toEqual([["Acme"], ["Initech", "Globex"], ["Initech"], ["Umbrella", "Hooli"]]);
      expect(result.records.map((found) => found.values.name)).toEqual(["Acme", "Initech", "Globex", "Umbrella", "Hooli"]);
      expect(result.total).toBe(5);
    });
  });

  test("groups after search and filters", () => {
    withSectors(() => {
      const result = applyListState(sectored, state({ group: "sectors", search: "init" }), fields, context, today);
      expect(result.groups.map((group) => group.rows.length)).toEqual([0, 1, 1, 0]);
      expect(result.records).toHaveLength(1);
    });
  });
});

test("a group by a field that is gone, changed to a kind that cannot group, or cannot group shows one ungrouped list", () => {
  const changed = fieldsWith([custom("remote", { kind: "number", min: null, max: null })]);
  for (const group of ["gone", "score", "name"]) {
    expect(resolveListState(state({ group }), fields, context, today).group, group).toBeNull();
    expect(grouped(records, { group }), group).toEqual([{ key: null, label: null, names: ["Acme", "Globex", "Hooli", "Initech", "Umbrella"] }]);
  }
  expect(resolveListState(state({ group: "remote" }), fields, context, today).group).toBe("remote");
  expect(resolveListState(state({ group: "remote" }), changed, context, today).group).toBeNull();
});

test("option fields list their options in list order; other fields have none", () => {
  const byKey = Object.fromEntries(fields.map((field) => [field.key, field]));
  expect(byKey.kind?.options?.(context).map((found) => found.name)).toEqual(["Employer", "Agency", "Staffing"]);
  expect(byKey.sectors?.options?.(context).map((found) => found.name)).toEqual(["Healthcare"]);
  expect(byKey.score?.options).toBeNull();
  expect(byKey.remote?.options).toBeNull();
});

describe("a date", () => {
  const dated = fieldsWith([custom("founded", { kind: "date", time: false }), custom("met", { kind: "date", time: true })]);
  const byDay = (rows: readonly EntityRecord[], patch: Partial<ListState>, list = dated, base = state({}), read = context) =>
    applyListState(rows, { ...base, ...patch }, list, read, today).groups.map((group) => ({
      key: group.key,
      label: group.label,
      names: group.rows.map((row) => row.values.role ?? row.values.name),
    }));
  const board = (patch: Partial<ListState>) => ({ group: "founded", viewType: "kanban" as const, ...patch });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("groups a day-only date by day, newest first, named Today, Tomorrow and Yesterday near today and by date further off, with no date last", () => {
    const rows = [
      record("Acme", { founded: "2024-01-31" }),
      record("Globex", { founded: "2024-02-02" }),
      record("Hooli", { founded: "2024-02-01" }),
      record("Initech"),
      record("Umbrella", { founded: "2023-12-24" }),
      record("Wayne", { founded: "2024-02-01" }),
    ];
    expect(byDay(rows, { group: "founded" })).toEqual([
      { key: "2024-02-02", label: copy.common.when.tomorrow, names: ["Globex"] },
      { key: "2024-02-01", label: copy.common.when.today, names: ["Hooli", "Wayne"] },
      { key: "2024-01-31", label: copy.common.when.yesterday, names: ["Acme"] },
      { key: "2023-12-24", label: "Dec 24, 2023", names: ["Umbrella"] },
      { key: null, label: copy.lists.state.noValue("founded"), names: ["Initech"] },
    ]);
  });

  test("runs the days the way the list is sorted by that date, and newest first under any other sort", () => {
    const rows = [record("Acme", { founded: "2024-01-20" }), record("Hooli", { founded: "2024-01-02" }), record("Globex", { founded: "2024-01-20" })];
    expect(byDay(rows, { group: "founded", sort: { field: "founded", direction: "asc" } }).map((group) => group.key)).toEqual(["2024-01-02", "2024-01-20", null]);
    expect(byDay(rows, { group: "founded", sort: { field: "founded", direction: "desc" } }).map((group) => group.key)).toEqual(["2024-01-20", "2024-01-02", null]);
    expect(byDay(rows, { group: "founded", sort: { field: "name", direction: "asc" } })).toEqual([
      { key: "2024-01-20", label: "Jan 20", names: ["Acme", "Globex"] },
      { key: "2024-01-02", label: "Jan 2", names: ["Hooli"] },
      { key: null, label: copy.lists.state.noValue("founded"), names: [] },
    ]);
  });

  test("groups by when a record was last updated, by day", () => {
    vi.stubEnv("TZ", "UTC");
    const touched = (name: string, updatedAt: string): EntityRecord => ({ ...record(name), updatedAt });
    const rows = [touched("Acme", "2024-01-30T09:00:00.000Z"), touched("Globex", "2024-01-30T21:00:00.000Z"), touched("Hooli", "2024-02-01T09:00:00.000Z")];
    expect(byDay(rows, { group: "updatedAt" }, fields).map(({ key, names }) => ({ key, names }))).toEqual([
      { key: "2024-02-01", names: ["Hooli"] },
      { key: "2024-01-30", names: ["Acme", "Globex"] },
      { key: null, names: [] },
    ]);
  });

  test.each([
    ["America/New_York", ["2023-12-31", "2023-12-31", "2024-01-01"]],
    ["Asia/Tokyo", ["2024-01-01", "2024-01-01", "2024-01-01"]],
  ])("groups a date and time by its day in the list's time zone (%s), not the zone the code runs in", (timeZone, days) => {
    vi.stubEnv("TZ", "UTC");
    const rows = [record("Early", { met: "2023-12-31T20:00:00.000Z" }), record("Edge", { met: "2024-01-01T03:00:00.000Z" }), record("Late", { met: "2024-01-01T12:00:00.000Z" })];
    const groups = applyListState(rows, { ...state({}), group: "met" }, dated, { ...context, timeZone }, today).groups;
    const dayOf = (name: string) => groups.find((group) => group.rows.some((row) => row.values.name === name))?.key;
    expect(["Early", "Edge", "Late"].map(dayOf)).toEqual(days);
  });

  test("groups the computed Applied by day, and it is never a board's column field since nothing can be dropped on it", () => {
    vi.stubEnv("TZ", "UTC");
    const applications = listFieldsOf(resolveEntityType(applicationType, []));
    const rows = [record("x", { role: "Designer", applied: "2024-01-31T09:00:00.000Z" }), record("x", { role: "Engineer", applied: null })];
    expect(byDay(rows, { group: "applied" }, applications, defaultListState(applicationType))).toEqual([
      { key: "2024-01-31", label: copy.common.when.yesterday, names: ["Designer"] },
      { key: null, label: copy.records.applied.none, names: ["Engineer"] },
    ]);
    expect(boardFields(applications).map((field) => field.key)).not.toContain("applied");
    const kanban = { ...defaultListState(applicationType), viewType: "kanban" as const, group: "applied" };
    expect(resolveListState(kanban, applications, context, today).group).toBe("stage");
  });

  test("a group by a date survives a saved view's round trip", () => {
    const stored = JSON.parse(JSON.stringify({ ...state({}), group: "founded" }));
    const read = readStoredState(stored, organizationType);
    expect(resolveListState(read, dated, context, today).group).toBe("founded");
    expect(byDay([record("Acme", { founded: "2024-02-01" })], read).map((group) => group.label)).toEqual([copy.common.when.today, copy.lists.state.noValue("founded")]);
  });

  test("a day reads Today, Tomorrow or Yesterday, else its date, never a weekday", () => {
    const rows = ["2024-01-31", "2024-02-01", "2024-02-02", "2024-02-03", "2024-02-06", "2025-02-03"].map((day) => record(day, { founded: day }));
    expect(byDay(rows, { group: "founded", sort: { field: "founded", direction: "asc" } }).map((group) => group.label)).toEqual([
      copy.common.when.yesterday,
      copy.common.when.today,
      copy.common.when.tomorrow,
      "Feb 3",
      "Feb 6",
      "Feb 3, 2025",
      copy.lists.state.noValue("founded"),
    ]);
  });

  test("on a board, columns run from three days before today to three after, each shown when empty, between a Before and an After column that hold the rest, then no date", () => {
    const rows = [
      record("Ancient", { founded: "2023-06-01" }),
      record("Edge", { founded: "2024-01-29" }),
      record("Now", { founded: "2024-02-01" }),
      record("Last", { founded: "2024-02-04" }),
      record("Later", { founded: "2024-02-05" }),
      record("Never"),
    ];
    expect(byDay(rows, board({}))).toEqual([
      { key: "~before", label: "Before Jan 29", names: ["Ancient"] },
      { key: "2024-01-29", label: "Jan 29", names: ["Edge"] },
      { key: "2024-01-30", label: "Jan 30", names: [] },
      { key: "2024-01-31", label: copy.common.when.yesterday, names: [] },
      { key: "2024-02-01", label: copy.common.when.today, names: ["Now"] },
      { key: "2024-02-02", label: copy.common.when.tomorrow, names: [] },
      { key: "2024-02-03", label: "Feb 3", names: [] },
      { key: "2024-02-04", label: "Feb 4", names: ["Last"] },
      { key: "~after", label: "After Feb 4", names: ["Later"] },
      { key: null, label: copy.lists.state.noValue("founded"), names: ["Never"] },
    ]);
  });

  test("on a board, only the Before and After columns refuse drops, the board opens at today, and a column hidden on a board stays hidden", () => {
    const result = applyListState([], { ...state({}), ...board({}) }, dated, context, today);
    expect(result.groups.filter((group) => group.refusesDrops).map((group) => group.key)).toEqual(["~before", "~after"]);
    expect(result.groups.filter((group) => group.opensAt).map((group) => group.key)).toEqual(["2024-02-01"]);
    expect(resolveListState({ ...state({}), ...board({ hiddenColumns: ["~before", "2024-02-02", "2020-01-01"] }) }, dated, context, today).hiddenColumns).toEqual(["~before", "2024-02-02"]);
  });

  test("a stored date is a board's column field, and a table grouped by it keeps one group per day", () => {
    expect(boardFields(dated).map((field) => field.key)).toEqual(expect.arrayContaining(["founded", "met"]));
    expect(byDay([record("Old", { founded: "2023-06-01" })], { group: "founded" }).map((group) => group.key)).toEqual(["2023-06-01", null]);
  });
});

describe("a card dropped on a day", () => {
  const drop = (list: ReturnType<typeof listFieldsOf>, key: string) => {
    const found = list.find((field) => field.key === key)?.grouping?.dropValue;
    if (!found) throw new Error(`no drop on ${key}`);
    return (day: string | null, was: unknown) => found(day, was, { ...context, timeZone: "America/New_York" });
  };
  const dated = fieldsWith([custom("founded", { kind: "date", time: false }), custom("met", { kind: "date", time: true })]);

  test("a day-only date takes that day, and No Date clears it", () => {
    expect(drop(dated, "founded")("2024-02-03", "2024-01-01")).toBe("2024-02-03");
    expect(drop(dated, "founded")(null, "2024-01-01")).toBeNull();
  });

  test("a date and time keeps its clock in the list's time zone, and one with none starts at midnight there", () => {
    expect(drop(dated, "met")("2024-02-03", "2024-01-10T14:30:00.000Z")).toBe("2024-02-03T14:30:00.000Z");
    expect(drop(dated, "met")("2024-07-03", "2024-01-10T14:30:00.000Z")).toBe("2024-07-03T13:30:00.000Z");
    expect(drop(dated, "met")("2024-02-03", null)).toBe("2024-02-03T05:00:00.000Z");
  });

  test("a drop changes only the day: seconds and milliseconds stay", () => {
    expect(drop(dated, "met")("2024-02-03", "2024-01-10T14:31:02.103Z")).toBe("2024-02-03T14:31:02.103Z");
    const contacts = listFieldsOf(resolveEntityType(contactType, []));
    expect(drop(contacts, "followUp")("2024-02-03", { at: "2024-01-10T14:31:02.103Z", timed: true })).toEqual({ at: "2024-02-03T14:31:02.103Z", timed: true });
  });

  test("a follow-up keeps its time and its note", () => {
    const contacts = listFieldsOf(resolveEntityType(contactType, []));
    expect(drop(contacts, "followUp")("2024-02-03", { at: "2024-01-10T14:30:00.000Z", timed: true, note: "Call" })).toEqual({ at: "2024-02-03T14:30:00.000Z", timed: true, note: "Call" });
    expect(drop(contacts, "followUp")("2024-02-03", null)).toEqual({ at: "2024-02-03T00:00:00.000Z", timed: false });
  });

  test("a Task's day keeps its repeat, moving a weekly repeat's weekdays with it", () => {
    const tasks = listFieldsOf(resolveEntityType(taskType, []));
    const weekly = { at: "2024-01-29T00:00:00.000Z", timed: false, repeat: "weekly", days: [1, 3], anchor: null };
    expect(drop(tasks, "day")("2024-01-30", weekly)).toEqual({ ...weekly, at: "2024-01-30T00:00:00.000Z", days: [2, 4] });
    expect(drop(tasks, "day")("2024-01-30", null)).toEqual({ at: "2024-01-30T00:00:00.000Z", timed: false, repeat: "never", days: [], anchor: null });
  });
});

describe("a relation", () => {
  const [dana, eli, ava, removed] = [801, 802, 803, 804].map(uuid) as [string, string, string, string];
  const linked = fieldsWith([...definitions, custom("people", { kind: "relation", target: "contacts", several: true })]);
  const named: Record<string, string> = { [dana]: "Dana Cole", [eli]: "eli Brandt", [ava]: "Ava Stone" };
  const related = (values: Record<string, unknown>) =>
    Object.fromEntries(
      Object.values(values)
        .flat()
        .flatMap((id) => {
          const name = typeof id === "string" ? named[id] : undefined;
          return name === undefined ? [] : [[id, { id, title: name, oneLine: name }]];
        }),
    );
  const linkedRecord = (name: string, values: Record<string, unknown>): EntityRecord => ({ ...record(name, values), related: related(values) });
  const rows = [
    linkedRecord("Initech", { people: [eli, dana], contact: dana }),
    linkedRecord("Acme", { people: [ava], contact: eli }),
    linkedRecord("Globex", { people: [], contact: null }),
    linkedRecord("Hooli", { people: [removed], contact: removed }),
  ];
  const byRelation = (patch: Partial<ListState>, shown = rows) =>
    applyListState(shown, state(patch), linked, { ...context, linked: linkedRecordsOf(shown) }, today).groups.map((group) => ({
      key: group.key,
      label: group.label,
      names: group.rows.map((row) => row.values.name),
    }));

  test("bands are the linked records A to Z by name, a record under each it links to, then No <Field> for none or only unknown ones", () => {
    expect(byRelation({ group: "people" })).toEqual([
      { key: ava, label: "Ava Stone", names: ["Acme"] },
      { key: dana, label: "Dana Cole", names: ["Initech"] },
      { key: eli, label: "eli Brandt", names: ["Initech"] },
      { key: null, label: copy.lists.state.noValue("people"), names: ["Globex", "Hooli"] },
    ]);
  });

  test("a record in two bands counts once in the shown records", () => {
    const result = applyListState(rows, state({ group: "people" }), linked, { ...context, linked: linkedRecordsOf(rows) }, today);
    expect(result.groups.flatMap((group) => group.rows)).toHaveLength(5);
    expect(result.records.map((found) => found.values.name)).toEqual(["Acme", "Initech", "Globex", "Hooli"]);
  });

  test("bands run Z to A when the list is sorted by that relation, descending", () => {
    expect(byRelation({ group: "contact", sort: { field: "contact", direction: "desc" } }).map((group) => group.label)).toEqual(["eli Brandt", "Dana Cole", copy.lists.state.noValue("contact")]);
    expect(byRelation({ group: "contact", sort: { field: "name", direction: "desc" } }).map((group) => group.key)).toEqual([dana, eli, null]);
  });

  test("bands come only from the shown records", () => {
    expect(byRelation({ group: "people", search: "acme" }).map((group) => group.key)).toEqual([ava, null]);
  });

  test("is never a board's column field, so a kanban grouped by one falls back", () => {
    expect(boardFields(linked).map((field) => field.key)).not.toContain("people");
    expect(boardFields(linked).map((field) => field.key)).not.toContain("contact");
    const kanban = { ...defaultListState(organizationType), viewType: "kanban" as const, group: "contact" };
    expect(resolveListState(kanban, linked, context, today).group).toBe("kind");
  });

  test("a group by a field that holds several values keeps its column, so a row shows its other links; one value hides it", () => {
    expect(groupHidesColumn(linked, "people")).toBeNull();
    expect(groupHidesColumn(linked, "sectors")).toBeNull();
    expect(groupHidesColumn(linked, "contact")).toBe("contact");
    expect(groupHidesColumn(linked, "kind")).toBe("kind");
    expect(groupHidesColumn(linked, "founded")).toBeNull();
  });

  test("a table keeps a relation group", () => {
    expect(resolveListState(state({ group: "people" }), linked, context, today).group).toBe("people");
  });
});
