import { type RoutineValues, routineEdits, routineLength } from "./calendar/routine.js";
import { copy, formatDay, list, type Noun, quote } from "./copy/index.js";
import type { Dashboard, OptionsEdit } from "./dashboard/model.js";
import { type NameSource, widgetNamedBy } from "./dashboard/options.js";
import { type NamedWidget, type SourceNames, widgetLabelName, widgetNames } from "./dashboard/title.js";
import { type CustomFieldDefinition, customFieldKindLabels, customFieldSettingLabels, type ListChoice } from "./fields/custom-fields.js";
import type { Option, OptionListDefinition, OptionListSave } from "./option-lists/definition.js";
import { isBuiltInList, optionLists } from "./option-lists/registry.js";
import type { UserOptionList, UserOptionListPatch } from "./option-lists/user-lists.js";
import { isRecord, own } from "./parse.js";
import { entityTypeOf } from "./registry.js";

interface LabelName {
  text: string;
  user: boolean;
}

export const named = (name: LabelName) => (name.user ? quote(name.text) : name.text);
export const listName = (definition: Pick<OptionListDefinition, "slug" | "title">): LabelName => ({ text: definition.title, user: !isBuiltInList(definition.slug) });

const { changes } = copy;

export const changeLabel = {
  added: changes.added,
  edited: changes.edited,
  deleted: changes.deleted,
  duplicated: changes.duplicated,
  deletedCount: changes.deletedCount,
  archived: changes.archived,
  restored: changes.restored,
  archivedCount: changes.archivedCount,
  restoredCount: changes.restoredCount,
  editedCount: changes.editedCount,
  changedCount: (what: LabelName, n: number, things: Noun, to: string | null) => changes.changedCount(named(what), n, things, to),
  renamed: changes.renamed,
  changed: (what: LabelName, of: string) => changes.changed(named(what), of),
  partOf: (what: LabelName, of: string, how: "added" | "deleted") => changes.partOf(named(what), of, how),
  nowIs: (what: LabelName, of: string, to: string) => changes.nowIs(named(what), of, to),
  set: (what: LabelName, of: string, to: string) => changes.set(named(what), of, to),
  changedWhole: (what: LabelName, how: "changed" | "edited" | "reordered") => changes.changedWhole(named(what), how),
  changedFields: (labels: readonly string[]) => changes.changedWhole(list(labels, "and"), "changed"),
  addedTo: (name: string, list: LabelName) => changes.addedTo(name, named(list)),
  isNow: changes.isNow,
  linked: changes.linked,
  unlinked: changes.unlinked,
  linkChanged: changes.linkChanged,
  fieldPatched,
  followUpsSet,
  optionsSaved,
  listPatched,
  dashboardSaved: copy.dashboard.changes.saved,
  occurrence,
  routineChanged,
};

function occurrence(thing: Noun, name: string, day: string, scope: "day" | "after" | "all", how: "changed" | "deleted"): string {
  if (scope === "all") return changes.allOf(thing, name, how);
  const shown = formatDay(day, { month: "short", day: "numeric" });
  return scope === "day" ? changes.onDay(thing, name, shown, how) : changes.fromDay(thing, name, shown, how);
}

function routineChanged(was: RoutineValues, now: RoutineValues): string {
  const words = copy.records.blocks;
  const thing = copy.terms.routineBlock;
  const differs = Object.keys(routineEdits(was, now) ?? {});
  const only = (...keys: readonly string[]) => differs.every((key) => keys.includes(key));
  if (only("name")) return changes.renamed(was.name, now.name);
  if (only("color")) return changes.changed(words.color, was.name);
  if (only("notes")) return changes.changed(copy.terms.notes.title, was.name);
  if (only("remind")) return changes.changed(words.remind, was.name);
  if (only("days") && was.days.length !== now.days.length) return changes.changed(words.days, was.name);
  if (only("start", "end", "days") && routineLength(was) === routineLength(now)) return changes.moved(thing, was.name);
  if (only("start", "end")) return changes.changed(words.time, was.name);
  return changes.edited(thing, was.name);
}

