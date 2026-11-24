import { expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { parseListTitle, parseUserListCreate, parseUserListPatch, userListDefinition } from "./user-lists.js";

test("a list title is trimmed, NUL dropped, required, capped and not a built-in title", () => {
  expect(parseListTitle("  Modes ")).toEqual({ ok: true, value: "Modes" });
  expect(parseListTitle(`Mo${String.fromCharCode(0)}des`)).toEqual({ ok: true, value: "Modes" });
  expect(parseListTitle("")).toMatchObject({ ok: false });
  expect(parseListTitle("x".repeat(81))).toMatchObject({ ok: false });
  expect(parseListTitle(copy.terms.organizationKind.title.many.toUpperCase())).toMatchObject({ ok: false });
});

test("a create needs a title and nothing else, so Color starts off", () => {
  expect(parseUserListCreate({ title: "Modes" })).toEqual({ ok: true, value: { title: "Modes" } });
  expect(parseUserListCreate({ title: "Modes", colored: true })).toMatchObject({ ok: false });
  expect(parseUserListCreate({})).toMatchObject({ ok: false });
  expect(parseUserListCreate({ title: "Modes", slug: "x" })).toMatchObject({ ok: false });
});

test("a patch names only what changes", () => {
  expect(parseUserListPatch({})).toEqual({ ok: true, value: {} });
  expect(parseUserListPatch({ colored: true })).toEqual({ ok: true, value: { colored: true } });
  expect(parseUserListPatch({ colored: null })).toEqual({ ok: false, message: copy.optionLists.errors.colorOnOrOff });
  expect(parseUserListPatch({ title: "" })).toMatchObject({ ok: false });
  expect(parseUserListPatch(null)).toMatchObject({ ok: false });
});

test("a user list reads as a Palette-colored list keyed by its id", () => {
  const id = "0190a1b2-0000-7000-8000-0000000000ff";
  expect(userListDefinition({ id, title: "Modes", colored: true })).toEqual({
    slug: id,
    title: "Modes",
    labels: copy.terms.option,
    color: "palette",
    extras: {},
    colored: true,
  });
});

