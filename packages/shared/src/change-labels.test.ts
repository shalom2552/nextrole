import { expect, test } from "vitest";
import { changeLabel, dashboardEditLabel, dashboardEditNamed, listName, moveLabel, widgetOptionsLabel, widgetsNamed } from "./change-labels.js";
import { copy, quote } from "./copy/index.js";
import { type Dashboard as LayoutDashboard, defaultDashboard as defaultLayout, type Widget as LayoutWidget } from "./dashboard/model.js";
import type { CustomFieldDefinition } from "./fields/custom-fields.js";

const { terms, changes, fields, dashboard } = copy;

test("the user's own names are quoted, the app's words are not", () => {
  expect(changeLabel.changed({ text: "Kind", user: false }, "Acme")).toBe(changes.changed("Kind", "Acme"));
  expect(changeLabel.changed({ text: "Motto", user: true }, "Acme")).toBe(changes.changed(quote("Motto"), "Acme"));
  expect(changeLabel.addedTo("Remote", listName({ slug: "locations", title: terms.location.title.many }))).toBe(
    changes.addedTo("Remote", terms.location.title.many),
  );
  expect(changeLabel.addedTo("Remote", listName({ slug: "0190a1b2-0000-7000-8000-000000000001", title: "Modes" }))).toBe(
    changes.addedTo("Remote", quote("Modes")),
  );
});

test("a field's patch is named by what it changed, with the new value", () => {
  const founded = { id: "f", entityType: "organizations", label: "Founded", position: 0, showInTable: false, showOnCards: false, kind: "text" } as CustomFieldDefinition;
  const noList = () => undefined;
  expect(changeLabel.fieldPatched(founded, { ...founded, showOnCards: true }, noList)).toBe(changes.set(fields.settings.showOnCards, "Founded", changes.settingValue.on));
  expect(changeLabel.fieldPatched(founded, { ...founded, kind: "date", time: false }, noList)).toBe(changes.isNow("Founded", fields.types.date));
  expect(changeLabel.fieldPatched(founded, { ...founded, label: "Started" }, noList)).toBe(changes.renamed("Founded", "Started"));
  const tags: CustomFieldDefinition = { ...founded, label: "Tags", kind: "list", list: "locations", several: false };
  expect(changeLabel.fieldPatched(tags, { ...tags, several: true }, noList)).toBe(changes.set(fields.settings.several, "Tags", changes.settingValue.on));
  expect(changeLabel.fieldPatched(tags, { ...tags, list: "0190a1b2-0000-7000-8000-000000000001" }, () => "Modes")).toBe(
    changes.set(fields.settings.list, "Tags", quote("Modes")),
  );
});

test("a list save is named by the one thing it changed", () => {
  const definition = { slug: "locations", title: terms.location.title.many, labels: terms.location, color: "palette", extras: {} } as const;
  const before = [
    { id: "a", name: "Haifa", position: 0, color: "red", extras: {} },
    { id: "b", name: "Tel Aviv", position: 1, color: "blue", extras: {} },
  ];
  const save = (options: { id?: string; name: string; color: string }[], deleted: string[] = []) =>
    changeLabel.optionsSaved(definition, before, { options: options.map((option) => ({ extras: {}, ...option })), deleted, replacements: {} });
  const [haifa, telAviv] = before.map(({ id, name, color }) => ({ id, name, color }));
  if (!haifa || !telAviv) throw new Error("no options");

  expect(save([{ ...haifa, name: "Akko" }, telAviv])).toBe(changes.renamed("Haifa", "Akko"));
  expect(save([{ ...haifa, color: "green" }, telAviv])).toBe(changes.changed(terms.color.title.one, "Haifa"));
  expect(save([telAviv, haifa])).toBe(changes.changedWhole(terms.location.title.many, "reordered"));
  expect(save([haifa, telAviv, { name: "Eilat", color: "red" }])).toBe(changes.addedTo("Eilat", terms.location.title.many));
  expect(save([telAviv], ["a"])).toBe(changes.deleted(terms.location, "Haifa"));
  expect(save([{ ...telAviv, name: "Jaffa" }, { ...haifa, name: "Akko" }])).toBe(changes.changedWhole(terms.location.title.many, "edited"));
});

