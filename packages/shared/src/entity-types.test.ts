import { expect, test } from "vitest";
import { applicationType } from "./entities/applications.js";
import { contactType } from "./entities/contacts.js";
import { interactionType } from "./entities/interactions.js";
import { noteType } from "./entities/notes.js";
import { organizationType } from "./entities/organizations.js";
import { defineEntityType, type EntitySlugOf, type EntityType, isStoredField } from "./entity-types.js";
import { type EntityParts, entityTypes } from "./registry.js";

const fixtureTypes = [
  defineEntityType({
    slug: "organizations",
    labels: { title: { one: "Organization", many: "Organizations" }, sentence: { one: "organization", many: "organizations" } },
    titleField: "name",
    fields: [{ key: "name", label: "Name", kind: "text" }],
    searchable: ["name"],
    recordPage: { facts: [] },
    capabilities: { taggable: true, linkable: true, inNav: true, savedViews: true },
  }),
  defineEntityType({
    slug: "contacts",
    labels: { title: { one: "Contact", many: "Contacts" }, sentence: { one: "contact", many: "contacts" } },
    titleField: "name",
    fields: [{ key: "name", label: "Name", kind: "text" }],
    searchable: ["name"],
    recordPage: { facts: [] },
    capabilities: { taggable: true, linkable: true, inNav: true, savedViews: true },
  }),
] as const;
type FixtureSlug = EntitySlugOf<typeof fixtureTypes>;

test("parts must cover every entity type, and only those", () => {
  const complete: EntityParts<number, FixtureSlug> = { organizations: 1, contacts: 2 };

  // @ts-expect-error a type missing its part
  const missing: EntityParts<number, FixtureSlug> = { organizations: 1 };

  // @ts-expect-error a part for a slug that is not an entity type
  const unknown: EntityParts<number, FixtureSlug> = { organizations: 1, contacts: 2, people: 3 };

  expect([complete, missing, unknown]).toHaveLength(3);
});

const shapeBase = {
  slug: "applications",
  labels: { title: { one: "Application", many: "Applications" }, sentence: { one: "application", many: "applications" } },
  capabilities: { taggable: true, linkable: true, inNav: true, savedViews: true },
} as const;

test("title and searchable fields must be declared fields", () => {
  defineEntityType({
    ...shapeBase,
    // @ts-expect-error title field not among the fields
    titleField: "title",
    fields: [{ key: "roleTitle", label: "Role title", kind: "text" }],
    searchable: ["roleTitle"],
    recordPage: { facts: [] },
  });

  defineEntityType({
    ...shapeBase,
    titleField: "roleTitle",
    fields: [{ key: "roleTitle", label: "Role title", kind: "text" }],
    // @ts-expect-error searchable field not among the fields
    searchable: ["roleTitle", "salary"],
    recordPage: { facts: [] },
  });
});

test("a record page places only declared fields", () => {
  defineEntityType({
    ...shapeBase,
    titleField: "roleTitle",
    fields: [{ key: "roleTitle", label: "Role title", kind: "text" }],
    searchable: ["roleTitle"],
    // @ts-expect-error a fact not among the fields
    recordPage: { facts: ["salary"] },
  });

  defineEntityType({
    ...shapeBase,
    titleField: "roleTitle",
    fields: [{ key: "roleTitle", label: "Role title", kind: "text" }],
    searchable: ["roleTitle"],
    // @ts-expect-error notes not among the fields
    recordPage: { facts: [], notes: "notes" },
  });
});

test("only date, Follow-Up and Reminder fields take a date role", () => {
  const type = defineEntityType({
    ...shapeBase,
    titleField: "roleTitle",
    fields: [
      { key: "roleTitle", label: "Role title", kind: "text" },
      { key: "closes", label: "Closes", kind: "date", role: "due" },
      { key: "followUp", label: "Follow-up", kind: "followUp", role: "due" },
      { key: "reminder", label: "Reminder", kind: "reminder", role: "start" },
      // @ts-expect-error a role on a non-date field
      { key: "salary", label: "Salary", kind: "number", role: "start" },
      // @ts-expect-error a role that is no date role
      { key: "opens", label: "Opens", kind: "date", role: "soon" },
    ],
    searchable: ["roleTitle"],
    recordPage: { facts: [] },
  });

  expect(type.fields).toHaveLength(6);
});

test("every date role sits on a stored field, and a type with an end has exactly one start", () => {
  for (const type of entityTypes) {
    const roles = type.fields.flatMap((field) => (field.role ? [{ role: field.role, stored: isStoredField(field) }] : []));
    expect(
      roles.filter((role) => !role.stored),
      type.slug,
    ).toEqual([]);
    if (roles.some(({ role }) => role === "end"))
      expect(
        roles.filter(({ role }) => role === "start"),
        type.slug,
      ).toHaveLength(1);
  }
});

