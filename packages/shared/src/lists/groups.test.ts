import { afterEach, describe, expect, test, vi } from "vitest";
import { copy } from "../copy/index.js";
import { applicationType } from "../entities/applications.js";
import { contactType } from "../entities/contacts.js";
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
  expect(colors({ group: "kind" })).toEqual([
    { list: "organization-kinds", color: "gray" },
    { list: "organization-kinds", color: "gray" },
    { list: "organization-kinds", color: "gray" },
    undefined,
  ]);
  expect(colors({ group: "remote" })).toEqual([undefined, undefined]);
  expect(colors({})).toEqual([undefined]);
});

test("a record holding an option since deleted sits in the No group", () => {
  expect(grouped([records[4] as EntityRecord], { group: "kind" }).at(-1)).toEqual({ key: null, label: copy.lists.state.noValue(copy.terms.kind.title.one), names: ["Umbrella"] });
});

test("rows inside each group follow the sort, and the group order ignores it", () => {
  const sorted = grouped(records, { group: "kind", sort: { field: "kind", direction: "desc" } });
  expect(sorted.map((group) => group.key)).toEqual([employer, agency, staffing, null]);
  expect(grouped(records, { group: "kind", sort: { field: "name", direction: "desc" } }).map((group) => group.names)).toEqual([
    ["Acme"],
    ["Initech", "Globex"],
    [],
    ["Umbrella", "Hooli"],
  ]);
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
  expect(dropValue("kind")?.(employer)).toBe(employer);
  expect(dropValue("kind")?.(null)).toBeNull();
  expect(dropValue("remote")?.("checked")).toBe(true);
  expect(dropValue("remote")?.(null)).toBe(false);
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
    expect(resolveListState(state({ group }), fields, context).group, group).toBeNull();
    expect(grouped(records, { group }), group).toEqual([{ key: null, label: null, names: ["Acme", "Globex", "Hooli", "Initech", "Umbrella"] }]);
  }
  expect(resolveListState(state({ group: "remote" }), fields, context).group).toBe("remote");
  expect(resolveListState(state({ group: "remote" }), changed, context).group).toBeNull();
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
  const byMonth = (rows: readonly EntityRecord[], patch: Partial<ListState>, list = dated, base = state({})) =>
    applyListState(rows, { ...base, ...patch }, list, context, today).groups.map((group) => ({
      key: group.key,
      label: group.label,
      names: group.rows.map((row) => row.values.role ?? row.values.name),
    }));

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("groups a day-only date by month, newest month first across a year end, with no date last", () => {
    const rows = [
      record("Acme", { founded: "2025-12-31" }),
      record("Globex", { founded: "2026-01-01" }),
      record("Hooli", { founded: "2025-12-05" }),
      record("Initech"),
      record("Umbrella", { founded: "2026-11-23" }),
      record("Wayne", { founded: null }),
    ];
    expect(byMonth(rows, { group: "founded" })).toEqual([
      { key: "2026-11", label: "November 2026", names: ["Umbrella"] },
      { key: "2026-01", label: "January 2026", names: ["Globex"] },
      { key: "2025-12", label: "December 2025", names: ["Acme", "Hooli"] },
      { key: null, label: copy.lists.state.noValue("founded"), names: ["Initech", "Wayne"] },
    ]);
  });

  test("runs the months the way the list is sorted by that date, and newest first under any other sort", () => {
    const rows = [record("Acme", { founded: "2026-01-20" }), record("Hooli", { founded: "2026-01-02" }), record("Globex", { founded: "2025-12-31" })];
    const none = { key: null, label: copy.lists.state.noValue("founded"), names: [] };
    expect(byMonth(rows, { group: "founded", sort: { field: "founded", direction: "asc" } })).toEqual([
      { key: "2025-12", label: "December 2025", names: ["Globex"] },
      { key: "2026-01", label: "January 2026", names: ["Hooli", "Acme"] },
      none,
    ]);
    expect(byMonth(rows, { group: "founded", sort: { field: "founded", direction: "desc" } }).map((group) => group.key)).toEqual(["2026-01", "2025-12", null]);
    expect(byMonth(rows, { group: "founded", sort: { field: "name", direction: "asc" } })).toEqual([
      { key: "2026-01", label: "January 2026", names: ["Acme", "Hooli"] },
      { key: "2025-12", label: "December 2025", names: ["Globex"] },
      none,
    ]);
  });

  test("groups by when a record was last updated, by month", () => {
    vi.stubEnv("TZ", "UTC");
    const touched = (name: string, updatedAt: string): EntityRecord => ({ ...record(name), updatedAt });
    const rows = [touched("Acme", "2026-10-30T09:00:00.000Z"), touched("Globex", "2026-11-02T09:00:00.000Z")];
    expect(fields.find((field) => field.key === "updatedAt")?.grouping).not.toBeNull();
    expect(byMonth(rows, { group: "updatedAt" }, fields).map(({ key, names }) => ({ key, names }))).toEqual([
      { key: "2026-11", names: ["Globex"] },
      { key: "2026-10", names: ["Acme"] },
      { key: null, names: [] },
    ]);
  });

  test.each([
    ["America/New_York", [
      { key: "2026-01", label: "January 2026", names: ["Late"] },
      { key: "2025-12", label: "December 2025", names: ["Early", "Edge"] },
    ]],
    ["Asia/Tokyo", [
      { key: "2026-01", label: "January 2026", names: ["Early", "Edge", "Late"] },
    ]],
  ])("groups a date and time by its month in the local zone (%s)", (zone, months) => {
    vi.stubEnv("TZ", zone);
    const rows = [
      record("Early", { met: "2025-12-31T20:00:00.000Z" }),
      record("Edge", { met: "2026-01-01T03:00:00.000Z" }),
      record("Late", { met: "2026-01-01T12:00:00.000Z" }),
      record("Never", { met: "not a date" }),
    ];
    expect(byMonth(rows, { group: "met" })).toEqual([...months, { key: null, label: copy.lists.state.noValue("met"), names: ["Never"] }]);
  });

  test.each([
    ["America/New_York", ["2026-01", "2025-12", "2025-12"]],
    ["Asia/Tokyo", ["2026-01", "2026-01", "2026-01"]],
  ])("groups a date and time by its month in the list's time zone (%s), not the zone the code runs in", (timeZone, months) => {
    vi.stubEnv("TZ", "UTC");
    const rows = [
      record("Early", { met: "2025-12-31T20:00:00.000Z" }),
      record("Edge", { met: "2026-01-01T03:00:00.000Z" }),
      record("Late", { met: "2026-01-01T12:00:00.000Z" }),
    ];
    const groups = applyListState(rows, { ...state({}), group: "met" }, dated, { ...context, timeZone }, today).groups;
    const monthOf = (name: string) => groups.find((group) => group.rows.some((row) => row.values.name === name))?.key;
    expect(["Late", "Edge", "Early"].map(monthOf)).toEqual(months);
  });

  test("groups the computed Applied and Last Contact by month; Applied's no-date group reads as on the record", () => {
    vi.stubEnv("TZ", "UTC");
    const applications = listFieldsOf(resolveEntityType(applicationType, []));
    const rows = [
      record("x", { role: "Designer", applied: "2026-11-02T09:00:00.000Z", lastContact: "2026-10-30T09:00:00.000Z" }),
      record("x", { role: "Engineer", applied: null, lastContact: null }),
    ];
    const base = defaultListState(applicationType);
    expect(byMonth(rows, { group: "applied" }, applications, base)).toEqual([
      { key: "2026-11", label: "November 2026", names: ["Designer"] },
      { key: null, label: copy.records.applied.none, names: ["Engineer"] },
    ]);
    expect(byMonth(rows, { group: "lastContact" }, applications, base).map((group) => group.label)).toEqual([
      "October 2026",
      copy.lists.state.noValue(copy.terms.lastContact.title),
    ]);
    const contacts = listFieldsOf(resolveEntityType(contactType, []));
    expect(contacts.find((field) => field.key === "lastContact")?.grouping).not.toBeNull();
  });

  test("a group by a date survives a saved view's round trip", () => {
    const stored = JSON.parse(JSON.stringify({ ...state({}), group: "founded" }));
    const read = readStoredState(stored, organizationType);
    expect(resolveListState(read, dated, context).group).toBe("founded");
    expect(byMonth([record("Acme", { founded: "2026-03-01" })], read).map((group) => group.label)).toEqual(["March 2026", copy.lists.state.noValue("founded")]);
  });

  test("is never a board's column field, so a kanban grouped by one falls back", () => {
    expect(boardFields(dated).map((field) => field.key)).not.toContain("founded");
    expect(boardFields(listFieldsOf(resolveEntityType(applicationType, []))).map((field) => field.key)).not.toContain("applied");
    const kanban = { ...defaultListState(applicationType), viewType: "kanban" as const, group: "applied" };
    expect(resolveListState(kanban, listFieldsOf(resolveEntityType(applicationType, [])), context).group).toBe("stage");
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
    expect(byRelation({ group: "contact", sort: { field: "contact", direction: "desc" } }).map((group) => group.label)).toEqual([
      "eli Brandt",
      "Dana Cole",
      copy.lists.state.noValue("contact"),
    ]);
    expect(byRelation({ group: "contact", sort: { field: "name", direction: "desc" } }).map((group) => group.key)).toEqual([dana, eli, null]);
  });

  test("bands come only from the shown records", () => {
    expect(byRelation({ group: "people", search: "acme" }).map((group) => group.key)).toEqual([ava, null]);
  });

  test("is never a board's column field, so a kanban grouped by one falls back", () => {
    expect(boardFields(linked).map((field) => field.key)).not.toContain("people");
    expect(boardFields(linked).map((field) => field.key)).not.toContain("contact");
    const kanban = { ...defaultListState(organizationType), viewType: "kanban" as const, group: "contact" };
    expect(resolveListState(kanban, linked, context).group).toBe("kind");
  });

  test("a group by a field that holds several values keeps its column, so a row shows its other links; one value hides it", () => {
    expect(groupHidesColumn(linked, "people")).toBeNull();
    expect(groupHidesColumn(linked, "sectors")).toBeNull();
    expect(groupHidesColumn(linked, "contact")).toBe("contact");
    expect(groupHidesColumn(linked, "kind")).toBe("kind");
    expect(groupHidesColumn(linked, "founded")).toBeNull();
  });

  test("a table keeps a relation group", () => {
    expect(resolveListState(state({ group: "people" }), linked, context).group).toBe("people");
  });
});
