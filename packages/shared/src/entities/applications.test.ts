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
