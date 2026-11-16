import { expect, test } from "vitest";
import { organizationType } from "../entities/organizations.js";
import { defaultListState, isSameSetting, listStateKeys, listStateReaders, parseListState } from "./state.js";

test("the default state sorts by title ascending and holds nothing else", () => {
  expect(defaultListState(organizationType)).toEqual({
    search: "",
    filters: [],
    sort: { field: "name", direction: "asc" },
    group: null,
    viewType: "table",
    columns: null,
  });
});

test("missing keys read as the type's defaults", () => {
  expect(parseListState({}, organizationType)).toEqual({ ok: true, value: defaultListState(organizationType) });
  expect(parseListState({ search: "acme" }, organizationType)).toEqual({
    ok: true,
    value: { ...defaultListState(organizationType), search: "acme" },
  });
});

test("a full state reads back as itself", () => {
  const state = {
    search: "acme",
    filters: [],
    sort: { field: "location", direction: "desc" },
    group: "kind",
    viewType: "table",
    columns: ["kind"],
  };
  expect(parseListState(state, organizationType)).toEqual({ ok: true, value: state });
});

test("a bad direction is refused", () => {
  expect(parseListState({ sort: { field: "name", direction: "up" } }, organizationType).ok).toBe(false);
  expect(listStateReaders.sort({ field: "name", direction: "up" }).ok).toBe(false);
});

test("a sort without a field or with extra keys is refused", () => {
  expect(listStateReaders.sort({ direction: "asc" }).ok).toBe(false);
  expect(listStateReaders.sort({ field: "", direction: "asc" }).ok).toBe(false);
  expect(listStateReaders.sort({ field: "name", direction: "asc", extra: 1 }).ok).toBe(false);
});

test("search must be text and is made storable", () => {
  expect(listStateReaders.search(3).ok).toBe(false);
  expect(listStateReaders.search(`a${String.fromCharCode(0)}b`)).toEqual({ ok: true, value: "ab" });
});

test("an unknown view type is refused", () => {
  expect(listStateReaders.viewType("table")).toEqual({ ok: true, value: "table" });
  expect(listStateReaders.viewType("kanban").ok).toBe(false);
});

test("group and columns take a field key or empty", () => {
  expect(listStateReaders.group(null)).toEqual({ ok: true, value: null });
  expect(listStateReaders.group(4).ok).toBe(false);
  expect(listStateReaders.columns(null)).toEqual({ ok: true, value: null });
  expect(listStateReaders.columns(["kind", 2]).ok).toBe(false);
});

test("filters are refused until their editors exist", () => {
  expect(listStateReaders.filters([])).toEqual({ ok: true, value: [] });
  expect(listStateReaders.filters([{ field: "kind", type: "options", ids: [] }]).ok).toBe(false);
});

test("a state that is not an object, or names an unknown key, is refused", () => {
  expect(parseListState("x", organizationType).ok).toBe(false);
  expect(parseListState({ page: 2 }, organizationType).ok).toBe(false);
});

test("the key list names every setting of the state", () => {
  expect([...listStateKeys].sort()).toEqual(Object.keys(defaultListState(organizationType)).sort());
});

test("settings match by value, not by object", () => {
  expect(isSameSetting({ field: "name", direction: "asc" }, { direction: "asc", field: "name" })).toBe(true);
  expect(isSameSetting(["kind", "location"], ["kind", "location"])).toBe(true);
  expect(isSameSetting(null, null)).toBe(true);
  expect(isSameSetting({ field: "name", direction: "asc" }, { field: "name", direction: "desc" })).toBe(false);
  expect(isSameSetting(["kind"], ["kind", "location"])).toBe(false);
  expect(isSameSetting(["kind"], { 0: "kind" })).toBe(false);
  expect(isSameSetting([], null)).toBe(false);
  expect(isSameSetting({ a: undefined }, { b: undefined })).toBe(false);
});
