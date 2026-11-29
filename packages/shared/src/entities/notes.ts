import { changes } from "../copy/changes.js";
import { records } from "../copy/records.js";
import { terms } from "../copy/terms.js";
import { defineEntityType } from "../entity-types.js";
import { readDayTime } from "../fields/day-time.js";
import type { ReminderState, Repeat } from "../fixed-lists.js";
import { updatedKey } from "../lists/keys.js";
import { zonedDay } from "../zone.js";

const words = records.notes;

type Values = Readonly<Record<string, unknown>>;

export const isDated = (values: Values): boolean => readDayTime(values.reminder) !== null;

const never: Repeat = "never";
const open: ReminderState = "open";
const done: ReminderState = "done";

const setsRepeat = (values: Values): boolean => typeof values.repeat === "string" && values.repeat !== never;

export const isRepeating = (values: Values): boolean => isDated(values) && setsRepeat(values);

export const isDoneReminder = (values: Values): boolean => isDated(values) && !isRepeating(values) && values.state === done;

export const isPinned = (values: Values): boolean => values.pinned === true;

export const pinnedFirst = (a: Values, b: Values): number => Number(isPinned(b)) - Number(isPinned(a));

export const readRepeatDay = (value: unknown): number | null => (Number.isInteger(value) ? (value as number) : null);

export const readNoteColor = (value: unknown): string | null => (typeof value === "string" ? value : null);

const weekly: Repeat = "weekly";

const writesOnly = (written: Values, keys: readonly string[]): boolean => Object.keys(written).length === keys.length && keys.every((key) => written[key] !== undefined);

const isRepeatDone = (written: Values): boolean => writesOnly(written, ["reminder", "repeatDay", "state"]) && written.state === open;

const localDay = (value: unknown, timeZone: string): string | null => {
  const when = readDayTime(value);
  return when && zonedDay(new Date(when.at), timeZone);
};

function keeps(written: Values, stored: Values, timeZone: string): Values {
  const repeatDay = readRepeatDay(stored.repeatDay);
  if (repeatDay === null || written.reminder === undefined || written.repeat !== undefined || written.repeatDay !== undefined) return {};
  const day = localDay(written.reminder, timeZone);
  return day !== null && day === localDay(stored.reminder, timeZone) ? { repeatDay } : {};
}

function implied(values: Values): Values {
  const redated = values.reminder !== undefined && values.reminder !== null && values.state === undefined;
  const userDated = (values.reminder !== undefined || values.repeat !== undefined) && values.repeatDay === undefined;
  const leavesWeekly = values.repeat !== undefined && values.repeat !== weekly;
  return { ...((setsRepeat(values) || redated) && { state: open }), ...(userDated && { repeatDay: null }), ...(leavesWeekly && { weekdays: [] }) };
}

function editLabel(written: Values, name: string): string | undefined {
  if (isRepeatDone(written)) return words.markDone.done(name);
  if (writesOnly(written, ["reminder", "repeatDay"])) return changes.changed(words.reminder, name);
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
    { key: "reminder", label: words.reminder, kind: "dayTime" },
    { key: "repeat", label: words.repeat, kind: "fixedOption", fixedList: "repeats", required: true },
    { key: "weekdays", label: words.weekdays, kind: "weekdays", dayOf: "reminder", internal: true },
    { key: "state", label: words.state, kind: "fixedOption", fixedList: "reminder-states", required: true, internal: true },
    { key: "repeatDay", label: words.repeatDay, kind: "number", whole: true, min: 1, max: 31, internal: true },
    { key: "pinned", label: words.pinned, kind: "checkbox", internal: true },
    { key: "color", label: words.color, kind: "singleOption", list: "palette", internal: true },
  ],
  searchable: ["title", "body"],
  recordPage: {
    facts: ["reminder"],
    hidden: ["state", "repeatDay", "pinned"],
    shownWhen: { repeat: isDated, weekdays: (values) => isDated(values) && values.repeat === weekly },
    notes: "body",
    tallNotes: true,
    notesTint: "color",
  },
  capabilities: { taggable: false, linkable: false, inNav: true },
  list: { sort: { field: updatedKey, direction: "desc" } },
  implies: implied,
  keeps,
  editLabel,
});
