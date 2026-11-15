import { expect, test } from "vitest";
import { parseListTitle, parseUserListCreate, parseUserListPatch, userListDefinition } from "./user-lists.js";

test("a list title is trimmed, required, capped and not a built-in title", () => {
  expect(parseListTitle("  Modes ")).toEqual({ ok: true, value: "Modes" });
  expect(parseListTitle("")).toMatchObject({ ok: false });
  expect(parseListTitle("x".repeat(81))).toMatchObject({ ok: false });
  expect(parseListTitle("company SIZES")).toMatchObject({ ok: false });
});

test("a create needs a title; color defaults to off", () => {
  expect(parseUserListCreate({ title: "Modes" })).toEqual({ ok: true, value: { title: "Modes", colored: false } });
  expect(parseUserListCreate({ title: "Modes", colored: true })).toEqual({
    ok: true,
    value: { title: "Modes", colored: true },
  });
  expect(parseUserListCreate({})).toMatchObject({ ok: false });
  expect(parseUserListCreate({ title: "Modes", colored: "yes" })).toMatchObject({ ok: false });
  expect(parseUserListCreate({ title: "Modes", slug: "x" })).toMatchObject({ ok: false });
});

test("a patch names only what changes", () => {
  expect(parseUserListPatch({ colored: true })).toEqual({ ok: true, value: { colored: true } });
  expect(parseUserListPatch({ title: "" })).toMatchObject({ ok: false });
  expect(parseUserListPatch(null)).toMatchObject({ ok: false });
});

test("a user list reads as a Palette-colored list keyed by its id", () => {
  const id = "0190a1b2-0000-7000-8000-0000000000ff";
  expect(userListDefinition({ id, title: "Modes", colored: true })).toEqual({
    slug: id,
    title: "Modes",
    labels: { singular: "Option", plural: "Options" },
    color: "palette",
    extras: {},
    colored: true,
  });
});
