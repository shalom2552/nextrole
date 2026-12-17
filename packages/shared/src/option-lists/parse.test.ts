import { expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { defineSettings } from "../settings/settings.js";
import { defineOptionList, initialOption, type Option, optionGroups } from "./definition.js";
import { extrasDefaults, nextColor, optionNameTaken, parseOptionCreate, parseOptionListSave, parseOptionName } from "./parse.js";
import { stagesList } from "./registry.js";

const stages = defineOptionList({
  slug: "stages",
  title: "Stages",
  hint: "",
  labels: { title: { one: "Stage", many: "Stages" }, sentence: { one: "stage", many: "stages" } },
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
  labels: { title: { one: "Color", many: "Colors" }, sentence: { one: "color", many: "colors" } },
  color: "own",
  extras: {},
});

const optionLabel = (list: { labels: typeof stages.labels }, name: string) => copy.optionLists.errors.optionLabel(list.labels, name);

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
      deleted: [],
      replacements: {},
    }),
  ).toEqual({
    ok: true,
    value: {
      options: [
        { id: applied, name: "Applied", color: blue, extras: { category: "active" } },
        { name: "Wishlist", color: red, extras: { category: "open" } },
      ],
      deleted: [],
      replacements: {},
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
      message: copy.optionLists.errors.hexColor(optionLabel(palette, "Red")),
    });
  }
});

test("a list option's color must be a Palette color id", () => {
  expect(parseOptionListSave(stages, { options: [{ name: "Applied", color: "#ef4444", extras: { category: "open" } }], deleted: [], replacements: {} })).toEqual({
    ok: false,
    message: copy.optionLists.errors.paletteColor(optionLabel(stages, "Applied")),
  });
});

test("names must be present, short and unique ignoring case", () => {
  const save = (names: string[]) => parseOptionListSave(palette, { options: names.map((name) => ({ name, color: "#ef4444", extras: {} })), deleted: [], replacements: {} });

  expect(save(["  "])).toEqual({ ok: false, message: copy.optionLists.errors.nameRequired(palette.labels) });
  expect(save(["x".repeat(81)])).toEqual({ ok: false, message: copy.server.tooLongError(copy.optionLists.errors.namesLabel(palette.labels), 80) });
  expect(save(["Red", "RED "])).toEqual({ ok: false, message: copy.optionLists.errors.duplicateName(palette.labels, "RED") });
});

test("extras must be exactly the list's extras, each valid", () => {
  const save = (extras: unknown) => parseOptionListSave(stages, { options: [{ name: "Applied", color: red, extras }], deleted: [], replacements: {} });

  expect(save({ category: "won" })).toEqual({ ok: false, message: copy.optionLists.errors.extra(optionLabel(stages, "Applied"), copy.app.settings.mustBeOneOfChoices("Category")) });
  expect(save({})).toEqual({ ok: false, message: copy.optionLists.errors.extra(optionLabel(stages, "Applied"), copy.app.settings.mustBeOneOfChoices("Category")) });
  expect(save({ category: "open", colorful: true })).toEqual({ ok: false, message: copy.optionLists.errors.unknownExtra(optionLabel(stages, "Applied"), "colorful") });
});

test("ids are uuids and appear once", () => {
  const option = (id: unknown) => ({ id, name: `Stage ${String(id)}`, color: red, extras: { category: "open" } });

  expect(parseOptionListSave(stages, { options: [option("1")], deleted: [], replacements: {} })).toEqual({
    ok: false,
    message: copy.optionLists.errors.invalidId,
  });
  expect(
    parseOptionListSave(stages, {
      options: [option(applied), { ...option(applied), name: "Other" }],
      deleted: [],
      replacements: {},
    }),
  ).toEqual({ ok: false, message: copy.optionLists.errors.sameOptionTwice });
});

test("deleted options are named, and only they can be replaced, by an option that stays", () => {
  const options = [{ id: applied, name: "Applied", color: red, extras: { category: "active" } }];
  const save = (deleted: string[], replacements: Record<string, string>) => parseOptionListSave(stages, { options, deleted, replacements });

  expect(save([ghosted], { [ghosted]: applied })).toEqual({
    ok: true,
    value: { options, deleted: [ghosted], replacements: { [ghosted]: applied } },
  });
  expect(save([applied], {})).toEqual({ ok: false, message: copy.optionLists.errors.keptAndDeleted });
  expect(save([], { [ghosted]: applied })).toEqual({ ok: false, message: copy.optionLists.errors.replacedNotDeleted });
  expect(save([ghosted], { [ghosted]: wishlist })).toEqual({
    ok: false,
    message: copy.optionLists.errors.replacementNotKept,
  });
  expect(save(["1"], {})).toEqual({ ok: false, message: copy.optionLists.errors.invalidId });
});

