import { describe, expect, test } from "vitest";
import { type CustomFieldDefinition, customFieldKinds, type ResolvedField, resolveEntityType } from "../fields/custom-fields.js";
import type { EntityRecord } from "../fields/entity-values.js";
import { fixedListOf, fixedLists } from "../fixed-lists.js";
import { entityTypes } from "../registry.js";
import { applyListState } from "./apply.js";
import { type ListField, listFieldsOf } from "./fields.js";
import type { FilterType, ListFilter } from "./filters.js";
import { type ListContext, linkedRecordsOf } from "./kinds.js";
import { defaultListState, parseListState } from "./state.js";

const today = "2024-02-01";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const list = uuid(900);
const optionsContext: ListContext = {
  linked: () => [],
  options: () => [
    { id: uuid(901), name: "First", position: 0, color: "gray", extras: {} },
    { id: uuid(902), name: "Second", position: 1, color: "gray", extras: {} },
  ],
};

function customFields(entityType: (typeof entityTypes)[number]["slug"]): CustomFieldDefinition[] {
  const base = { entityType, position: 0, showInTable: true, showOnCards: false, showOnCalendar: false };
  return customFieldKinds.flatMap((kind, index): CustomFieldDefinition[] => {
    const field = { ...base, id: uuid(index * 2 + 1), label: `Custom ${kind}` };
    const other = { ...base, id: uuid(index * 2 + 2), label: `Custom ${kind} 2` };
    switch (kind) {
      case "number":
        return [{ ...field, kind, min: null, max: null }];
      case "date":
        return [
          { ...field, kind, time: false },
          { ...other, kind, time: true },
        ];
      case "list":
        return [
          { ...field, kind, list, several: false },
          { ...other, kind, list, several: true },
        ];
      case "relation":
        return [
          { ...field, kind, target: "contacts", several: false },
          { ...other, kind, target: "contacts", several: true },
        ];
      default:
        return [{ ...field, kind }];
    }
  });
}

const sampleValues: Record<string, [unknown, unknown]> = {
  text: ["a", "b"],
  longText: ["a", "b"],
  url: ["https://a.example", "https://b.example"],
  email: ["a@example.com", "b@example.com"],
  phone: ["+1 555 000 0001", "+1 555 000 0002"],
  richText: [{ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "a" }] }] }, null],
  number: [1, 2],
  date: ["2024-01-01", "2024-01-02"],
  checkbox: [true, false],
  singleOption: [uuid(901), uuid(902)],
  multiOption: [[uuid(901)], [uuid(902), uuid(901)]],
  relation: [uuid(801), uuid(802)],
  recordLinks: [
    [{ type: "contacts", id: uuid(801) }],
    [
      { type: "contacts", id: uuid(802) },
      { type: "contacts", id: uuid(801) },
    ],
  ],
  salary: [
    { amount: 1, period: "year" },
    { amount: 1, period: "month" },
  ],
  followUp: [
    { at: "2024-01-01T00:00:00.000Z", timed: false, note: null },
    { at: "2024-01-02T12:00:00.000Z", timed: true, note: "b" },
  ],
  reminder: [
    { at: "2024-01-01T00:00:00.000Z", timed: false, repeat: "never", days: [], anchor: null },
    { at: "2024-01-02T12:00:00.000Z", timed: true, repeat: "weekly", days: [0, 3], anchor: null },
  ],
  fixedOption: ["", ""],
};

test("the types cover every field kind", () => {
  const kinds = entityTypes.flatMap((entityType) => resolveEntityType(entityType, customFields(entityType.slug)).fields.map((field) => field.kind));
  expect(new Set(kinds)).toEqual(new Set(Object.keys(sampleValues)));
});

function sampleOf(field: ResolvedField, n: 0 | 1): unknown {
  if (field.kind === "fixedOption") return fixedListOf(field.fixedList).values[n]?.value;
  const value = sampleValues[field.kind]?.[n];
  return field.kind === "relation" && field.several ? [value] : value;
}

const sampleFilter: { [T in FilterType]: (field: string) => ListFilter } = {
  number: (field) => ({ field, type: "number", op: "between", from: 0, to: 1 }),
  date: (field) => ({ field, type: "date", op: "before", date: "2024-01-02" }),
  options: (field) => ({ field, type: "options", ids: [uuid(901), uuid(801)] }),
  checkbox: (field) => ({ field, type: "checkbox", checked: true }),
  fixed: (field) => ({ field, type: "fixed", values: [...new Set(fixedLists.flatMap((fixed) => fixed.values.map((entry) => entry.value)))] }),
};

