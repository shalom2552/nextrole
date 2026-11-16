import { expect, test } from "vitest";
import { changeLabel, listName } from "./change-labels.js";
import type { CustomFieldDefinition } from "./fields/custom-fields.js";

test("a label leads with the thing, then what happened to it", () => {
  expect(changeLabel.added("contact", "Amit Levi")).toMatch(/^Contact “Amit Levi” /);
  expect(changeLabel.deleted("field", "Founded")).toMatch(/^Field “Founded” /);
  expect(changeLabel.changed({ text: "Kind", user: false }, "Acme")).toMatch(/^Kind of “Acme” /);
});

test("the user's own names are quoted, the app's words are not", () => {
  expect(changeLabel.changed({ text: "Motto", user: true }, "Acme")).toMatch(/^“Motto” of “Acme”/);
  expect(changeLabel.addedTo("Remote", listName({ slug: "locations", title: "Locations" }))).toMatch(/ Locations$/);
  expect(changeLabel.addedTo("Remote", listName({ slug: "0190a1b2-0000-7000-8000-000000000001", title: "Modes" }))).toMatch(/ “Modes”$/);
});

test("a field's patch is named by what it changed, with the new value", () => {
  const founded = { id: "f", entityType: "organizations", label: "Founded", position: 0, showInTable: false, kind: "text" } as CustomFieldDefinition;
  const noList = () => undefined;
  expect(changeLabel.fieldPatched(founded, { ...founded, kind: "date", time: false }, noList)).toMatch(/^“Founded” .*Date/);
  expect(changeLabel.fieldPatched(founded, { ...founded, label: "Started" }, noList)).toMatch(/“Founded”.*“Started”/);
  const tags: CustomFieldDefinition = { ...founded, label: "Tags", kind: "list", list: "locations", several: false };
  expect(changeLabel.fieldPatched(tags, { ...tags, several: true }, noList)).toMatch(/^“Tags”: Allow multiple on/);
  expect(changeLabel.fieldPatched(tags, { ...tags, list: "0190a1b2-0000-7000-8000-000000000001" }, () => "Modes")).toMatch(/^“Tags”: List .*“Modes”/);
});

test("a list save is named by the one thing it changed", () => {
  const definition = { slug: "locations", title: "Locations", labels: { singular: "Location", plural: "Locations" }, color: "palette", extras: {} } as const;
  const before = [
    { id: "a", name: "Haifa", position: 0, color: "red", extras: {} },
    { id: "b", name: "Tel Aviv", position: 1, color: "blue", extras: {} },
  ];
  const save = (options: { id?: string; name: string; color: string }[], deleted: string[] = []) =>
    changeLabel.optionsSaved(definition, before, { options: options.map((option) => ({ extras: {}, ...option })), deleted, replacements: {} });
  const [haifa, telAviv] = before.map(({ id, name, color }) => ({ id, name, color }));
  if (!haifa || !telAviv) throw new Error("no options");

  expect(save([{ ...haifa, name: "Akko" }, telAviv])).toMatch(/^“Haifa” renamed .*“Akko”/);
  expect(save([{ ...haifa, color: "green" }, telAviv])).toMatch(/^Color of “Haifa”/);
  expect(save([telAviv, haifa])).toMatch(/^Locations reordered/);
  expect(save([haifa, telAviv, { name: "Eilat", color: "red" }])).toMatch(/^“Eilat” added/);
  expect(save([telAviv], ["a"])).toMatch(/^Location “Haifa”.* deleted/);
  expect(save([{ ...telAviv, name: "Jaffa" }, { ...haifa, name: "Akko" }])).toMatch(/^Locations edited/);
});
