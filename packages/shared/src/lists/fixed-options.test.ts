import { expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { interactionType } from "../entities/interactions.js";
import { resolveEntityType } from "../fields/custom-fields.js";
import type { EntityRecord } from "../fields/entity-values.js";
import { interactionKinds } from "../fixed-lists.js";
import { applyListState } from "./apply.js";
import { boardFields, listFieldsOf } from "./fields.js";
import { type ListFilter, readFilter } from "./filters.js";
import { type ListContext, listKindOf } from "./kinds.js";
import { defaultListState, type ListState } from "./state.js";

const today = "2024-02-01";

const fields = listFieldsOf(resolveEntityType(interactionType, []));
const context: ListContext = { options: () => [], linked: () => [] };

let next = 0;
function record(name: string, kind: string | null): EntityRecord {
  next += 1;
  return { id: `id-${String(next).padStart(3, "0")}`, createdAt: "", updatedAt: "", archivedAt: null, values: { notes: name, kind, direction: "outgoing" } };
}

const records = [record("Lunch", "meeting"), record("Ping", "message"), record("Ring", "call"), record("Odd", null), record("Chat", "message")];
const state = (patch: Partial<ListState>): ListState => ({ ...defaultListState(interactionType), ...patch });
const names = (patch: Partial<ListState>) => applyListState(records, state(patch), fields, context, today).records.map((found) => found.values.notes);
const kind = fields.find((field) => field.key === "kind");

test("a fixed option sorts by its list's order, empties last", () => {
  expect(names({ sort: { field: "kind", direction: "asc" } })).toEqual(["Ping", "Chat", "Ring", "Lunch", "Odd"]);
});

test("a fixed option groups by its list's values in order, and is no board field", () => {
  const groups = applyListState(records, state({ group: "kind" }), fields, context, today).groups.map((group) => ({
    key: group.key,
    label: group.label,
    names: group.rows.map((row) => row.values.notes),
  }));
  expect(groups).toEqual([
    ...interactionKinds.values.map((entry) => ({
      key: entry.value,
      label: entry.label,
      names: records.filter((one) => one.values.kind === entry.value).map((one) => one.values.notes),
    })),
    { key: null, label: copy.lists.state.noValue(kind?.label ?? ""), names: ["Odd"] },
  ]);
  expect(boardFields(fields).map((field) => field.key)).not.toContain("kind");
  expect(boardFields(fields).map((field) => field.key)).not.toContain("direction");
});

test("a fixed option filters by its values", () => {
  const filter: ListFilter = { field: "kind", type: "fixed", values: ["call", "meeting"] };
  expect(names({ filters: [filter] })).toEqual(["Lunch", "Ring"].toSorted());
  expect(kind?.filter).toBe("fixed");
});

test("a fixed filter reads only a non-empty set of distinct values", () => {
  expect(readFilter({ field: "kind", type: "fixed", values: ["call"] })).toEqual({ field: "kind", type: "fixed", values: ["call"] });
  for (const values of [[], ["call", "call"], [""], [3], "call"]) expect(readFilter({ field: "kind", type: "fixed", values })).toBeNull();
  expect(readFilter({ field: "kind", type: "fixed", values: ["call"], ids: [] })).toBeNull();
});

test("its text is the value's label, and nothing for a value the list lacks", () => {
  const field = interactionType.fields.find((one) => one.key === "kind");
  const text = field && listKindOf(field).text;
  expect(text?.("call", field as never, records[0] as EntityRecord, context)).toBe(copy.optionLists.fixed.interactionKinds.call);
  expect(text?.("gone", field as never, records[0] as EntityRecord, context)).toBe("");
});
