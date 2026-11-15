import { expect, test } from "vitest";
import { defineEntityType, type EntitySlugOf } from "./entity-types.js";
import type { EntityParts } from "./registry.js";

const fixtureTypes = [
  defineEntityType({
    slug: "organizations",
    labels: { singular: "Organization", plural: "Organizations" },
    titleField: "name",
    fields: [{ key: "name", label: "Name", kind: "text" }],
    searchable: ["name"],
    recordPage: { facts: [] },
    capabilities: { taggable: true, linkable: true, inNav: true },
  }),
  defineEntityType({
    slug: "contacts",
    labels: { singular: "Contact", plural: "Contacts" },
    titleField: "name",
    fields: [{ key: "name", label: "Name", kind: "text" }],
    searchable: ["name"],
    recordPage: { facts: [] },
    capabilities: { taggable: true, linkable: true, inNav: true },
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
  labels: { singular: "Application", plural: "Applications" },
  capabilities: { taggable: true, linkable: true, inNav: true },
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

test("only date fields take a date role", () => {
  const type = defineEntityType({
    ...shapeBase,
    titleField: "roleTitle",
    fields: [
      { key: "roleTitle", label: "Role title", kind: "text" },
      { key: "followUp", label: "Follow-up", kind: "date", role: "due" },
      // @ts-expect-error a role on a non-date field
      { key: "salary", label: "Salary", kind: "number", role: "start" },
    ],
    searchable: ["roleTitle"],
    recordPage: { facts: [] },
  });

  expect(type.fields).toHaveLength(3);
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
      { key: "stage", label: "Stage", kind: "singleOption", list: "stages" },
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

test("only date fields take a time, and a built-in field cannot be a relation", () => {
  const type = defineEntityType({
    ...shapeBase,
    titleField: "roleTitle",
    fields: [
      { key: "roleTitle", label: "Role title", kind: "text" },
      { key: "appliedAt", label: "Applied at", kind: "date", time: true },
      // @ts-expect-error a time on a non-date field
      { key: "salary", label: "Salary", kind: "number", time: true },
      // @ts-expect-error a relation is custom only
      { key: "employer", label: "Employer", kind: "relation", target: "organizations", several: false },
    ],
    searchable: ["roleTitle"],
    recordPage: { facts: [] },
  });

  expect(type.fields).toHaveLength(4);
});
