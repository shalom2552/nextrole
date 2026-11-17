import { expect, test } from "vitest";
import { isRequiredField } from "../entity-types.js";
import { optionListDefinition, optionLists } from "../option-lists/registry.js";
import { entityTypeOf, entityTypes } from "../registry.js";
import { applicationType } from "./applications.js";

test("Applications are a registered type, named by their Organization", () => {
  expect(entityTypeOf("applications")).toBe(applicationType);
  const title = applicationType.fields.find((field) => field.key === applicationType.titleField);
  expect(title).toMatchObject({ kind: "relation", target: "organizations", several: false });
});

test("an Application needs an Organization and a Stage, and nothing else", () => {
  const required = applicationType.fields.filter((field) => isRequiredField(applicationType, field)).map((field) => field.key);
  expect(required).toEqual(["organization", "stage"]);
});

test("a duplicate starts over in the first open Stage", () => {
  expect(applicationType.duplicate?.reset).toEqual(["stage"]);
  expect(optionListDefinition("stages").initial).toBeTypeOf("function");
});

test("work modes are an Option list of Applications", () => {
  const workModes = optionLists.find((list) => list.slug === "work-modes");
  expect(workModes).toMatchObject({ title: "Work modes", owner: "applications" });
  expect(applicationType.fields.find((field) => field.key === "workMode")).toMatchObject({ kind: "singleOption", list: "work-modes" });
});

test("every built-in relation points at a registered type", () => {
  for (const type of entityTypes) {
    for (const field of type.fields) {
      if (field.kind === "relation") expect(entityTypeOf(field.target), `${type.slug}.${field.key}`).toBeDefined();
    }
  }
});

test("an Application's Source is a channel, an optional referring Contact and an optional referring Organization", () => {
  expect(optionLists.find((list) => list.slug === "source-channels")).toMatchObject({ title: "Source channels", owner: "applications" });
  const field = (key: string) => {
    const found = applicationType.fields.find((f) => f.key === key);
    if (!found) throw new Error(`no field ${key}`);
    return found;
  };
  expect(field("source")).toMatchObject({ label: "Source", kind: "singleOption", list: "source-channels" });
  expect(field("referrer")).toMatchObject({ label: "Referred by", kind: "relation", target: "contacts", several: false });
  expect(field("referringOrganization")).toMatchObject({ label: "Referring organization", kind: "relation", target: "organizations", several: false });
  expect(isRequiredField(applicationType, field("source"))).toBe(false);
});

test("a duplicate keeps the Source, Referred by and Referring organization", () => {
  for (const key of ["source", "referrer", "referringOrganization"]) expect(applicationType.duplicate?.reset).not.toContain(key);
});
