import { expect, test } from "vitest";
import { entityTypes } from "../registry.js";
import { isNewList, parseCustomFieldCreate } from "./custom-fields.js";
import { starterCardFields, starterFields } from "./starter-fields.js";

test("every starter field is a valid create for its record type, as the api would take it", () => {
  for (const type of entityTypes) {
    for (const { key, ...draft } of starterFields[type.slug]) {
      const input = draft.kind === "list" && isNewList(draft.list) ? { ...draft, list: { new: draft.list.new } } : draft;
      expect(parseCustomFieldCreate(type, [], input), `${type.slug} ${key}`).toMatchObject({ ok: true });
    }
  }
});

test("a record type's starter fields have distinct keys and names", () => {
  for (const type of entityTypes) {
    const fields = starterFields[type.slug];
    expect(new Set(fields.map((field) => field.key)).size).toBe(fields.length);
    expect(new Set(fields.map((field) => field.label.toLowerCase())).size).toBe(fields.length);
  }
});

test("a starter list made with its field comes with options", () => {
  for (const type of entityTypes) {
    for (const field of starterFields[type.slug]) {
      if (field.kind === "list" && isNewList(field.list)) expect(field.list.options.length, field.label).toBeGreaterThan(0);
    }
  }
});

test("every starter field a type shows on its cards by default is one of its starter fields", () => {
  for (const type of entityTypes) {
    const keys = starterFields[type.slug].map((field) => field.key);
    for (const key of starterCardFields[type.slug] ?? []) expect(keys, `${type.slug} ${key}`).toContain(key);
  }
});
