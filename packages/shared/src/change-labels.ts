import { copy, list, type Noun, quote } from "./copy/index.js";
import { type DashboardEdit, widgetOf } from "./dashboard/edit.js";
import { readDashboard, type StoredDashboard } from "./dashboard/layout.js";
import type { Dashboard, OptionsEdit } from "./dashboard/model.js";
import { type NameSource, parseWidgetOptions, widgetNamedBy } from "./dashboard/options.js";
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
  dashboardReset: copy.dashboard.changes.reset,
  dashboardSaved: copy.dashboard.changes.saved,
};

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
  undone: changes.undo.undone,
  redone: changes.undo.redone,
  refused: changes.undo.refusedToast,
  alreadyUndone: changes.undo.alreadyUndoneToast,
};

type OptionChangeWords = Readonly<Record<string, { title: string; changed?: Readonly<Record<string, (name: string) => string>> }>>;

function optionsLabel(kind: string, keys: string[], name: string): string {
  const kinds: OptionChangeWords = copy.dashboard.kinds;
  const changed = own(kinds, kind)?.changed;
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

export function dashboardEditNamed(before: StoredDashboard, edit: DashboardEdit): Record<NameSource, string[]> {
  if ("preset" in edit) return { views: [], notes: [] };
  return widgetsNamed([...readDashboard(before).widgets, ...("add" in edit ? [edit.add] : [])]);
}

export function widgetOptionsLabel(before: Dashboard, edit: OptionsEdit, names: SourceNames = new Map()): string {
  const at = before.widgets.findIndex((widget) => widget.id === edit.id);
  const widget = before.widgets[at];
  const name = nameIn(before.widgets, at, names);
  return widget ? optionsLabel(widget.kind, Object.keys(edit.options), name) : copy.dashboard.changes.optionsChanged(name);
}

export function dashboardEditLabel(before: StoredDashboard, edit: DashboardEdit, names: SourceNames = new Map()): string {
  const { changes: said, presets, sizes, unknownKind } = copy.dashboard;
  if ("preset" in edit) return said.presetSet(presets[edit.preset]);
  const widgets = readDashboard(before).widgets;
  if ("add" in edit) {
    const { kind, span, options } = edit.add;
    const parsed = parseWidgetOptions(kind, options);
    const added = { id: "", kind, span, options: parsed.ok ? parsed.value : options };
    return said.added(nameIn([...widgets, added], widgets.length, names));
  }
  const found = widgetOf(before, edit)?.widget;
  const name = found ? nameIn(widgets, widgets.findIndex((widget) => widget.id === found.id), names) : unknownKind;
  if ("remove" in edit) return said.removed(name);
  if ("move" in edit) return said.moved(name);
  if ("resize" in edit) return said.resized(name, sizes[edit.resize.span]);
  return found ? optionsLabel(found.kind, Object.keys(edit.options.options), name) : said.optionsChanged(name);
}
