import { expect, test } from "vitest";
import { organizationType } from "../entities/organizations.js";
import { type CustomFieldDefinition, resolveEntityType } from "../fields/custom-fields.js";
import type { EntityRecord } from "../fields/entity-values.js";
import type { Option } from "../option-lists/definition.js";
import { applyListState } from "./apply.js";
import { cutListResult } from "./cut.js";
import { listFieldsOf } from "./fields.js";
import { noneGroupKey } from "./groups.js";
import type { ListContext } from "./kinds.js";
import { defaultListState, type ListState } from "./state.js";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [employer, agency, staffing, health, fin] = [1, 2, 3, 11, 12].map(uuid) as [string, string, string, string, string];

const definitions: CustomFieldDefinition[] = [
  { id: "founded", entityType: "organizations", label: "Founded", position: 1, showInTable: false, showOnCards: false, showOnCalendar: false, kind: "date", time: false },
  { id: "sectors", entityType: "organizations", label: "Sectors", position: 0, showInTable: false, showOnCards: false, showOnCalendar: false, kind: "list", list: "sectors", several: true },
];
const fields = listFieldsOf(resolveEntityType(organizationType, definitions));

const option = (id: string, name: string, position: number): Option => ({ id, name, position, color: "gray", extras: {} });
const lists: Record<string, Option[]> = {
  "organization-kinds": [option(employer, "Employer", 0), option(agency, "Agency", 1), option(staffing, "Staffing", 2)],
  sectors: [option(health, "Healthcare", 0), option(fin, "Fintech", 1)],
};
const context: ListContext = { options: (list) => lists[list] ?? [], linked: () => [] };

let next = 0;
function record(name: string, values: Record<string, unknown> = {}): EntityRecord {
  next += 1;
  return { id: `id-${String(next).padStart(3, "0")}`, createdAt: "", updatedAt: "", archivedAt: null, values: { name, ...values } };
}

const records = [
  record("Acme", { kind: employer, sectors: [health, fin] }),
  record("Bolt", { kind: agency, sectors: [fin] }),
  record("Crux", { kind: employer }),
  record("Dyad", { kind: employer, sectors: [health] }),
  record("Echo", { kind: agency }),
  record("Fern"),
];

const state = (patch: Partial<ListState>): ListState => ({ ...defaultListState(organizationType), ...patch });
const today = "2024-02-01";
const cut = (patch: Partial<ListState>, show: number) => cutListResult(applyListState(records, state(patch), fields, context, today), { state: state(patch), fields, context, today }, show);
const named = (rows: readonly EntityRecord[]) => rows.map((row) => row.values.name);
const summary = (patch: Partial<ListState>, show: number) => {
  const { groups, ...counts } = cut(patch, show);
  return { ...counts, groups: groups.map(({ key, label, count, rows }) => ({ key, label, count, rows: named(rows) })) };
};

test("a table keeps the first rows in list order, with the full count of what matched and of the type", () => {
  expect(summary({}, 2)).toEqual({ matched: 6, total: 6, groups: [{ key: null, label: null, count: 6, rows: ["Acme", "Bolt"] }] });
  expect(summary({ search: "acme" }, 2)).toEqual({ matched: 1, total: 6, groups: [{ key: null, label: null, count: 1, rows: ["Acme"] }] });
  expect(summary({}, 20).groups[0]?.rows).toEqual(["Acme", "Bolt", "Crux", "Dyad", "Echo", "Fern"]);
});

test("a grouped table keeps the first rows in band order, each band with its full count, and leaves out bands it shows no row of", () => {
  expect(summary({ group: "kind" }, 4)).toEqual({
    matched: 6,
    total: 6,
    groups: [
      { key: employer, label: "Employer", count: 3, rows: ["Acme", "Crux", "Dyad"] },
      { key: agency, label: "Agency", count: 2, rows: ["Bolt"] },
    ],
  });
  expect(summary({ group: "kind" }, 20).groups.map(({ key, count }) => ({ key, count }))).toEqual([
    { key: employer, count: 3 },
    { key: agency, count: 2 },
    { key: null, count: 1 },
  ]);
});

test("a row in several bands counts once in matched and once in each band it shows in", () => {
  const { matched, groups } = summary({ group: "sectors" }, 3);
  expect(matched).toBe(6);
  expect(groups).toEqual([
    { key: health, label: "Healthcare", count: 2, rows: ["Acme", "Dyad"] },
    { key: fin, label: "Fintech", count: 2, rows: ["Acme"] },
  ]);
});

test("a board keeps every column with its full count and the first cards of each", () => {
  expect(summary({ viewType: "kanban", group: "kind" }, 2)).toEqual({
    matched: 6,
    total: 6,
    groups: [
      { key: employer, label: "Employer", count: 3, rows: ["Acme", "Crux"] },
      { key: agency, label: "Agency", count: 2, rows: ["Bolt", "Echo"] },
      { key: staffing, label: "Staffing", count: 0, rows: [] },
      { key: null, label: expect.any(String), count: 1, rows: ["Fern"] },
    ],
  });
});

test("a board column the view hides keeps its count and sends no cards", () => {
  const { groups } = summary({ viewType: "kanban", group: "kind", hiddenColumns: [agency, noneGroupKey] }, 5);
  expect(groups.map(({ key, count, rows }) => ({ key, count, rows }))).toEqual([
    { key: employer, count: 3, rows: ["Acme", "Crux", "Dyad"] },
    { key: agency, count: 2, rows: [] },
    { key: staffing, count: 0, rows: [] },
    { key: null, count: 1, rows: [] },
  ]);
});

test("nothing matched is no band at all on a table", () => {
  expect(summary({ filters: [{ field: "kind", type: "options", ids: [staffing] }] }, 5)).toEqual({ matched: 0, total: 6, groups: [] });
});

test("a calendar starts at today, then the days after, then the most recent past, and undated last", () => {
  const dated = [
    record("Old", { founded: "2024-01-01" }),
    record("Recent", { founded: "2024-01-31" }),
    record("None"),
    record("Later", { founded: "2024-03-01" }),
    record("Today", { founded: today }),
  ];
  const calendar = state({ viewType: "calendar", calendarField: "founded" });
  const parts = { state: calendar, fields, context, today };
  const rowsOf = (show: number) => named(cutListResult(applyListState(dated, calendar, fields, context, today), parts, show).groups[0]?.rows ?? []);
  expect(rowsOf(5)).toEqual(["Today", "Later", "Recent", "Old", "None"]);
  expect(rowsOf(3)).toEqual(["Today", "Later", "Recent"]);
});
