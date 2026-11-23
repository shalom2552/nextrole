import { describe, expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { organizationType } from "../entities/organizations.js";
import { type CustomFieldDefinition, type CustomFieldSettings, resolveEntityType } from "../fields/custom-fields.js";
import type { EntityRecord } from "../fields/entity-values.js";
import type { Option } from "../option-lists/definition.js";
import { applyListState, resolveListState } from "./apply.js";
import { listFieldsOf } from "./fields.js";
import type { ListContext } from "./kinds.js";
import { defaultListState, type ListState } from "./state.js";

const today = "2024-02-01";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [employer, agency, staffing, health, gone] = [1, 2, 3, 11, 99].map(uuid) as [string, string, string, string, string];

const custom = (id: string, settings: CustomFieldSettings): CustomFieldDefinition => ({
  id,
  entityType: "organizations",
  label: id,
  position: 0,
  showInTable: false,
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
const context: ListContext = { options: (list) => lists[list] ?? [] };

let next = 0;
function record(name: string, values: Record<string, unknown> = {}): EntityRecord {
  next += 1;
  return { id: `id-${String(next).padStart(3, "0")}`, createdAt: "", updatedAt: "", values: { name, ...values } };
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

test("single and multi selects and checkboxes group; other kinds do not", () => {
  expect(fields.filter((field) => field.grouping).map((field) => field.key)).toEqual(["kind", "location", "remote", "sectors"]);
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
  for (const group of ["gone", "contact", "score", "name"]) {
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
  expect(byKey.contact?.options).toBeNull();
});
