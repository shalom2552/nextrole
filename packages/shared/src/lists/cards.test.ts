import { expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { applicationType } from "../entities/applications.js";
import { contactType } from "../entities/contacts.js";
import { interactionType } from "../entities/interactions.js";
import { type CustomFieldDefinition, resolveEntityType } from "../fields/custom-fields.js";
import { cardSetup, fieldsOnCards, isDefaultCardFields, shownCardFields, toggleCardField } from "./cards.js";
import { starterFields } from "../fields/starter-fields.js";
import { listFieldsOf } from "./fields.js";

const names = copy.starter.fields;
const base = { entityType: "applications", showInTable: true, showOnCards: true, showOnCalendar: false } as const;
const definitions: CustomFieldDefinition[] = [
  { ...base, position: 0, id: "source-id", label: "Channel", kind: "list", list: "source-list", several: false },
  { ...base, position: 1, id: "notes-id", label: "Questions", kind: "text", showOnCards: false },
  { ...base, position: 2, id: "referrer-id", label: "Referred", kind: "relation", target: "contacts", several: false },
];
const applications = resolveEntityType(applicationType, definitions);
const fields = listFieldsOf(applications);
const onStages = cardSetup(applications, fields, "stage", "lastContact");
const keys = (shown: readonly { key: string }[]) => shown.map((field) => field.key);

test("an Applications card shows its Role and Waiting lines, then Applied and each custom field with Show on Cards on, by default", () => {
  expect(shownCardFields(null, onStages)).toEqual(["role", "applied", "waiting", "source-id", "referrer-id"]);
  expect(onStages.own).toEqual(["role", "waiting"]);
});

test("a field named as a starter field with Show on Cards off stays off the cards, so the name no longer decides", () => {
  const source: CustomFieldDefinition = { ...base, position: 0, id: "source-id", label: names.source, kind: "list", list: "source-list", several: false, showOnCards: false };
  const bare = resolveEntityType(applicationType, [source, definitions[1] as CustomFieldDefinition]);
  expect(shownCardFields(null, cardSetup(bare, listFieldsOf(bare), "stage", "lastContact"))).toEqual(["role", "applied", "waiting"]);
});

test("a Contacts card on a board by Kind shows a field with Show on Cards on by default", () => {
  const role: CustomFieldDefinition = {
    entityType: "contacts",
    showInTable: true,
    showOnCards: true,
    showOnCalendar: false,
    position: 0,
    id: "role-id",
    label: names.role,
    kind: "list",
    list: "roles",
    several: false,
  };
  const contacts = resolveEntityType(contactType, [role]);
  expect(shownCardFields(null, cardSetup(contacts, listFieldsOf(contacts), "kind"))).toEqual(["role-id"]);
});

test("a view's own Card Fields still win over Show on Cards, and a view at the default follows the flag", () => {
  const flipped = resolveEntityType(
    applicationType,
    definitions.map((definition) => ({ ...definition, showOnCards: !definition.showOnCards })),
  );
  const setup = cardSetup(flipped, listFieldsOf(flipped), "stage", "lastContact");
  expect(shownCardFields(null, setup)).toEqual(["role", "applied", "waiting", "notes-id"]);
  expect(shownCardFields(["source-id"], setup)).toEqual(["source-id"]);
});

test("the card's age field is never a card line, so it is offered no switch and is no default", () => {
  expect(fieldsOnCards(applications).canBeLine.has("lastContact")).toBe(true);
  const aged = fieldsOnCards(applications, "lastContact");
  expect(aged.canBeLine.has("lastContact")).toBe(false);
  expect(aged.byDefault.has("lastContact")).toBe(false);
  expect(keys(onStages.choices)).not.toContain("lastContact");
});

test("the starter fields that were card defaults have Show on Cards on, so a fresh install's cards are unchanged", () => {
  const onCards = (type: "applications" | "contacts") => starterFields[type].filter((field) => field.showOnCards).map((field) => field.key);
  expect(onCards("applications")).toEqual(["source", "referrer"]);
  expect(onCards("contacts")).toEqual(["role"]);
});

test("a field can be a card line when it can be drawn and another field can make the board; the defaults are the title and the lines cards show", () => {
  const onApplications = fieldsOnCards(applications);
  expect([...onApplications.canBeLine]).toEqual(expect.arrayContaining(["role", "stage", "applied", "waiting", "source-id", "notes-id"]));
  expect(onApplications.canBeLine.has("organization")).toBe(false);
  expect(onApplications.canBeLine.has("notes")).toBe(false);
  expect([...onApplications.byDefault]).toEqual(["organization", "role", "stage", "applied", "waiting", "source-id", "referrer-id"]);
  const only: CustomFieldDefinition = { ...base, entityType: "contacts", position: 0, id: "only-id", label: "Only", kind: "list", list: "roles", several: false };
  const contacts = resolveEntityType({ ...contactType, fields: contactType.fields.filter((field) => field.key !== "kind" && field.key !== "followUp") }, [only]);
  expect(fieldsOnCards(contacts).canBeLine.has("only-id")).toBe(false);
  expect(fieldsOnCards(contacts).byDefault.has("only-id")).toBe(false);
  const noBoard = resolveEntityType({ ...contactType, fields: contactType.fields.filter((field) => field.key !== "kind" && field.key !== "followUp") }, []);
  expect(fieldsOnCards(noBoard)).toEqual({ canBeLine: new Set(), byDefault: new Set() });
});

test("an Interactions card shows its date, Type, Direction and Medium by default, each on its own line but Medium", () => {
  const interactions = resolveEntityType(interactionType, []);
  const setup = cardSetup(interactions, listFieldsOf(interactions), null);
  expect(shownCardFields(null, setup)).toEqual(["occurredAt", "kind", "direction", "medium"]);
  expect(setup.own).toEqual(["occurredAt", "kind", "direction"]);
});

test("without such a field a Contacts card on a board by Kind shows no line, and Kind on any other board", () => {
  const contacts = resolveEntityType(contactType, []);
  expect(shownCardFields(null, cardSetup(contacts, listFieldsOf(contacts), "kind"))).toEqual([]);
  expect(shownCardFields(null, cardSetup(contacts, listFieldsOf(contacts), null))).toEqual(["kind"]);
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
