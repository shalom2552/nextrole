import { records } from "../copy/records.js";
import { terms } from "../copy/terms.js";
import { defineEntityType } from "../entity-types.js";
import { readDayTime } from "../fields/day-time.js";
import type { ReminderState, Repeat } from "../fixed-lists.js";
import { updatedKey } from "../lists/keys.js";

const words = records.notes;

type Values = Readonly<Record<string, unknown>>;

export const isDated = (values: Values): boolean => readDayTime(values.reminder) !== null;

const never: Repeat = "never";
const open: ReminderState = "open";
const done: ReminderState = "done";

const setsRepeat = (values: Values): boolean => typeof values.repeat === "string" && values.repeat !== never;

export const isRepeating = (values: Values): boolean => isDated(values) && setsRepeat(values);

export const isDoneReminder = (values: Values): boolean => isDated(values) && !isRepeating(values) && values.state === done;

function implied(values: Values): Values {
  const redated = values.reminder !== undefined && values.reminder !== null && values.state === undefined;
  return setsRepeat(values) || redated ? { state: open } : {};
}

function editLabel(written: Values, name: string): string | undefined {
  if (Object.keys(written).length !== 1) return undefined;
  if (written.state === done) return words.markDone.done(name);
  if (written.state === open) return words.markNotDone.done(name);
  return undefined;
}

export const noteType = defineEntityType({
  slug: "notes",
  labels: terms.note,
  titleField: "title",
  fields: [
    { key: "title", label: words.title, kind: "text" },
    { key: "body", label: words.body, kind: "richText", placeholder: words.bodyPlaceholder },
    { key: "reminder", label: words.reminder, kind: "dayTime" },
    { key: "repeat", label: words.repeat, kind: "fixedOption", fixedList: "repeats", required: true },
    { key: "state", label: words.state, kind: "fixedOption", fixedList: "reminder-states", required: true },
  ],
  searchable: ["title", "body"],
  recordPage: {
    facts: ["reminder"],
    hidden: ["state"],
    shownWhen: { repeat: isDated },
    notes: "body",
    tallNotes: true,
  },
  capabilities: { taggable: false, linkable: false, inNav: true },
  list: { sort: { field: updatedKey, direction: "desc" } },
  implies: implied,
  editLabel,
});
