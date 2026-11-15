import { expect, test } from "vitest";
import { defineSettings } from "../settings/settings.js";
import { defineOptionList } from "./definition.js";
import { extrasDefaults, nextColor, parseOptionListSave, parseOptionName, usageText } from "./parse.js";

const stages = defineOptionList({
  slug: "stages",
  title: "Stages",
  hint: "",
  labels: { singular: "Stage", plural: "Stages" },
  color: "palette",
  extras: defineSettings({
    category: {
      kind: "select",
      label: "Category",
      options: [
        { value: "open", label: "Open" },
        { value: "active", label: "Active" },
      ],
      default: "open",
    },
  }),
});

const palette = defineOptionList({
  slug: "palette",
  title: "Palette",
  hint: "",
  labels: { singular: "Color", plural: "Colors" },
  color: "own",
  extras: {},
});

const red = "0190a1b2-0000-7000-8000-000000000001";
const blue = "0190a1b2-0000-7000-8000-000000000002";
const wishlist = "0190a1b2-0000-7000-8000-00000000000a";
const applied = "0190a1b2-0000-7000-8000-00000000000b";
const ghosted = "0190a1b2-0000-7000-8000-00000000000c";

test("a save of existing and new options is accepted, names trimmed", () => {
  expect(
    parseOptionListSave(stages, {
      options: [
        { id: applied, name: " Applied ", color: blue, extras: { category: "active" } },
        { name: "Wishlist", color: red, extras: { category: "open" } },
      ],
      deleted: [], replacements: {},
    }),
  ).toEqual({
    ok: true,
    value: {
      options: [
        { id: applied, name: "Applied", color: blue, extras: { category: "active" } },
        { name: "Wishlist", color: red, extras: { category: "open" } },
      ],
      deleted: [], replacements: {},
    },
  });
});

test("Palette colors are hex values, stored lowercase", () => {
  expect(parseOptionListSave(palette, { options: [{ name: "Red", color: "#EF4444", extras: {} }], deleted: [], replacements: {} })).toEqual({
    ok: true,
    value: { options: [{ name: "Red", color: "#ef4444", extras: {} }], deleted: [], replacements: {} },
  });
  for (const color of ["red", "#fff", "#12345g", red]) {
    expect(parseOptionListSave(palette, { options: [{ name: "Red", color, extras: {} }], deleted: [], replacements: {} })).toEqual({
      ok: false,
      message: 'Color "Red" must be a hex color like #3b82f6.',
    });
  }
});

test("a list option's color must be a Palette color id", () => {
  expect(
    parseOptionListSave(stages, { options: [{ name: "Applied", color: "#ef4444", extras: { category: "open" } }], deleted: [], replacements: {} }),
  ).toEqual({ ok: false, message: 'Stage "Applied" needs a color from the Palette.' });
});

test("names must be present, short and unique ignoring case", () => {
  const save = (names: string[]) =>
    parseOptionListSave(palette, { options: names.map((name) => ({ name, color: "#ef4444", extras: {} })), deleted: [], replacements: {} });

  expect(save(["  "])).toEqual({ ok: false, message: "Every color needs a name." });
  expect(save(["x".repeat(81)])).toEqual({ ok: false, message: "Color names can be at most 80 characters." });
  expect(save(["Red", "red "])).toEqual({ ok: false, message: 'There are two colors named "red".' });
});

test("extras must be exactly the list's extras, each valid", () => {
  const save = (extras: unknown) =>
    parseOptionListSave(stages, { options: [{ name: "Applied", color: red, extras }], deleted: [], replacements: {} });

  expect(save({ category: "won" })).toEqual({ ok: false, message: 'Stage "Applied": Category must be one of its choices.' });
  expect(save({})).toEqual({ ok: false, message: 'Stage "Applied": Category must be one of its choices.' });
  expect(save({ category: "open", colorful: true })).toEqual({ ok: false, message: 'Stage "Applied": unknown field colorful.' });
});

test("ids are uuids and appear once", () => {
  const option = (id: unknown) => ({ id, name: `Stage ${String(id)}`, color: red, extras: { category: "open" } });

  expect(parseOptionListSave(stages, { options: [option("1")], deleted: [], replacements: {} })).toEqual({
    ok: false,
    message: "The list has an option with an invalid id.",
  });
  expect(
    parseOptionListSave(stages, {
      options: [option(applied), { ...option(applied), name: "Other" }],
      deleted: [], replacements: {},
    }),
  ).toEqual({ ok: false, message: "The list has the same option twice." });
});

test("deleted options are named, and only they can be replaced, by an option that stays", () => {
  const options = [{ id: applied, name: "Applied", color: red, extras: { category: "active" } }];
  const save = (deleted: string[], replacements: Record<string, string>) =>
    parseOptionListSave(stages, { options, deleted, replacements });

  expect(save([ghosted], { [ghosted]: applied })).toEqual({
    ok: true,
    value: { options, deleted: [ghosted], replacements: { [ghosted]: applied } },
  });
  expect(save([applied], {})).toEqual({ ok: false, message: "An option can't both stay and be deleted." });
  expect(save([], { [ghosted]: applied })).toEqual({ ok: false, message: "Only a deleted option can be replaced." });
  expect(save([ghosted], { [ghosted]: wishlist })).toEqual({
    ok: false,
    message: "A replacement must be an option that stays.",
  });
  expect(save(["1"], {})).toEqual({ ok: false, message: "The list has an option with an invalid id." });
});

test("a save that is not a list of options is rejected", () => {
  for (const input of [null, [], { options: {} }, { options: [], replacements: [] }, { options: [null], deleted: [], replacements: {} }]) {
    expect(parseOptionListSave(stages, input)).toMatchObject({ ok: false });
  }
});

test("a quick-add takes a trimmed name", () => {
  expect(parseOptionName(stages, { name: " Screening " })).toEqual({ ok: true, value: "Screening" });
  expect(parseOptionName(stages, { name: "" })).toEqual({ ok: false, message: "Every stage needs a name." });
  expect(parseOptionName(stages, "Screening")).toEqual({ ok: false, message: "Every stage needs a name." });
});

test("new options take Palette colors in turn", () => {
  expect(nextColor([red, blue], 0)).toBe(red);
  expect(nextColor([red, blue], 1)).toBe(blue);
  expect(nextColor([red, blue], 2)).toBe(red);
  expect(nextColor([], 3)).toBeUndefined();
});

test("a new option's extras start at their defaults", () => {
  expect(extrasDefaults(stages)).toEqual({ category: "open" });
  expect(extrasDefaults(palette)).toEqual({});
});

test("usage is told in records", () => {
  expect(usageText(1)).toBe("1 record");
  expect(usageText(3)).toBe("3 records");
});

test.fails("1.2: a NUL in an option name is stripped or refused", () => {
  expect(JSON.stringify(parseOptionName(stages, { name: `Ap${String.fromCharCode(0)}plied` }))).not.toContain("\\u0000");
});
