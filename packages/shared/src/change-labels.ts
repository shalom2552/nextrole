import { copy, type Noun, quote } from "./copy/index.js";
import { type CustomFieldDefinition, customFieldKindLabels, customFieldSettingLabels, type ListChoice } from "./fields/custom-fields.js";
import type { Option, OptionListDefinition, OptionListSave } from "./option-lists/definition.js";
import { isBuiltInList, optionLists } from "./option-lists/registry.js";
import { isRecord } from "./parse.js";
import { entityTypeOf } from "./registry.js";

// What a change's label names: an app word, or text the user gave, which `changes` quotes.

// A name in a label: `user` when the user typed it (a record's title, a custom field's label, a list of their own).
export interface LabelName {
  text: string;
  user: boolean;
}

export const named = (name: LabelName) => (name.user ? quote(name.text) : name.text);
// A built-in list's title is the app's word; a list of the user's own is their text.
export const listName = (definition: Pick<OptionListDefinition, "slug" | "title">): LabelName => ({ text: definition.title, user: !isBuiltInList(definition.slug) });

const { changes } = copy;

export const changeLabel = {
  // An app word in a name (`LabelName` with `user: false`) is given in its title form, since a label starts with it.
  added: changes.added,
  edited: changes.edited,
  deleted: changes.deleted,
  duplicated: changes.duplicated,
  deletedCount: changes.deletedCount,
  editedCount: changes.editedCount,
  changedCount: (what: LabelName, n: number, things: Noun, to: string | null) => changes.changedCount(named(what), n, things, to),
  renamed: changes.renamed,
  changed: (what: LabelName, of: string) => changes.changed(named(what), of),
  partOf: (what: LabelName, of: string, how: "added" | "deleted") => changes.partOf(named(what), of, how),
  nowIs: (what: LabelName, of: string, to: string) => changes.nowIs(named(what), of, to),
  set: (what: LabelName, of: string, to: string) => changes.set(named(what), of, to),
  changedWhole: (what: LabelName, how: "changed" | "edited" | "reordered") => changes.changedWhole(named(what), how),
  addedTo: (name: string, list: LabelName) => changes.addedTo(name, named(list)),
  isNow: changes.isNow,
  linked: changes.linked,
  unlinked: changes.unlinked,
  linkChanged: changes.linkChanged,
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
  if (!setting) return changeLabel.edited(copy.terms.field, next.label);
  return changeLabel.set({ text: customFieldSettingLabels[setting], user: false }, next.label, settingValue(now?.[setting], userListTitle));
}

function settingValue(value: unknown, userListTitle: (id: string) => string | undefined): string {
  if (typeof value === "boolean") return value ? changes.settingValue.on : changes.settingValue.off;
  if (value === null) return changes.settingValue.none;
  if (typeof value === "number") return String(value);
  if (isRecord(value) && typeof value.new === "string") return quote(value.new);
  if (typeof value !== "string") return String(value);
  const builtIn = optionLists.find((list) => list.slug === value);
  if (builtIn) return builtIn.title;
  const type = entityTypeOf(value);
  if (type) return type.labels.title.many;
  return quote(userListTitle(value) ?? value);
}

// Names what a whole-list save did: what it deleted, or the one rename, color, extra, addition or reorder it made.
function optionsSaved(definition: OptionListDefinition, before: readonly Option[], save: OptionListSave): string {
  if (save.deleted.length > 1) return changeLabel.deletedCount(save.deleted.length, definition.labels);
  const gone = save.deleted[0] && before.find((option) => option.id === save.deleted[0]);
  if (gone) return changeLabel.deleted(definition.labels, gone.name);
  const edits: string[] = [];
  for (const draft of save.options) {
    const was = before.find((option) => option.id === draft.id);
    if (!was) {
      edits.push(changeLabel.addedTo(draft.name, listName(definition)));
      continue;
    }
    if (was.name !== draft.name) edits.push(changeLabel.renamed(was.name, draft.name));
    if (was.color !== draft.color) edits.push(changeLabel.changed({ text: copy.terms.color.title.one, user: false }, draft.name));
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

export const moveLabel = {
  undone: changes.undo.undoneToast,
  redone: changes.undo.redoneToast,
  refused: changes.undo.refusedToast,
  alreadyUndone: changes.undo.alreadyUndoneToast,
};