test("Follow-Ups and Reminders are due dates, and an Interaction's date is its start", () => {
  const rolesOf = (type: EntityType) => Object.fromEntries(type.fields.flatMap((field) => (field.role ? [[field.key, field.role]] : [])));

  expect(rolesOf(applicationType)).toEqual({ followUp: "due" });
  expect(rolesOf(contactType)).toEqual({ followUp: "due" });
  expect(rolesOf(noteType)).toEqual({ reminder: "due" });
  expect(rolesOf(interactionType)).toEqual({ occurredAt: "start" });
  expect(rolesOf(organizationType)).toEqual({});
});

test("option fields name their Option list; other fields cannot", () => {
  const type = defineEntityType({
    ...shapeBase,
    titleField: "roleTitle",
    fields: [
      { key: "roleTitle", label: "Role title", kind: "text" },
      { key: "color", label: "Color", kind: "singleOption", list: "palette" },
      { key: "colors", label: "Colors", kind: "multiOption", list: "palette" },
      // @ts-expect-error an option field without its list
      { key: "mode", label: "Work mode", kind: "singleOption" },
      // @ts-expect-error a list that does not exist
      { key: "team", label: "Team", kind: "singleOption", list: "teams" },
      // @ts-expect-error a list on a non-option field
      { key: "notes", label: "Notes", kind: "longText", list: "palette" },
    ],
    searchable: ["roleTitle"],
    recordPage: { facts: [] },
  });

  expect(type.fields).toHaveLength(6);
});

test("rich-text fields take neither a role nor a list", () => {
  const type = defineEntityType({
    ...shapeBase,
    titleField: "roleTitle",
    fields: [
      { key: "roleTitle", label: "Role title", kind: "text" },
      { key: "notes", label: "Notes", kind: "richText" },
      // @ts-expect-error a role on a rich-text field
      { key: "summary", label: "Summary", kind: "richText", role: "start" },
      // @ts-expect-error a list on a rich-text field
      { key: "brief", label: "Brief", kind: "richText", list: "palette" },
    ],
    searchable: ["roleTitle", "notes"],
    recordPage: { facts: [] },
  });

  expect(type.fields).toHaveLength(4);
});

test("only date fields take a time", () => {
  const type = defineEntityType({
    ...shapeBase,
    titleField: "roleTitle",
    fields: [
      { key: "roleTitle", label: "Role title", kind: "text" },
      { key: "appliedAt", label: "Applied at", kind: "date", time: true },
      // @ts-expect-error a time on a non-date field
      { key: "salary", label: "Salary", kind: "number", time: true },
    ],
    searchable: ["roleTitle"],
    recordPage: { facts: [] },
  });

  expect(type.fields).toHaveLength(3);
});

test("a built-in relation points at one record or several, and may be the title", () => {
  const type = defineEntityType({
    ...shapeBase,
    titleField: "employer",
    fields: [
      { key: "employer", label: "Employer", kind: "relation", target: "organizations", several: false },
      { key: "referrer", label: "Referrer", kind: "relation", target: "contacts", several: false },
      { key: "people", label: "People", kind: "relation", target: "contacts", several: true },
      // @ts-expect-error a relation names its target
      { key: "other", label: "Other", kind: "relation", several: false },
    ],
    searchable: ["employer"],
    recordPage: { facts: [] },
  });

  expect(type.fields).toHaveLength(4);
});

test("a salary takes no settings, and any field may be required", () => {
  const type = defineEntityType({
    ...shapeBase,
    titleField: "roleTitle",
    fields: [
      { key: "roleTitle", label: "Role title", kind: "text" },
      { key: "salary", label: "Salary", kind: "salary" },
      { key: "stage", label: "Stage", kind: "singleOption", list: "stages", required: true },
      // @ts-expect-error a salary has no bounds
      { key: "pay", label: "Pay", kind: "salary", min: 0 },
    ],
    searchable: ["roleTitle"],
    recordPage: { facts: [] },
  });

  expect(type.fields).toHaveLength(4);
});

test("a fixed option names a fixed list, and only a date starts now", () => {
  const type = defineEntityType({
    ...shapeBase,
    titleField: "roleTitle",
    fields: [
      { key: "roleTitle", label: "Role title", kind: "text" },
      { key: "mode", label: "Mode", kind: "fixedOption", fixedList: "interaction-kinds", required: true },
      { key: "at", label: "At", kind: "date", time: true, initial: "now" },
      // @ts-expect-error a fixed option's list is one of the fixed lists
      { key: "desk", label: "Desk", kind: "fixedOption", fixedList: "stages" },
      // @ts-expect-error only a date starts now
      { key: "count", label: "Count", kind: "number", initial: "now" },
    ],
    searchable: ["roleTitle"],
    recordPage: { facts: [] },
  });

  expect(type.fields).toHaveLength(5);
});

test("a duplicate resets only declared fields", () => {
  defineEntityType({
    ...shapeBase,
    titleField: "roleTitle",
    fields: [{ key: "roleTitle", label: "Role title", kind: "text" }],
    searchable: ["roleTitle"],
    recordPage: { facts: [] },
    // @ts-expect-error a reset field not among the fields
    duplicate: { reset: ["stage"] },
  });
});