test("a save that is not a list of options is rejected", () => {
  for (const input of [null, [], { options: {} }, { options: [], replacements: [] }, { options: [null], deleted: [], replacements: {} }]) {
    expect(parseOptionListSave(stages, input)).toMatchObject({ ok: false });
  }
});

test("a quick-add takes a trimmed name, NUL dropped", () => {
  expect(parseOptionName(stages, { name: " Screening " })).toEqual({ ok: true, value: "Screening" });
  expect(parseOptionName(stages, { name: "" })).toEqual({ ok: false, message: copy.optionLists.errors.nameRequired(stages.labels) });
  expect(parseOptionName(stages, "Screening")).toEqual({ ok: false, message: copy.optionLists.errors.nameRequired(stages.labels) });
  expect(parseOptionName(stages, { name: `Ap${String.fromCharCode(0)}plied` })).toEqual({ ok: true, value: "Applied" });
});

test("a quick-add refuses a name the list has, whatever its case", () => {
  const taken = parseOptionName(stages, { name: " applied " }, ["Wishlist", "Applied"]);
  expect(taken).toEqual({ ok: false, message: optionNameTaken(stages, "applied") });
  expect(parseOptionName(stages, { name: "Ghosted" }, ["Wishlist", "Applied"])).toEqual({ ok: true, value: "Ghosted" });
});

test("option create accepts optional color and extras and rejects bad ones", () => {
  expect(parseOptionCreate(stagesList, { name: "Offer", color: blue, extras: { category: "won" } })).toEqual({
    ok: true,
    value: { name: "Offer", color: blue, extras: { category: "won" } },
  });
  expect(parseOptionCreate(stagesList, { name: "Offer" })).toEqual({ ok: true, value: { name: "Offer" } });
  expect(parseOptionCreate(stagesList, { name: "Offer", color: "not-a-uuid" })).toMatchObject({ ok: false });
  expect(parseOptionCreate(stagesList, { name: "Offer", extras: { category: "nope" } })).toMatchObject({ ok: false });
  expect(parseOptionCreate(stagesList, { name: "Offer", extras: "bad" })).toEqual({
    ok: false,
    message: copy.optionLists.errors.extrasNotObject(copy.optionLists.errors.optionLabel(stagesList.labels, "Offer")),
  });
});

test("a new option takes the color its list uses least, the first in Colors order on a tie", () => {
  const green = "0190a1b2-0000-7000-8000-0000000000c3";
  expect(nextColor([red, blue, green], [])).toBe(red);
  expect(nextColor([red, blue, green], [red])).toBe(blue);
  expect(nextColor([red, blue, green], [red, green])).toBe(blue);
  expect(nextColor([red, blue, green], [red, blue, green, blue])).toBe(red);
  expect(nextColor([red, blue], [red, red, "0190a1b2-0000-7000-8000-0000000000ff"])).toBe(blue);
  expect(nextColor([], [red])).toBeUndefined();
});

test("a new option's extras start at their defaults", () => {
  expect(extrasDefaults(stages)).toEqual({ category: "open" });
  expect(extrasDefaults(palette)).toEqual({});
});

test("a new Stage starts in the active category", () => {
  expect(extrasDefaults(stagesList)).toEqual({ category: "active" });
});

test("a Stage save needs one of the four categories", () => {
  const save = (extras: unknown) =>
    parseOptionListSave(stagesList, {
      options: [
        { name: "Wishlist", color: red, extras: { category: "open" } },
        { name: "Offer", color: blue, extras },
      ],
      deleted: [],
      replacements: {},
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
    message: copy.optionLists.stages.rule,
  });
  expect(save([stage("Applied", "active", applied)], [wishlist])).toEqual({ ok: false, message: copy.optionLists.stages.rule });
  expect(save([], [applied, wishlist])).toEqual({ ok: false, message: copy.optionLists.stages.rule });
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
  expect(optionGroups(stagesList, options)?.map((group) => ({ value: group.value, label: group.label, names: group.options.map((one) => one.name) }))).toEqual([
    { value: "open", label: copy.optionLists.fixed.stageCategories.open, names: ["Wishlist", "Saved"] },
    { value: "active", label: copy.optionLists.fixed.stageCategories.active, names: ["Applied"] },
    { value: "won", label: copy.optionLists.fixed.stageCategories.won, names: [] },
    { value: "lost", label: copy.optionLists.fixed.stageCategories.lost, names: [] },
  ]);
  expect(optionGroups(palette, options)).toBeNull();
});