test("the types cover every filter", () => {
  const filters = entityTypes.flatMap((entityType) => listFieldsOf(resolveEntityType(entityType, customFields(entityType.slug))).map((field) => field.filter));
  expect(new Set(filters.filter((filter) => filter !== null))).toEqual(new Set(Object.keys(sampleFilter)));
});

describe.each(entityTypes)("$slug", (entityType) => {
  const type = resolveEntityType(entityType, customFields(entityType.slug));
  const fields = listFieldsOf(type);
  const records: EntityRecord[] = ([0, 1, 2] as const).map((n) => ({
    id: uuid(700 + n),
    createdAt: "",
    updatedAt: `2024-01-0${n + 1}T12:00:00.000Z`,
    archivedAt: null,
    values: Object.fromEntries(type.fields.map((field) => [field.key, n === 2 ? null : sampleOf(field, n)])),
    related: { [uuid(801)]: { id: uuid(801), title: "Dana", oneLine: "Dana", archived: false }, [uuid(802)]: { id: uuid(802), title: "Eli", oneLine: "Eli", archived: false } },
  }));
  const context: ListContext = { ...optionsContext, linked: linkedRecordsOf(records) };

  test("every searchable key has text", () => {
    for (const key of type.searchable) expect(fields.find((field) => field.key === key)?.text, key).toBeTypeOf("function");
  });

  test("the title field is sortable", () => {
    const title = fields.find((field) => field.key === type.titleField);
    expect(title?.title).toBe(true);
    expect(title?.sortKey).toBeTypeOf("function");
  });

  test("the default state parses", () => {
    expect(parseListState(defaultListState(type), type)).toEqual({ ok: true, value: defaultListState(type) });
  });

  test("applyListState searches and sorts by every sortable field", () => {
    const state = defaultListState(type);
    expect(applyListState(records, { ...state, search: "a" }, fields, context, today).total).toBe(3);
    for (const field of fields.filter((candidate) => candidate.sortKey && candidate.field)) {
      for (const direction of ["asc", "desc"] as const) {
        const result = applyListState(records, { ...state, sort: { field: field.key, direction } }, fields, context, today);
        expect(result.records, field.key).toHaveLength(3);
        const afloat = result.records.filter((record) => !field.sinks?.(record));
        expect(afloat.at(-1)?.id, `${field.key} ${direction}: empty last`).toBe(uuid(702));
        expect(
          result.records.slice(afloat.length).every((record) => field.sinks?.(record)),
          `${field.key} ${direction}: done last`,
        ).toBe(true);
      }
    }
  });

  const filterable = fields.filter((field): field is ListField & { filter: FilterType } => field.filter !== null);

  test("applyListState filters by every filterable field, and never matches the empty record", () => {
    for (const field of filterable) {
      const filters = [sampleFilter[field.filter](field.key)];
      const result = applyListState(records, { ...defaultListState(type), filters }, fields, context, today);
      expect(
        result.records.map((found) => found.id),
        field.key,
      ).toContain(uuid(700));
      expect(
        result.records.map((found) => found.id),
        field.key,
      ).not.toContain(uuid(702));
    }
  });

  test("every options filter knows its options", () => {
    for (const field of filterable.filter((candidate) => candidate.filter === "options")) expect(field.options, field.key).toBeTypeOf("function");
  });

  test("applyListState groups by every groupable field, every record in a group, counted once, the empty record in the last group", () => {
    const groupable = fields.filter((field) => field.grouping && field.field);
    for (const field of groupable) expect(["checkbox", "singleOption", "multiOption", "fixedOption", "date", "followUp", "reminder", "relation"], field.key).toContain(field.field?.kind);
    for (const field of groupable) {
      const { groups, records: shown } = applyListState(records, { ...defaultListState(type), group: field.key }, fields, context, today);
      expect(new Set(groups.flatMap((group) => group.rows.map((row) => row.id))), field.key).toEqual(new Set(records.map((record) => record.id)));
      expect(shown, field.key).toHaveLength(3);
      expect(groups.at(-1)?.key, field.key).toBeNull();
      expect(
        groups.at(-1)?.rows.map((row) => row.id),
        field.key,
      ).toContain(uuid(702));
    }
  });
});