test("a bulk change names the value, how many records, and the new value", () => {
  expect(changeLabel.changedCount({ text: "Stage", user: false }, 3, terms.application, "Screening")).toBe(
    changes.changedCount("Stage", 3, terms.application, "Screening"),
  );
  expect(changeLabel.changedCount({ text: "Work mode", user: true }, 3, terms.application, null)).toBe(
    changes.changedCount(quote("Work mode"), 3, terms.application, null),
  );
});

test("a field's setting is named with its new value in the user's words", () => {
  const base = { id: "f", entityType: "organizations", label: "Score", position: 0, showInTable: false, showOnCards: false } as const;
  const noList = () => undefined;
  const score: CustomFieldDefinition = { ...base, kind: "number", min: null, max: 5 };
  expect(changeLabel.fieldPatched(score, { ...score, max: 10 }, noList)).toBe(changes.set(fields.settings.max, "Score", "10"));
  expect(changeLabel.fieldPatched(score, { ...score, max: null }, noList)).toBe(changes.set(fields.settings.max, "Score", changes.settingValue.none));

  const link: CustomFieldDefinition = { ...base, label: "Referrer", kind: "relation", target: "contacts", several: false };
  expect(changeLabel.fieldPatched(link, { ...link, target: "organizations" }, noList)).toBe(
    changes.set(fields.settings.target, "Referrer", terms.organization.title.many),
  );

  const list: CustomFieldDefinition = { ...base, label: "Office", kind: "list", list: "roles", several: false };
  expect(changeLabel.fieldPatched(list, { ...list, list: "locations" }, noList)).toBe(changes.set(fields.settings.list, "Office", terms.location.title.many));
  expect(changeLabel.fieldPatched(list, { ...list, list: { new: "Offices" } }, noList)).toBe(changes.set(fields.settings.list, "Office", quote("Offices")));
  const unknown = "0190a1b2-0000-7000-8000-000000000009";
  expect(changeLabel.fieldPatched(list, { ...list, list: unknown }, noList)).toBe(changes.set(fields.settings.list, "Office", quote(unknown)));
});

test("a field's patch that changes no named setting reads as the field edited", () => {
  const field: CustomFieldDefinition = { id: "f", entityType: "organizations", label: "Motto", position: 0, showInTable: false, showOnCards: false, kind: "text" };

  expect(changeLabel.fieldPatched(field, { ...field, position: 3 }, () => undefined)).toBe(changes.edited(terms.field, "Motto"));
});

