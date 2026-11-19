import { expect, test } from "vitest";
import { defineSettings } from "../settings/settings.js";
import { defineOptionList, initialOption, type Option, optionGroups } from "./definition.js";
import { countText, extrasDefaults, nextColor, optionNameTaken, optionUsersText, parseOptionListSave, parseOptionName, usageText } from "./parse.js";
import { stagesList } from "./registry.js";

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
      message: expect.stringMatching(/“Red”.*#3b82f6/),
    });
  }
});

test("a list option's color must be a Palette color id", () => {
  expect(
    parseOptionListSave(stages, { options: [{ name: "Applied", color: "#ef4444", extras: { category: "open" } }], deleted: [], replacements: {} }),
  ).toEqual({ ok: false, message: expect.stringMatching(/“Applied”.*Palette/) });
});

test("names must be present, short and unique ignoring case", () => {
  const save = (names: string[]) =>
    parseOptionListSave(palette, { options: names.map((name) => ({ name, color: "#ef4444", extras: {} })), deleted: [], replacements: {} });

  expect(save(["  "])).toEqual({ ok: false, message: "Every color needs a name." });
  expect(save(["x".repeat(81)])).toEqual({ ok: false, message: "Color names can be at most 80 characters." });
  expect(save(["Red", "red "])).toEqual({ ok: false, message: expect.stringContaining("“red”") });
});

test("extras must be exactly the list's extras, each valid", () => {
  const save = (extras: unknown) =>
    parseOptionListSave(stages, { options: [{ name: "Applied", color: red, extras }], deleted: [], replacements: {} });

  expect(save({ category: "won" })).toEqual({ ok: false, message: expect.stringMatching(/“Applied”.*Category/) });
  expect(save({})).toEqual({ ok: false, message: expect.stringMatching(/“Applied”.*Category/) });
  expect(save({ category: "open", colorful: true })).toEqual({ ok: false, message: expect.stringMatching(/“Applied”.*colorful/) });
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

test("a quick-add refuses a name the list has, whatever its case", () => {
  const taken = parseOptionName(stages, { name: " applied " }, ["Wishlist", "Applied"]);
  expect(taken).toEqual({ ok: false, message: optionNameTaken(stages, "applied") });
  expect(parseOptionName(stages, { name: "Ghosted" }, ["Wishlist", "Applied"])).toEqual({ ok: true, value: "Ghosted" });
});

test("the taken-name refusal names the option with a or an", () => {
  const offices = { ...stages, labels: { singular: "Office", plural: "Offices" } };
  expect(optionNameTaken(stages, "applied")).toMatch(/^A stage .*applied/);
  expect(optionNameTaken(offices, "Paris")).toMatch(/^An office .*Paris/);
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

test("an option's users name records and links apart, as a list like Roles has both", () => {
  expect(optionUsersText({ records: 2, links: 1 })).toBe("2 records and 1 link");
  expect(optionUsersText({ records: 0, links: 3 })).toBe("3 links");
  expect(optionUsersText({ records: 1, links: 0 })).toBe("1 record");
});

test("a count takes the word its number needs, in lower case", () => {
  const labels = { singular: "Application", plural: "Applications" };
  expect(countText(1, labels)).toBe("1 application");
  expect(countText(0, labels)).toBe("0 applications");
});

test("a NUL in an option name is dropped", () => {
  expect(parseOptionName(stages, { name: `Ap${String.fromCharCode(0)}plied` })).toEqual({ ok: true, value: "Applied" });
});

test("the Stages list takes its category choices from the fixed Stage categories", () => {
  const { category } = stagesList.extras;
  expect(category).toMatchObject({ kind: "select", options: [
      { value: "open", label: "Open" },
      { value: "active", label: "Active" },
      { value: "won", label: "Won" },
      { value: "lost", label: "Lost" },
    ], default: "active" });
  expect(extrasDefaults(stagesList)).toEqual({ category: "active" });
});

test("a Stage save needs one of the four categories", () => {
  const save = (extras: unknown) =>
    parseOptionListSave(stagesList, {
      options: [
        { name: "Wishlist", color: red, extras: { category: "open" } },
        { name: "Offer", color: blue, extras },
      ],
      deleted: [], replacements: {},
    });
  expect(save({ category: "won" })).toMatchObject({ ok: true });
  expect(save({ category: "closed" })).toMatchObject({ ok: false });
  expect(save({})).toMatchObject({ ok: false });
});

const stage = (name: string, category: string, id?: string) => ({ ...(id && { id }), name, color: red, extras: { category } });

test("the Stages list keeps at least one open stage", () => {
  const save = (options: unknown[], deleted: string[] = []) => parseOptionListSave(stagesList, { options, deleted, replacements: {} });
  expect(save([stage("Applied", "active", applied), stage("Wishlist", "open", wishlist)])).toMatchObject({ ok: true });
  expect(save([stage("Applied", "active", applied), stage("Wishlist", "won", wishlist)])).toEqual({
    ok: false,
    message: "Keep at least one open stage.",
  });
  expect(save([stage("Applied", "active", applied)], [wishlist])).toEqual({ ok: false, message: "Keep at least one open stage." });
  expect(save([], [applied, wishlist])).toEqual({ ok: false, message: "Keep at least one open stage." });
});

test("a list with no rule takes any options", () => {
  expect(parseOptionListSave(stages, { options: [stage("Applied", "active")], deleted: [], replacements: {} })).toMatchObject({ ok: true });
});

const option = (id: string, name: string, position: number, category: string): Option => ({ id, name, position, color: red, extras: { category } });

test("a new record starts on the first open stage by position", () => {
  const options = [option(applied, "Applied", 0, "active"), option(ghosted, "Saved", 2, "open"), option(wishlist, "Wishlist", 1, "open")];
  expect(initialOption(stagesList, options)?.id).toBe(wishlist);
  expect(initialOption(stagesList, [option(applied, "Applied", 0, "active")])).toBeUndefined();
  expect(initialOption(palette, options)).toBeUndefined();
});

test("the Stage picker groups stages by category, in category order, each by position", () => {
  const options = [option(applied, "Applied", 0, "active"), option(ghosted, "Saved", 2, "open"), option(wishlist, "Wishlist", 1, "open")];
  expect(stagesList.pickerGroups).toBe("category");
  expect(
    optionGroups(stagesList, options)?.map((group) => ({ value: group.value, label: group.label, names: group.options.map((one) => one.name) })),
  ).toEqual([
    { value: "open", label: "Open", names: ["Wishlist", "Saved"] },
    { value: "active", label: "Active", names: ["Applied"] },
    { value: "won", label: "Won", names: [] },
    { value: "lost", label: "Lost", names: [] },
  ]);
  expect(optionGroups(palette, options)).toBeNull();
});
