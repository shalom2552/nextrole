import { expect, test } from "vitest";
import { entityTypeOf, entityTypes } from "../registry.js";
import { recordIdentity, relatedRecord } from "../fields/entity-values.js";
import { contactType } from "./contacts.js";
import { applicationType } from "./applications.js";
import { organizationType } from "./organizations.js";

test("every built-in relation points at a registered type", () => {
  for (const type of entityTypes) {
    for (const field of type.fields) {
      if (field.kind === "relation") expect(entityTypeOf(field.target), `${type.slug}.${field.key}`).toBeDefined();
    }
  }
});

const acme = { "org-1": { id: "org-1", title: "Acme", oneLine: "Acme", archived: false } };
const role = applicationType.fields.find((field) => field.key === "role");

const engineer = "0190a1b2-0000-7000-8000-0000000000e1";

test("an Application is named by its Organization, its Role on the second line and its Role's name after it on one line", () => {
  const values = { organization: "org-1", role: engineer, stage: "s" };
  expect(recordIdentity(applicationType, { values, related: acme, subtitleText: "Engineer" })).toEqual({ title: "Acme", subtitle: { field: role, value: engineer }, oneLine: "Acme · Engineer" });
  expect(recordIdentity(applicationType, { values, related: acme }).oneLine).toBe("Acme");
});

test("an Application with no Role is named by its Organization alone, with no second line", () => {
  for (const blank of [null, ""]) {
    expect(recordIdentity(applicationType, { values: { organization: "org-1", role: blank }, related: acme })).toEqual({ title: "Acme", subtitle: null, oneLine: "Acme" });
  }
});

test("a long Role comes last on one line, so it is what a cut shortens, and stays whole on the second line", () => {
  const long = "Design Engineer with an unusually long title for testing how rows wrap on a phone";
  const identity = recordIdentity(applicationType, { values: { organization: "org-1", role: engineer }, related: acme, subtitleText: long });
  expect(identity.oneLine.startsWith("Acme · ")).toBe(true);
  expect(identity.oneLine.endsWith(long)).toBe(true);
});

test("a Contact and an Organization are named by their name alone, their Kind on the second line", () => {
  const kind = (type: typeof contactType | typeof organizationType) => type.fields.find((field) => field.key === "kind");
  expect(recordIdentity(contactType, { values: { name: "Ada", kind: "k" } })).toEqual({ title: "Ada", subtitle: { field: kind(contactType), value: "k" }, oneLine: "Ada" });
  expect(recordIdentity(organizationType, { values: { name: "Acme", kind: "k" } })).toEqual({ title: "Acme", subtitle: { field: kind(organizationType), value: "k" }, oneLine: "Acme" });
  expect(recordIdentity(organizationType, { values: { name: "Acme", kind: null } }).subtitle).toBeNull();
});

test("a record a relation points at carries its title and its one-line name", () => {
  expect(relatedRecord(applicationType, { id: "a-1", values: { organization: "org-1", role: engineer }, related: acme, subtitleText: "Engineer" })).toEqual({
    id: "a-1",
    title: "Acme",
    oneLine: "Acme · Engineer",
    archived: false,
  });
});
