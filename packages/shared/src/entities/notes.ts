import { changes } from "../copy/changes.js";
import { optionLists } from "../copy/option-lists.js";
import { records } from "../copy/records.js";
import { terms } from "../copy/terms.js";
import { defineEntityType } from "../entity-types.js";
import { readReminder } from "../fields/reminder.js";
import type { ReminderState } from "../fixed-lists.js";
import { updatedKey } from "../lists/keys.js";

const words = records.notes;

type Values = Readonly<Record<string, unknown>>;

export const isDated = (values: Values): boolean => readReminder(values.reminder) !== null;

const open: ReminderState = "open";
const done: ReminderState = "done";

export const isRepeating = (values: Values): boolean => (readReminder(values.reminder)?.repeat ?? "never") !== "never";

export const isDoneReminder = (values: Values): boolean => isDated(values) && !isRepeating(values) && values.state === done;

export const isPinned = (values: Values): boolean => values.pinned === true;

export const pinnedFirst = (a: Values, b: Values): number => Number(isPinned(b)) - Number(isPinned(a));

export const readNoteColor = (value: unknown): string | null => (typeof value === "string" ? value : null);

const writesOnly = (written: Values, keys: readonly string[]): boolean => Object.keys(written).length === keys.length && keys.every((key) => written[key] !== undefined);

function implied(values: Values): Values {
  return values.reminder !== undefined && values.reminder !== null && values.state === undefined ? { state: open } : {};
}

function editLabel(written: Values, name: string, before: Values): string | undefined {
  if (writesOnly(written, ["reminder", "state"]) && written.state === open) return words.markDone.done(name);
  if (writesOnly(written, ["reminder"]) && written.reminder === null) return changes.removed(words.reminder, name);
  if (writesOnly(written, ["reminder"]) && !isDated(before)) return changes.partOf(words.reminder, name, "added");
  if (Object.keys(written).length !== 1) return undefined;
  if (written.state === done) return words.markDone.done(name);
  if (written.state === open) return words.markNotDone.done(name);
  if (written.pinned === true) return words.pin.done(name);
  if (written.pinned === false) return words.pin.undone(name);
  return undefined;
}

export const noteType = defineEntityType({
  slug: "notes",
  labels: terms.note,
  titleField: "title",
  fields: [
    { key: "title", label: words.title, kind: "text" },
    { key: "body", label: words.body, kind: "richText", placeholder: words.bodyPlaceholder },
    { key: "reminder", label: words.reminder, kind: "reminder", role: "due", calendarNoun: terms.reminder, rings: "always" },
    { key: "state", label: words.state, kind: "fixedOption", fixedList: "reminder-states", required: true, internal: true },
    { key: "pinned", label: words.pinned, kind: "checkbox", internal: true },
    { key: "color", label: words.color, kind: "singleOption", list: "palette", internal: true, placeholder: optionLists.colors.none },
  ],
  searchable: ["title", "body"],
  recordPage: {
    facts: ["color"],
    hidden: ["state", "pinned"],
    notes: "body",
    tallNotes: true,
    notesTint: "color",
    fieldCards: ["reminder"],
  },
  subtitleField: "reminder",
  capabilities: { taggable: false, linkable: true, inNav: true, savedViews: false },
  list: { sort: { field: updatedKey, direction: "desc" } },
  done: { reads: ["reminder", "state"], is: isDoneReminder },
  implies: implied,
  editLabel,
});
