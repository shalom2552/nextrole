import { expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { contactType } from "../entities/contacts.js";
import { organizationType } from "../entities/organizations.js";
import { type CustomFieldDefinition, type CustomFieldSettings, resolveEntityType } from "../fields/custom-fields.js";
import { applicationType } from "../entities/applications.js";
import { applyListState, resolveListState } from "./apply.js";
import { boardFields, boardGroup, canBeBoard, listFieldsOf, openingSort } from "./fields.js";
import { defaultListState } from "./state.js";

const today = "2024-02-01";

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

test("Last Contact of Contacts and Applications is a column the list sorts and filters by date", () => {
  for (const type of [contactType, applicationType]) {
    const lastContact = listFieldsOf(resolveEntityType(type, [])).find((field) => field.key === "lastContact");
    expect([lastContact?.column, lastContact?.filter]).toEqual([true, "date"]);
    const record = (at: string | null) => ({ id: "r", createdAt: "", updatedAt: "", values: { lastContact: at } });
    const key = (at: string | null) => lastContact?.sortKey?.(record(at), { options: () => [] });
    expect(key("2026-11-17T10:00:00.000Z")).toBeGreaterThan(key("2026-11-16T10:00:00.000Z") as number);
    expect(key(null)).toBeNull();
  }
});

test("Contacts sort by Last Contact, either way, those never contacted last", () => {
  const fields = listFieldsOf(resolveEntityType(contactType, []));
  const contact = (name: string, lastContact: string | null) => ({ id: name, createdAt: "", updatedAt: "", values: { name, lastContact } });
  const records = [contact("Ada", "2026-11-10T09:00:00.000Z"), contact("Ben", null), contact("Cy", "2026-11-17T09:00:00.000Z"), contact("Dee", "2026-11-01T09:00:00.000Z")];
  const sorted = (direction: "asc" | "desc") =>
    applyListState(records, { ...defaultListState(contactType), sort: { field: "lastContact", direction } }, fields, { options: () => [] }, today).records.map((record) => record.id);

  expect(sorted("desc")).toEqual(["Cy", "Ada", "Dee", "Ben"]);
  expect(sorted("asc")).toEqual(["Dee", "Ada", "Cy", "Ben"]);
});

test("every list can sort, filter and group by when a record was last updated; it is no column", () => {
  const updated = fieldsOf([]).updatedAt;
  expect(updated?.label).toBe(copy.lists.state.updated);
  expect(updated?.field).toBeNull();
  expect([updated?.column, updated?.filter, updated?.text]).toEqual([false, "date", null]);
  expect(updated?.grouping?.byTime).toBe(true);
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

test("a board can group by single selects and checkboxes only", () => {
  const fields = listFieldsOf(
    resolveEntityType(organizationType, [
      custom("tags", { kind: "list", list: "locations", several: true }),
      custom("pick", { kind: "list", list: "locations", several: false }),
      custom("remote", { kind: "checkbox" }),
      custom("score", { kind: "number", min: null, max: null }),
      custom("contact", { kind: "relation", target: "contacts", several: false }),
    ]),
  );
  expect(boardFields(fields).map((field) => field.key)).toEqual(["kind", "location", "pick", "remote"]);
});

test("a list can be a board only with a field to make its columns", () => {
  const contacts = listFieldsOf(resolveEntityType(contactType, []));
  expect(canBeBoard(contacts)).toBe(true);
  expect(canBeBoard(contacts.filter((field) => !field.grouping))).toBe(false);
});

test("Applications open their board on Stage; other types mark no board default", () => {
  const marked = (fields: ReturnType<typeof listFieldsOf>) => fields.filter((field) => field.boardDefault).map((field) => field.key);
  expect(marked(listFieldsOf(resolveEntityType(applicationType, [])))).toEqual(["stage"]);
  expect(marked(listFieldsOf(resolveEntityType(organizationType, [])))).toEqual([]);
});

test("a board groups by the field asked for when it can, else by the type's board default, else by its first board field", () => {
  const applications = listFieldsOf(resolveEntityType(applicationType, []));
  expect(boardGroup(applications, "role")).toBe("role");
  expect(boardGroup(applications, null)).toBe("stage");
  expect(boardGroup(applications, "notes")).toBe("stage");
  expect(boardGroup(listFieldsOf(resolveEntityType(organizationType, [])), null)).toBe("kind");
  expect(boardGroup(listFieldsOf(resolveEntityType(contactType, [])).filter((field) => !field.grouping), null)).toBeNull();
});
