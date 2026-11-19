import { expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { contactType } from "../entities/contacts.js";
import { organizationType } from "../entities/organizations.js";
import { type CustomFieldDefinition, type CustomFieldSettings, resolveEntityType } from "../fields/custom-fields.js";
import { applicationType } from "../entities/applications.js";
import { resolveListState } from "./apply.js";
import { listFieldsOf, openingSort } from "./fields.js";
import { defaultListState } from "./state.js";

const custom = (id: string, settings: CustomFieldSettings): CustomFieldDefinition => ({
  id,
  entityType: "organizations",
  label: id,
  position: 0,
  showInTable: false,
  ...settings,
});

const fieldsOf = (definitions: CustomFieldDefinition[]) =>
  Object.fromEntries(listFieldsOf(resolveEntityType(organizationType, definitions)).map((field) => [field.key, field]));

test("richText and multiOption are unsortable", () => {
  const fields = fieldsOf([custom("tags", { kind: "list", list: "locations", several: true })]);
  expect(fields.notes?.sortKey).toBeNull();
  expect(fields.tags?.sortKey).toBeNull();
  expect(fields.kind?.sortKey).not.toBeNull();
});

test("a relation sorts only when it holds one record", () => {
  const fields = fieldsOf([
    custom("one", { kind: "relation", target: "contacts", several: false }),
    custom("many", { kind: "relation", target: "contacts", several: true }),
  ]);
  expect(fields.one?.sortKey).not.toBeNull();
  expect(fields.many?.sortKey).toBeNull();
});

test("only searchable fields get text", () => {
  const fields = fieldsOf([custom("score", { kind: "number", min: null, max: null }), custom("site", { kind: "url" })]);
  expect(fields.name?.text).not.toBeNull();
  expect(fields.kind?.text).toBeNull();
  expect(fields.location?.text).not.toBeNull();
  expect(fields.site?.text).not.toBeNull();
  expect(fields.score?.text).toBeNull();
});

test("the title field is marked and rich text has no column", () => {
  const fields = listFieldsOf(resolveEntityType(contactType, []));
  expect(fields.filter((field) => field.title).map((field) => field.key)).toEqual(["name"]);
  expect(fields.filter((field) => !field.column).map((field) => field.key)).toEqual(["notes", "updatedAt"]);
});

test("every list can sort by when a record was last updated; it is no column, filter or group", () => {
  const updated = fieldsOf([]).updatedAt;
  expect(updated?.label).toBe(copy.lists.state.updated);
  expect(updated?.field).toBeNull();
  expect([updated?.column, updated?.filter, updated?.grouping, updated?.text]).toEqual([false, null, null, null]);
  const record = (updatedAt: string) => ({ id: "r", createdAt: "", updatedAt, values: {} });
  const key = (updatedAt: string) => updated?.sortKey?.(record(updatedAt), { options: () => [] }) as number;
  expect(key("2026-11-17T10:00:00Z")).toBeGreaterThan(key("2026-11-16T10:00:00Z"));
});

test("a list falls back to the order it opens on: Applications to the most recently updated, others to the title", () => {
  const applications = listFieldsOf(resolveEntityType(applicationType, []));
  expect(openingSort(applications)).toEqual({ field: "updatedAt", direction: "desc" });
  expect(openingSort(listFieldsOf(resolveEntityType(contactType, [])))).toEqual({ field: "name", direction: "asc" });
  const state = { ...defaultListState(applicationType), sort: { field: "gone", direction: "asc" as const } };
  expect(resolveListState(state, applications, { options: () => [] }).sort).toEqual({ field: "updatedAt", direction: "desc" });
});
