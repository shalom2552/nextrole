import { expect, test } from "vitest";
import { entityTypes } from "../registry.js";
import { canMarkDone, isNewList, parseCustomFieldCreate } from "./custom-fields.js";
import { starterFields } from "./starter-fields.js";

test("every starter field is a valid create for its record type, as the api would take it", () => {
  for (const type of entityTypes) {
    for (const { key, marksDone: _, ...draft } of starterFields[type.slug]) {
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

test("a starter field's Marks Done names one of its own list's options, on a type that marks done", () => {
  for (const type of entityTypes) {
    for (const field of starterFields[type.slug]) {
      if (field.marksDone === undefined) continue;
      expect(canMarkDone(type.slug), field.label).toBe(true);
      expect(field.kind === "list" && isNewList(field.list) && field.list.options.some((option) => (typeof option === "string" ? option : option.name) === field.marksDone), field.label).toBe(true);
    }
  }
});

test("a starter list made with its field comes with options", () => {
  for (const type of entityTypes) {
    for (const field of starterFields[type.slug]) {
      if (field.kind === "list" && isNewList(field.list)) expect(field.list.options.length, field.label).toBeGreaterThan(0);
    }
  }
});
