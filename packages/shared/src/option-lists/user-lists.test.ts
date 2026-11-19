import { expect, test } from "vitest";
import { parseListTitle, parseUserListCreate, parseUserListPatch, userListDefinition } from "./user-lists.js";

test("a list title is trimmed, required, capped and not a built-in title", () => {
  expect(parseListTitle("  Modes ")).toEqual({ ok: true, value: "Modes" });
  expect(parseListTitle("")).toMatchObject({ ok: false });
  expect(parseListTitle("x".repeat(81))).toMatchObject({ ok: false });
  expect(parseListTitle("organization KINDS")).toMatchObject({ ok: false });
});

test("a create needs a title and nothing else", () => {
  expect(parseUserListCreate({ title: "Modes" })).toEqual({ ok: true, value: { title: "Modes" } });
  expect(parseUserListCreate({})).toMatchObject({ ok: false });
  expect(parseUserListCreate({ title: "Modes", slug: "x" })).toMatchObject({ ok: false });
});

test("a patch names only what changes", () => {
  expect(parseUserListPatch({})).toEqual({ ok: true, value: {} });
  expect(parseUserListPatch({ title: "" })).toMatchObject({ ok: false });
  expect(parseUserListPatch(null)).toMatchObject({ ok: false });
});

test("a user list reads as a Palette-colored list keyed by its id", () => {
  const id = "0190a1b2-0000-7000-8000-0000000000ff";
  expect(userListDefinition({ id, title: "Modes" })).toEqual({
    slug: id,
    title: "Modes",
    labels: { title: { one: "Option", many: "Options" }, sentence: { one: "option", many: "options" } },
    color: "palette",
    extras: {},
  });
});

test("a NUL in a list title is dropped", () => {
  expect(parseListTitle(`Mo${String.fromCharCode(0)}des`)).toEqual({ ok: true, value: "Modes" });
});
