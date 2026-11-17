import { expect, test } from "vitest";
import { applicationType } from "../entities/applications.js";
import { organizationType } from "../entities/organizations.js";
import { type CustomFieldDefinition, resolveEntityType } from "../fields/custom-fields.js";
import { resolveListState } from "./apply.js";
import { columnFields, isDefaultColumns, toggleColumn, visibleFields } from "./columns.js";
import { listFieldsOf } from "./fields.js";
import { defaultListState } from "./state.js";

const base = { entityType: "organizations" } as const;
const definitions: CustomFieldDefinition[] = [
  { ...base, position: 0, id: "score", label: "Score", kind: "number", min: null, max: null, showInTable: true },
  { ...base, position: 1, id: "nickname", label: "Nickname", kind: "text", showInTable: false },
];
const fields = listFieldsOf(resolveEntityType(organizationType, definitions));
const keys = (shown: readonly { key: string }[]) => shown.map((field) => field.key);

test("every field with a cell can be a column, the title first; rich text cannot", () => {
  expect(keys(columnFields(fields))).toEqual(["name", "kind", "location", "score", "nickname"]);
});

test("null gives the built-ins plus custom fields with Show in table", () => {
  expect(keys(visibleFields(null, fields))).toEqual(["name", "kind", "location", "score"]);
});

test("a list gives its fields plus the title, in field order", () => {
  expect(keys(visibleFields(["nickname", "kind"], fields))).toEqual(["name", "kind", "nickname"]);
  expect(keys(visibleFields([], fields))).toEqual(["name"]);
});

test("unknown keys show nothing and resolve drops them", () => {
  expect(keys(visibleFields(["gone", "kind"], fields))).toEqual(["name", "kind"]);
  const resolved = resolveListState({ ...defaultListState(organizationType), columns: ["gone", "kind"] }, fields, { options: () => [] });
  expect(resolved.columns).toEqual(["kind"]);
});

test("a view whose chosen columns were all deleted shows the title alone, and reads as changed so it can be reset", () => {
  const resolved = resolveListState({ ...defaultListState(organizationType), columns: ["gone", "lost"] }, fields, { options: () => [] });
  expect(resolved.columns).toEqual([]);
  expect(keys(visibleFields(resolved.columns, fields))).toEqual(["name"]);
  expect(isDefaultColumns(resolved.columns, fields)).toBe(false);
});

test("hiding a column from the default writes the rest; showing it again goes back to null", () => {
  const hidden = toggleColumn(null, fields, "location");
  expect(hidden).toEqual(["kind", "score"]);
  expect(toggleColumn(hidden, fields, "location")).toBeNull();
});

test("showing a column keeps field order", () => {
  expect(toggleColumn(null, fields, "nickname")).toEqual(["kind", "location", "score", "nickname"]);
  expect(toggleColumn(["score"], fields, "kind")).toEqual(["kind", "score"]);
});

test("the title cannot be hidden", () => {
  expect(keys(visibleFields(toggleColumn(null, fields, "name"), fields))).toContain("name");
});

test("a list naming the default set reads as the default", () => {
  expect(isDefaultColumns(["location", "kind", "score"], fields)).toBe(true);
  expect(isDefaultColumns(["kind"], fields)).toBe(false);
  expect(isDefaultColumns(null, fields)).toBe(true);
});

test("a type can leave built-ins out of its default columns; they stay offered", () => {
  const fields = listFieldsOf(resolveEntityType(applicationType, []));
  const shown = visibleFields(null, fields).map((field) => field.key);
  expect(shown).not.toContain("referringOrganization");
  expect(shown).toContain("source");
  expect(columnFields(fields).map((field) => field.key)).toContain("referringOrganization");
});