test("a list save that deletes several options counts them, and one that changes an extra names it", () => {
  const definition = {
    slug: "stages",
    title: terms.stage.title.many,
    labels: terms.stage,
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

  expect(changeLabel.optionsSaved(definition, before, { options: [applied], deleted: ["b", "c"], replacements: {} })).toBe(
    changes.deletedCount(2, terms.stage),
  );
  const recategorized = { ...offer, extras: { category: "closed" } };
  expect(changeLabel.optionsSaved(definition, before, { options: [applied, recategorized, hired], deleted: [], replacements: {} })).toBe(
    changes.changed("Category", "Offer"),
  );
});

test("an already undone change names its label; a refusal leaves the label out and gives the reason", () => {
  const label = "Contact “Amit Levi” added";
  const reason = "It was deleted since.";
  expect(moveLabel.alreadyUndone(label)).toBe(changes.undo.alreadyUndoneToast(label));

  const refused = [moveLabel.refused("undo", reason), moveLabel.refused("redo", reason)];
  expect(refused.map((text) => text.endsWith(reason))).toEqual([true, true]);
  expect(refused[0]).not.toBe(refused[1]);
});

test("a dashboard edit names its Widget the way its header does, or the plain word when the kind has no words", () => {
  const known = { id: "0190a1b2-0000-7000-8000-00000000000a", kind: "quiet", span: 1, options: {} };
  const unknown = { ...known, id: "0190a1b2-0000-7000-8000-00000000000b", kind: "goneKind" };
  const before = { preset: "threeEven", widgets: [known, unknown] };
  const { quiet } = dashboard.kinds;
  const said = dashboard.changes;
  expect(dashboardEditLabel(before, { add: { kind: "quiet", span: 1, options: { show: 10 } } })).toBe(said.added(dashboard.nth(quiet.title, 2)));
  expect(dashboardEditLabel(before, { add: { kind: "constructor", span: 1, options: {} } })).toBe(said.added(dashboard.unknownKind));
  expect(dashboardEditLabel(before, { remove: known.id })).toBe(said.removed(quiet.title));
  expect(dashboardEditLabel(before, { remove: unknown.id })).toBe(said.removed(dashboard.unknownKind));
  expect(dashboardEditLabel(before, { move: { id: known.id, to: unknown.id } })).toBe(said.moved(quiet.title));
  expect(dashboardEditLabel(before, { resize: { id: known.id, span: 3 } })).toBe(said.resized(quiet.title, dashboard.sizes[3]));
  expect(dashboardEditLabel({ ...before, preset: "twoEven" }, { resize: { id: known.id, span: 3 } })).toBe(said.resized(quiet.title, dashboard.sizes[3]));
  expect(dashboardEditLabel(before, { options: { id: known.id, options: { show: 10 } } })).toBe(said.optionsChanged(quiet.title));
  expect(dashboardEditLabel(before, { preset: "wideCenter" })).toBe(said.presetSet(dashboard.presets.wideCenter));
  expect(changeLabel.dashboardReset).toBe(said.reset);
});

test("a Saved View's change names it by its view as its header does, numbered like the header, and a gone view by the kind", () => {
  const views = { industry: "0190a1b2-0000-7000-8000-0000000000a1", gone: "0190a1b2-0000-7000-8000-0000000000a2" };
  const names = new Map([[views.industry, "By Industry"]]);
  const saved = (n: string, view: string | null) => ({ id: `0190a1b2-0000-7000-8000-00000000000${n}`, kind: "savedView", span: 2, options: { view, show: 5 } });
  const first = saved("a", views.industry);
  const second = saved("b", views.industry);
  const gone = saved("c", views.gone);
  const unset = saved("d", null);
  const before = { preset: "threeEven", widgets: [first, second, gone, unset] };
  const { savedView } = dashboard.kinds;
  const said = dashboard.changes;
  const named = (text: string) => said.named(savedView.title, text);

  expect(dashboardEditLabel(before, { remove: first.id }, names)).toBe(said.removed(named("By Industry")));
  expect(dashboardEditLabel(before, { resize: { id: second.id, span: 1 } }, names)).toBe(said.resized(named(dashboard.nth("By Industry", 2)), dashboard.sizes[1]));
  expect(dashboardEditLabel(before, { options: { id: first.id, options: { show: 10 } } }, names)).toBe(said.optionsChanged(named("By Industry")));
  expect(dashboardEditLabel(before, { remove: gone.id }, names)).toBe(said.removed(savedView.title));
  expect(dashboardEditLabel(before, { remove: unset.id }, names)).toBe(said.removed(dashboard.nth(savedView.title, 2)));
  expect(dashboardEditLabel(before, { add: { kind: "savedView", span: 2, options: { view: views.industry } } }, names)).toBe(said.added(named(dashboard.nth("By Industry", 3))));
  expect(dashboardEditLabel(before, { remove: first.id })).toBe(said.removed(savedView.title));

  const none = { views: [], notes: [] };
  expect(dashboardEditNamed(before, { remove: first.id })).toEqual({ ...none, views: [views.industry, views.gone] });
  expect(dashboardEditNamed({ preset: "threeEven", widgets: [] }, { add: { kind: "savedView", span: 2, options: { view: views.gone } } })).toEqual({ ...none, views: [views.gone] });
  expect(dashboardEditNamed({ preset: "threeEven", widgets: [unset] }, { remove: unset.id })).toEqual(none);
  expect(dashboardEditNamed(before, { preset: "twoEven" })).toEqual(none);
});

test("a Sticky Note is named by its Note's title, numbered like the header, and its change says which option changed", () => {
  const notes = { salary: "0190a1b2-0000-7000-8000-0000000000d1", gone: "0190a1b2-0000-7000-8000-0000000000d2" };
  const titles = new Map([[notes.salary, "Salary research"]]);
  const sticky = (n: string, note: string | null) => ({ id: `0190a1b2-0000-7000-8000-00000000000${n}`, kind: "stickyNote", span: 1, options: { note } });
  const first = sticky("a", notes.salary);
  const second = sticky("b", notes.salary);
  const gone = sticky("c", notes.gone);
  const before = { preset: "threeEven", widgets: [first, second, gone] };
  const { stickyNote } = dashboard.kinds;
  const said = dashboard.changes;
  const named = (text: string) => said.named(stickyNote.title, text);
  const label = (id: string, options: Record<string, unknown>) => dashboardEditLabel(before, { options: { id, options } }, titles);

  expect(label(first.id, { note: notes.gone })).toBe(stickyNote.changed.note(named("Salary research")));
  expect(label(second.id, { note: notes.gone })).toBe(stickyNote.changed.note(named(dashboard.nth("Salary research", 2))));
  expect(label(gone.id, { note: null })).toBe(stickyNote.changed.note(stickyNote.title));
  expect(dashboardEditLabel(before, { add: { kind: "stickyNote", span: 1, options: { note: notes.salary } } }, titles)).toBe(said.added(named(dashboard.nth("Salary research", 3))));
  expect(dashboardEditLabel(before, { remove: first.id })).toBe(said.removed(stickyNote.title));

  expect(dashboardEditNamed(before, { remove: gone.id })).toEqual({ views: [], notes: [notes.salary, notes.gone] });
  expect(dashboardEditNamed({ preset: "threeEven", widgets: [] }, { add: { kind: "stickyNote", span: 1, options: { note: notes.gone } } })).toEqual({ views: [], notes: [notes.gone] });
});

test("a layout save has one label, and an options change names its Widget and the option, numbered like the header", () => {
  const notes = { salary: "0190a1b2-0000-7000-8000-0000000000d1", gone: "0190a1b2-0000-7000-8000-0000000000d2" };
  const view = "0190a1b2-0000-7000-8000-0000000000a1";
  const titles = new Map([
    [notes.salary, "Salary research"],
    [view, "By Industry"],
  ]);
  const widget = (n: string, kind: string, options: Record<string, unknown>): LayoutWidget => ({ id: `0190a1b2-0000-7000-8000-00000000000${n}`, kind, options, width: 1, home: "main", stack: 0 });
  const first = widget("a", "stickyNote", { note: notes.salary });
  const second = widget("b", "stickyNote", { note: notes.salary });
  const gone = widget("c", "stickyNote", { note: notes.gone });
  const saved = widget("d", "savedView", { view, show: 5 });
  const unknown = widget("e", "goneKind", {});
  const before: LayoutDashboard = { ...defaultLayout, widgets: [first, second, gone, saved, unknown] };
  const { stickyNote, savedView } = dashboard.kinds;
  const said = dashboard.changes;
  const label = (id: string, options: Record<string, unknown>) => widgetOptionsLabel(before, { id, options }, titles);

  expect(changeLabel.dashboardSaved).toBe(said.saved);
  expect(label(first.id, { note: notes.gone })).toBe(stickyNote.changed.note(said.named(stickyNote.title, "Salary research")));
  expect(label(second.id, { note: notes.gone })).toBe(stickyNote.changed.note(said.named(stickyNote.title, dashboard.nth("Salary research", 2))));
  expect(label(gone.id, { note: null })).toBe(stickyNote.changed.note(stickyNote.title));
  expect(label(saved.id, { show: 10 })).toBe(said.optionsChanged(said.named(savedView.title, "By Industry")));
  expect(label(unknown.id, { show: 10 })).toBe(said.optionsChanged(dashboard.unknownKind));
  expect(widgetOptionsLabel(before, { id: saved.id, options: { show: 10 } })).toBe(said.optionsChanged(savedView.title));
  expect(widgetsNamed(before.widgets)).toEqual({ views: [view], notes: [notes.salary, notes.gone] });
  expect(widgetsNamed(defaultLayout.widgets)).toEqual({ views: [], notes: [] });
});

test("a save of several fields names them all in one list", () => {
  expect(changeLabel.changedFields(["Headline", "Email", "Phone"])).toBe("Headline, Email, and Phone changed");
  expect(changeLabel.changedFields(["Headline"])).toBe("Headline changed");
});