function listPatched(list: UserOptionList, patch: UserOptionListPatch): string {
  if (patch.title !== undefined && patch.title !== list.title) return changeLabel.renamed(list.title, patch.title);
  if (patch.colored !== undefined && patch.colored !== list.colored) {
    return changeLabel.set({ text: copy.terms.color.title.one, user: false }, list.title, patch.colored ? changes.settingValue.on : changes.settingValue.off);
  }
  return changeLabel.edited(copy.terms.list, list.title);
}

const namedUpTo = 3;

function followUpsSet(names: readonly string[], cleared: boolean): string {
  const shown = names.length > namedUpTo ? names.slice(0, 1) : names;
  return changes.followUpWith(shown, names.length - shown.length, cleared ? "done" : "set");
}

function fieldPatched(current: CustomFieldDefinition<ListChoice>, next: CustomFieldDefinition<ListChoice>, userListTitle: (id: string) => string | undefined): string {
  if (next.kind !== current.kind) return changeLabel.isNow(next.label, customFieldKindLabels[next.kind]);
  if (next.label !== current.label) return changeLabel.renamed(current.label, next.label);
  const [was, now] = [current, next] as unknown as Record<string, unknown>[];
  const setting = (Object.keys(customFieldSettingLabels) as (keyof typeof customFieldSettingLabels)[]).find((key) => JSON.stringify(was?.[key]) !== JSON.stringify(now?.[key]));
  if (!setting) return changeLabel.edited(copy.terms.field, next.label);
  if (setting === "done")
    return now?.done === undefined
      ? changeLabel.set({ text: customFieldSettingLabels.done, user: false }, next.label, changes.settingValue.none)
      : changeLabel.changed({ text: customFieldSettingLabels.done, user: false }, next.label);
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
  if (
    kept.join() !==
    before
      .filter((option) => kept.includes(option.id))
      .map((option) => option.id)
      .join()
  ) {
    edits.push(changeLabel.changedWhole(listName(definition), "reordered"));
  }
  return edits.length === 1 && edits[0] ? edits[0] : changeLabel.changedWhole(listName(definition), "edited");
}

export const moveLabel = {
  undone: (said?: string) => (said ? changes.undo.undoneSaid(said) : changes.undo.undone),
  redone: (said?: string) => (said ? changes.undo.redoneSaid(said) : changes.undo.redone),
  refused: changes.undo.refusedToast,
  alreadyUndone: changes.undo.alreadyUndoneToast,
};

type OptionChangeWords = Readonly<Record<string, { title: string; changed?: Readonly<Record<string, (name: string) => string>> }>>;

function optionsLabel(kind: string | undefined, keys: string[], name: string): string {
  const kinds: OptionChangeWords = copy.dashboard.kinds;
  const changed = kind && own(kinds, kind)?.changed;
  const [key] = keys;
  const said = keys.length === 1 && key !== undefined && changed ? own(changed, key) : undefined;
  return said ? said(name) : copy.dashboard.changes.optionsChanged(name);
}

function nameIn(widgets: readonly NamedWidget[], at: number, names: SourceNames): string {
  const widget = widgets[at];
  const name = widgetNames(widgets, names)[at];
  return widget && name ? widgetLabelName(widget.kind, name) : copy.dashboard.unknownKind;
}

export function widgetsNamed(widgets: readonly NamedWidget[]): Record<NameSource, string[]> {
  const named: Record<NameSource, Set<string>> = { views: new Set(), notes: new Set() };
  for (const widget of widgets) {
    const by = widgetNamedBy(widget);
    if (by) named[by.source].add(by.id);
  }
  return { views: [...named.views], notes: [...named.notes] };
}

export function widgetOptionsLabel(before: Dashboard, edit: OptionsEdit, names: SourceNames = new Map()): string {
  const at = before.widgets.findIndex((widget) => widget.id === edit.id);
  return optionsLabel(before.widgets[at]?.kind, Object.keys(edit.options), nameIn(before.widgets, at, names));
}
