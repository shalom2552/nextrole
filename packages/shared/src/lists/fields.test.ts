import { expect, test } from "vitest";
import { contactType } from "../entities/contacts.js";
import { organizationType } from "../entities/organizations.js";
import { type CustomFieldDefinition, type CustomFieldSettings, resolveEntityType } from "../fields/custom-fields.js";
import { listFieldsOf } from "./fields.js";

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
  expect(fields.filter((field) => !field.column).map((field) => field.key)).toEqual(["notes"]);
});
