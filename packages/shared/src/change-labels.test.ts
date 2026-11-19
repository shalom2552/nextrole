import { expect, test } from "vitest";
import { changeLabel, listName, moveLabel } from "./change-labels.js";
import { terms } from "./copy/terms.js";
import type { CustomFieldDefinition } from "./fields/custom-fields.js";

test("a label leads with the thing, then what happened to it", () => {
  expect(changeLabel.added(terms.contact, "Amit Levi")).toMatch(/^Contact “Amit Levi” /);
  expect(changeLabel.deleted(terms.field, "Founded")).toMatch(/^Field “Founded” /);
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
  const definition = { slug: "locations", title: "Locations", labels: { title: { one: "Location", many: "Locations" }, sentence: { one: "location", many: "locations" } }, color: "palette", extras: {} } as const;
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

test("each label names its thing in quotes and says what happened", () => {
  expect(changeLabel.edited(terms.contact, "Amit Levi")).toMatch(/^Contact “Amit Levi” .*edited/);
  expect(changeLabel.deletedCount(3, terms.contact)).toMatch(/^3 contacts /);
  expect(changeLabel.linked("Amit Levi", "Acme")).toMatch(/^“Amit Levi” linked .*“Acme”/);
  expect(changeLabel.unlinked("Amit Levi", "Acme")).toMatch(/^“Amit Levi” unlinked .*“Acme”/);
  expect(changeLabel.linkChanged(terms.role, "Amit Levi", "Acme")).toMatch(/^Role of “Amit Levi” .*“Acme”/);
});

test("a bulk change names the value, how many records, and the new value", () => {
  expect(changeLabel.changedCount({ text: "Stage", user: false }, 3, terms.application, "Screening")).toMatch(/^Stage of 3 applications .*“Screening”$/);
  expect(changeLabel.changedCount({ text: "Work mode", user: true }, 3, terms.application, null)).toMatch(/^“Work mode” of 3 applications .*cleared$/);
  expect(changeLabel.editedCount(3, terms.application)).toMatch(/^3 applications .*edited$/);
});

test("a field's setting is named with its new value in the user's words", () => {
  const base = { id: "f", entityType: "organizations", label: "Score", position: 0, showInTable: false } as const;
  const noList = () => undefined;
  const score: CustomFieldDefinition = { ...base, kind: "number", min: null, max: 5 };
  expect(changeLabel.fieldPatched(score, { ...score, max: 10 }, noList)).toMatch(/^“Score”: Max 10/);
  expect(changeLabel.fieldPatched(score, { ...score, max: null }, noList)).toMatch(/^“Score”: Max none/);

  const link: CustomFieldDefinition = { ...base, label: "Referrer", kind: "relation", target: "contacts", several: false };
  expect(changeLabel.fieldPatched(link, { ...link, target: "organizations" }, noList)).toMatch(/^“Referrer”: Links to Organizations/);

  const list: CustomFieldDefinition = { ...base, label: "Office", kind: "list", list: "roles", several: false };
  expect(changeLabel.fieldPatched(list, { ...list, list: "locations" }, noList)).toMatch(/: List Locations$/);
  expect(changeLabel.fieldPatched(list, { ...list, list: { new: "Offices" } }, noList)).toMatch(/: List “Offices”$/);
  const unknown = "0190a1b2-0000-7000-8000-000000000009";
  expect(changeLabel.fieldPatched(list, { ...list, list: unknown }, noList)).toMatch(new RegExp(`: List “${unknown}”$`));
});

test("a field's patch that changes no named setting reads as the field edited", () => {
  const field: CustomFieldDefinition = { id: "f", entityType: "organizations", label: "Motto", position: 0, showInTable: false, kind: "text" };

  expect(changeLabel.fieldPatched(field, { ...field, position: 3 }, () => undefined)).toMatch(/^Field “Motto” .*edited/);
});

test("a list save that deletes several options counts them, and one that changes an extra names it", () => {
  const definition = {
    slug: "stages",
    title: "Stages",
    labels: { title: { one: "Stage", many: "Stages" }, sentence: { one: "stage", many: "stages" } },
    color: "palette",
    extras: { category: { kind: "select", label: "Category", options: [{ value: "open", label: "Open" }], default: "open" } },
  } as const;
  const before = [
    { id: "a", name: "Applied", position: 0, color: "red", extras: { category: "open" } },
    { id: "b", name: "Offer", position: 1, color: "blue", extras: { category: "open" } },
    { id: "c", name: "Hired", position: 2, color: "green", extras: { category: "open" } },
  ];
  const [applied, offer, hired] = before;
  if (!applied || !offer || !hired) throw new Error("no options");

  expect(changeLabel.optionsSaved(definition, before, { options: [applied], deleted: ["b", "c"], replacements: {} })).toMatch(/^2 stages /);
  const recategorized = { ...offer, extras: { category: "closed" } };
  expect(changeLabel.optionsSaved(definition, before, { options: [applied, recategorized, hired], deleted: [], replacements: {} })).toMatch(
    /^Category of “Offer” /,
  );
});

test("undo and redo lead with what they did, then the change's own label", () => {
  const label = "Contact “Amit Levi” added";
  const reason = "It was deleted since.";
  const said = {
    undone: moveLabel.undone(label),
    redone: moveLabel.redone(label),
    alreadyUndone: moveLabel.alreadyUndone(label),
    undoRefused: moveLabel.refused("undo", label, reason),
    redoRefused: moveLabel.refused("redo", label, reason),
  };

  for (const text of Object.values(said)) expect(text.indexOf(label)).toBeGreaterThan(0);
  const leads = Object.values(said).map((text) => text.slice(0, text.indexOf(label)));
  expect(new Set(leads).size).toBe(leads.length);
  expect(said.undone).toMatch(/undone/i);
  expect(said.redone).toMatch(/redone/i);
  expect(said.undoRefused).toMatch(/undo/i);
  expect(said.redoRefused).toMatch(/redo/i);
  expect(said.undoRefused).toContain(reason);
});
