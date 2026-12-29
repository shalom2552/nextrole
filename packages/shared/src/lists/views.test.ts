import { expect, test } from "vitest";
import { contactType } from "../entities/contacts.js";
import { organizationType } from "../entities/organizations.js";
import { defaultListState } from "./state.js";
import { asSaved, parseViewDraft, parseViewPatch, readStoredState, viewNameLimit } from "./views.js";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const fullState = {
  search: "",
  filters: [
    { field: "kind", type: "options", ids: [uuid(1)] },
    { field: uuid(9), type: "number", op: "between", from: 5, to: null },
  ],
  sort: { field: "location", direction: "desc" },
  group: "kind",
  viewType: "table",
  columns: ["kind"],
  hiddenColumns: [uuid(2), "~none"],
  hideEmpty: true,
  cardFields: ["location"],
  calendarField: "occurredAt",
  calendarMode: "week" as const,
  showArchived: true,
};

test("a draft reads its type, a trimmed name and the whole state", () => {
  expect(parseViewDraft({ entityType: "organizations", name: "  Mine ", state: fullState })).toEqual({
    ok: true,
    value: { entityType: "organizations", name: "Mine", state: fullState },
  });
});

test("a name typed in either Unicode form reads as one name", () => {
  const composed = "Caf\u00e9";
  const decomposed = "Cafe\u0301";
  expect(parseViewPatch({ name: decomposed }, organizationType)).toEqual({ ok: true, value: { name: composed } });
  expect(parseViewDraft({ entityType: "contacts", name: decomposed, state: {} })).toMatchObject({ ok: true, value: { name: composed } });
});

test("a view never stores a search, and an older view's stored search reads as none", () => {
  expect(parseViewPatch({ state: { ...fullState, search: "acme" } }, organizationType)).toEqual({ ok: true, value: { state: fullState } });
  const plain = defaultListState(contactType);
  expect(asSaved(plain)).toBe(plain);
  expect(readStoredState({ ...fullState, search: "acme" }, organizationType)).toEqual(fullState);
});

test("a state over a limit is refused at the state", () => {
  const over = { ...fullState, columns: ["kind", "kind"] };
  expect(parseViewDraft({ entityType: "organizations", name: "Mine", state: over })).toMatchObject({ ok: false, errors: { state: expect.any(String) } });
});

test("a draft's missing settings take the type's defaults", () => {
  const read = parseViewDraft({ entityType: "contacts", name: "Mine", state: {} });
  expect(read.ok && read.value.state).toEqual(defaultListState(contactType));
});

test("a draft needs a known type, a name and a state", () => {
  expect(parseViewDraft({ entityType: "nope", name: "Mine", state: {} })).toMatchObject({ ok: false, errors: { entityType: expect.any(String) } });
  expect(parseViewDraft({ entityType: "contacts", state: {} })).toMatchObject({ ok: false, errors: { name: expect.any(String) } });
  expect(parseViewDraft({ entityType: "contacts", name: " ", state: {} })).toMatchObject({ ok: false, errors: { name: expect.any(String) } });
  expect(parseViewDraft({ entityType: "contacts", name: "x".repeat(viewNameLimit + 1), state: {} }).ok).toBe(false);
  expect(parseViewDraft({ entityType: "contacts", name: "Mine" })).toMatchObject({ ok: false, errors: { state: expect.any(String) } });
  expect(parseViewDraft({ entityType: "contacts", name: "Mine", state: {}, extra: 1 }).ok).toBe(false);
});

test("a draft's state is read strictly", () => {
  const bad = (state: unknown) => parseViewDraft({ entityType: "organizations", name: "Mine", state });
  expect(bad({ page: 2 })).toMatchObject({ ok: false, errors: { state: expect.any(String) } });
  expect(bad({ filters: [{ field: "kind", type: "options", ids: [] }] }).ok).toBe(false);
  expect(bad({ sort: { field: "name", direction: "up" } }).ok).toBe(false);
});

