import { type CustomFieldDefinition, customFieldKindLabels, customFieldSettingLabels, type ListChoice } from "./fields/custom-fields.js";
import type { Option, OptionListDefinition, OptionListSave } from "./option-lists/definition.js";
import { isBuiltInList, optionLists } from "./option-lists/registry.js";
import { isRecord } from "./parse.js";
import { entityTypeOf } from "./registry.js";

// Every change's label, which is also its toast and what Undo's toast names. The thing comes first, then what happened
// to it ("Field “Founded” deleted", "“Founded” is now Text"); text the user gave is in curly quotes, the app's own
// words are not.

// A name in a label: `user` when the user typed it (a record's title, a custom field's label, a list of their own).
export interface LabelName {
  text: string;
  user: boolean;
}

export const quote = (text: string) => `“${text}”`;
export const named = (name: LabelName) => (name.user ? quote(name.text) : name.text);
// A built-in list's title is the app's word; a list of the user's own is their text.
export const listName = (definition: Pick<OptionListDefinition, "slug" | "title">): LabelName => ({ text: definition.title, user: !isBuiltInList(definition.slug) });
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const changeLabel = {
  // `thing` is the kind of thing, lowercase ("contact", "list", "field", "work mode").
  added: (thing: string, name: string) => `${capital(thing)} ${quote(name)} added`,
  edited: (thing: string, name: string) => `${capital(thing)} ${quote(name)} edited`,
  deleted: (thing: string, name: string) => `${capital(thing)} ${quote(name)} deleted`,
  duplicated: (thing: string, name: string) => `${capital(thing)} ${quote(name)} duplicated`,
  deletedCount: (count: number, things: string) => `${count} ${things} deleted`,
  editedCount: (count: number, things: string) => `${count} ${things} edited`,
  // One value set on several records: "Stage of 3 applications is now “Screening”", "“Work mode” of 3 applications cleared".
  changedCount: (what: LabelName, count: number, things: string, to: string | null) =>
    `${capital(named(what))} of ${count} ${things} ${to === null ? "cleared" : `is now ${quote(to)}`}`,
  renamed: (was: string, now: string) => `${quote(was)} renamed to ${quote(now)}`,
  // A value of something named: "Kind of “Acme” changed", "“Founded” of “Acme” changed", "Color of “Red” changed".
  changed: (what: LabelName, of: string) => `${capital(named(what))} of ${quote(of)} changed`,
  // A part of something named, added or gone: "Stage history entry of “Acme” deleted".
  partOf: (what: LabelName, of: string, how: "added" | "deleted") => `${capital(named(what))} of ${quote(of)} ${how}`,
  // A value of something named, with its new value: "Stage of “Acme · Engineer” is now “Screening”".
  nowIs: (what: LabelName, of: string, to: string) => `${capital(named(what))} of ${quote(of)} is now ${quote(to)}`,
  // A setting of something named, with its new value: "“Referrer”: Links to Organizations", "“Tags”: Allow multiple off".
  set: (what: LabelName, of: string, to: string) => `${quote(of)}: ${named(what)} ${to}`,
  // Something with no one name: "Accent color changed", "Organization fields reordered", "“Sizes” reordered".
  changedWhole: (what: LabelName, how: "changed" | "edited" | "reordered") => `${capital(named(what))} ${how}`,
  addedTo: (name: string, list: LabelName) => `${quote(name)} added to ${named(list)}`,
  isNow: (field: string, kind: string) => `${quote(field)} is now ${kind}`,
  linked: (from: string, to: string) => `${quote(from)} linked to ${quote(to)}`,
  unlinked: (from: string, to: string) => `${quote(from)} unlinked from ${quote(to)}`,
  linkChanged: (what: string, from: string, to: string) => `${capital(what)} of ${quote(from)} at ${quote(to)} changed`,
  fieldPatched,
  optionsSaved,
};

// Names what a field's patch changed: its type or name, else the setting and its new value (a patch's other keys keep
// their values). `userListTitle` gives a list of the user's own its title.
function fieldPatched(current: CustomFieldDefinition<ListChoice>, next: CustomFieldDefinition<ListChoice>, userListTitle: (id: string) => string | undefined): string {
  if (next.kind !== current.kind) return changeLabel.isNow(next.label, customFieldKindLabels[next.kind]);
  if (next.label !== current.label) return changeLabel.renamed(current.label, next.label);
  const [was, now] = [current, next] as unknown as Record<string, unknown>[];
  const setting = (Object.keys(customFieldSettingLabels) as (keyof typeof customFieldSettingLabels)[]).find(
    (key) => JSON.stringify(was?.[key]) !== JSON.stringify(now?.[key]),
  );
  if (!setting) return changeLabel.edited("field", next.label);
  return changeLabel.set({ text: customFieldSettingLabels[setting], user: false }, next.label, settingValue(now?.[setting], userListTitle));
}

function settingValue(value: unknown, userListTitle: (id: string) => string | undefined): string {
  if (typeof value === "boolean") return value ? "on" : "off";
  if (value === null) return "none";
  if (typeof value === "number") return String(value);
  if (isRecord(value) && typeof value.new === "string") return quote(value.new);
  if (typeof value !== "string") return String(value);
  const builtIn = optionLists.find((list) => list.slug === value);
  if (builtIn) return builtIn.title;
  const type = entityTypeOf(value);
  if (type) return type.labels.plural;
  return quote(userListTitle(value) ?? value);
}

// Names what a whole-list save did: what it deleted, or the one rename, color, extra, addition or reorder it made.
function optionsSaved(definition: OptionListDefinition, before: readonly Option[], save: OptionListSave): string {
  const singular = definition.labels.singular.toLowerCase();
  if (save.deleted.length > 1) return changeLabel.deletedCount(save.deleted.length, definition.labels.plural.toLowerCase());
  const gone = save.deleted[0] && before.find((option) => option.id === save.deleted[0]);
  if (gone) return changeLabel.deleted(singular, gone.name);
  const edits: string[] = [];
  for (const draft of save.options) {
    const was = before.find((option) => option.id === draft.id);
    if (!was) {
      edits.push(changeLabel.addedTo(draft.name, listName(definition)));
      continue;
    }
    if (was.name !== draft.name) edits.push(changeLabel.renamed(was.name, draft.name));
    if (was.color !== draft.color) edits.push(changeLabel.changed({ text: "color", user: false }, draft.name));
    for (const [key, extra] of Object.entries(definition.extras)) {
      if (JSON.stringify(was.extras[key]) !== JSON.stringify(draft.extras[key])) edits.push(changeLabel.changed({ text: extra.label, user: false }, draft.name));
    }
  }
  const kept = save.options.filter((draft) => draft.id !== undefined).map((draft) => draft.id);
  if (kept.join() !== before.filter((option) => kept.includes(option.id)).map((option) => option.id).join()) {
    edits.push(changeLabel.changedWhole(listName(definition), "reordered"));
  }
  return edits.length === 1 && edits[0] ? edits[0] : changeLabel.changedWhole(listName(definition), "edited");
}

// What Undo and Redo show about a change: done, or refused and why. The label leads, so its quotes never nest.
export const moveLabel = {
  undone: (label: string) => `Undone: ${label}`,
  redone: (label: string) => `Redone: ${label}`,
  refused: (verb: "undo" | "redo", label: string, reason: string) => `Can't ${verb}: ${label}. ${reason}`,
  alreadyUndone: (label: string) => `Already undone: ${label}.`,
};
