import { expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { applicationType } from "../entities/applications.js";
import { contactType } from "../entities/contacts.js";
import { interactionType } from "../entities/interactions.js";
import { type CustomFieldDefinition, resolveEntityType } from "../fields/custom-fields.js";
import { cardSetup, isDefaultCardFields, shownCardFields, toggleCardField } from "./cards.js";
import { listFieldsOf } from "./fields.js";

const names = copy.starter.fields;
const base = { entityType: "applications", showInTable: true } as const;
const definitions: CustomFieldDefinition[] = [
  { ...base, position: 0, id: "source-id", label: names.source, kind: "list", list: "source-list", several: false },
  { ...base, position: 1, id: "notes-id", label: "Questions", kind: "text" },
  { ...base, position: 2, id: "referrer-id", label: names.referrer.toUpperCase(), kind: "relation", target: "contacts", several: false },
];
const applications = resolveEntityType(applicationType, definitions);
const fields = listFieldsOf(applications);
const onStages = cardSetup(applications, fields, "stage", "lastContact");
const keys = (shown: readonly { key: string }[]) => shown.map((field) => field.key);

test("an Applications card shows its Role and Waiting lines, then Applied and the starter Source and Referred By fields found by name, by default", () => {
  expect(shownCardFields(null, onStages)).toEqual(["role", "applied", "waiting", "source-id", "referrer-id"]);
  expect(onStages.own).toEqual(["role", "waiting"]);
});

test("without fields of those starter names the default is the type's own lines and Applied", () => {
  const bare = resolveEntityType(applicationType, [definitions[1] as CustomFieldDefinition]);
  expect(shownCardFields(null, cardSetup(bare, listFieldsOf(bare), "stage", "lastContact"))).toEqual(["role", "applied", "waiting"]);
});

test("a Contacts card shows the starter Role field, found by name, by default, as the contact list does under the name", () => {
  const role: CustomFieldDefinition = { entityType: "contacts", showInTable: true, position: 0, id: "role-id", label: names.role, kind: "list", list: "roles", several: false };
  const contacts = resolveEntityType(contactType, [role]);
  expect(shownCardFields(null, cardSetup(contacts, listFieldsOf(contacts), "kind"))).toEqual(["waiting", "role-id"]);
});

test("an Interactions card shows its date, Type, Direction and Medium by default, each on its own line but Medium", () => {
  const interactions = resolveEntityType(interactionType, []);
  const setup = cardSetup(interactions, listFieldsOf(interactions), null);
  expect(shownCardFields(null, setup)).toEqual(["occurredAt", "kind", "direction", "medium"]);
  expect(setup.own).toEqual(["occurredAt", "kind", "direction"]);
});

test("without the starter field a Contacts card shows its own lines alone, none by Kind", () => {
  const contacts = resolveEntityType(contactType, []);
  expect(shownCardFields(null, cardSetup(contacts, listFieldsOf(contacts), "kind"))).toEqual(["waiting"]);
});

test("the choices are the column fields with the title first and fixed, leaving out the board's field and the age field", () => {
  const choices = keys(onStages.choices);
  expect(choices[0]).toBe("organization");
  expect(onStages.choices[0]?.title).toBe(true);
  expect(choices).not.toContain("stage");
  expect(choices).not.toContain("lastContact");
  expect(choices).toContain("source-id");
});

test("a board by another field offers Stage and draws it as its own line", () => {
  const byRole = cardSetup(applications, fields, "role", "lastContact");
  expect(byRole.own).toEqual(["stage", "waiting"]);
  expect(keys(byRole.choices)).toContain("stage");
  expect(keys(byRole.choices)).not.toContain("role");
});

test("toggling keeps field order, and coming back to the default set reads as the default", () => {
  const added = toggleCardField(null, onStages, "notes-id");
  expect(added).toEqual(["role", "applied", "waiting", "source-id", "notes-id", "referrer-id"]);
  expect(isDefaultCardFields(added, onStages)).toBe(false);
  const removed = toggleCardField(added, onStages, "role");
  expect(shownCardFields(removed, onStages)).toEqual(["applied", "waiting", "source-id", "notes-id", "referrer-id"]);
  expect(toggleCardField(toggleCardField(removed, onStages, "notes-id"), onStages, "role")).toBeNull();
  expect(isDefaultCardFields(null, onStages)).toBe(true);
});

test("keys of fields that are gone, the title, or the board's field never show", () => {
  expect(shownCardFields(["gone", "organization", "stage", "source-id"], onStages)).toEqual(["source-id"]);
});