test("a patch holds only what it names", () => {
  expect(parseViewPatch({ name: "New" }, organizationType)).toEqual({ ok: true, value: { name: "New" } });
  expect(parseViewPatch({ state: fullState }, organizationType)).toEqual({ ok: true, value: { state: fullState } });
  expect(parseViewPatch({}, organizationType)).toEqual({ ok: true, value: {} });
  expect(parseViewPatch({ entityType: "contacts" }, organizationType).ok).toBe(false);
  expect(parseViewPatch({ name: "", state: "x" }, organizationType)).toMatchObject({
    ok: false,
    errors: { name: expect.any(String), state: expect.any(String) },
  });
});

test("a stored state reads back as itself", () => {
  expect(readStoredState(fullState, organizationType)).toEqual(fullState);
});

test("a stored state ignores a setting the list state no longer has and defaults one it has gained", () => {
  const { group: _, ...older } = fullState;
  expect(readStoredState({ ...older, archived: "hide" }, organizationType)).toEqual({ ...fullState, group: null });
});

test("a stored state saved before hidden columns, Hide Empty, card fields, calendar settings and Show Archived existed opens with their defaults", () => {
  const { hiddenColumns: _, hideEmpty: __, cardFields: ___, calendarField: ____, calendarMode: _____, showArchived: ______, ...older } = fullState;
  expect(readStoredState(older, organizationType)).toEqual({
    ...fullState,
    hiddenColumns: [],
    hideEmpty: false,
    cardFields: null,
    calendarField: null,
    calendarMode: "month",
    showArchived: false,
  });
});

test("one unreadable filter costs only itself", () => {
  const filters = [fullState.filters[0], { field: "founded", type: "date", op: "around", date: "2024-01-01" }, fullState.filters[1], "junk"];
  expect(readStoredState({ ...fullState, filters }, organizationType).filters).toEqual(fullState.filters);
});

test("a filter of days from today saves and reads back as itself", () => {
  const relative = { ...fullState, filters: [...fullState.filters, { field: "founded", type: "date", op: "between", from: { days: -3 }, to: { days: 0 } }] };
  expect(parseViewPatch({ state: relative }, organizationType)).toEqual({ ok: true, value: { state: relative } });
  expect(readStoredState(relative, organizationType)).toEqual(relative);
});

test("a filter by linked records, with Is Not and No <Field>, and a group by a relation save and read back as themselves", () => {
  const linked = {
    ...fullState,
    group: "introducedBy",
    filters: [...fullState.filters, { field: "introducedBy", type: "options", ids: [uuid(3)], not: true, empty: true }],
  };
  expect(parseViewPatch({ state: linked }, contactType)).toEqual({ ok: true, value: { state: linked } });
  expect(readStoredState(JSON.parse(JSON.stringify(linked)), contactType)).toEqual(linked);
});

test("a stored filter with unreadable days costs only itself", () => {
  const filters = [fullState.filters[0], { field: "founded", type: "date", op: "before", date: { days: 7, unit: "week" } }, fullState.filters[1]];
  expect(readStoredState({ ...fullState, filters }, organizationType).filters).toEqual(fullState.filters);
});

test("a second filter on the same field is dropped, the first kept", () => {
  const filters = [fullState.filters[0], { field: "kind", type: "options", ids: [uuid(2)] }];
  expect(readStoredState({ ...fullState, filters }, organizationType).filters).toEqual([fullState.filters[0]]);
});

test("an unreadable setting reads as its default and keeps the rest", () => {
  const read = readStoredState({ ...fullState, sort: { field: "name", direction: "up" }, viewType: "timeline", calendarMode: "list", filters: "x" }, organizationType);
  expect(read).toEqual({ ...fullState, sort: defaultListState(organizationType).sort, viewType: "table", calendarMode: "month", filters: [] });
});

test("an unreadable column costs only itself", () => {
  expect(readStoredState({ ...fullState, columns: ["kind", 3, "", "location"] }, organizationType).columns).toEqual(["kind", "location"]);
});

test("a stored state that is no object reads as the default", () => {
  for (const input of [null, "x", [], 3]) expect(readStoredState(input, contactType)).toEqual(defaultListState(contactType));
});

test("names of gone fields and options are kept for the list to drop", () => {
  const stale = { ...fullState, sort: { field: uuid(7), direction: "asc" }, group: uuid(8), columns: [uuid(9)] };
  expect(readStoredState(stale, organizationType)).toEqual(stale);
});
