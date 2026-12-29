import { records } from "../copy/records.js";
import { terms } from "../copy/terms.js";
import { defineEntityType, type FieldDefinition, type FieldOfKind } from "../entity-types.js";
import { isRepeatingReminder, readReminder } from "../fields/reminder.js";
import type { ReminderState } from "../fixed-lists.js";

const words = records.tasks;

type Values = Readonly<Record<string, unknown>>;

const done: ReminderState = "done";
const open: ReminderState = "open";

const dayAt = (value: unknown) => Date.parse(readReminder(value)?.at ?? "");

const movesDay = (written: Values) => written.day !== undefined && written.state !== undefined;

export type TaskTick = "done" | "open";

export function taskTick(before: Values | null, written: Values): TaskTick | null {
  if (written.state === undefined) return null;
  const was = before?.state === done;
  if (written.state === done) return was ? null : "done";
  if (was) return "open";
  if (!before || !movesDay(written) || !isRepeatingReminder(before.day)) return null;
  const by = dayAt(written.day) - dayAt(before.day);
  return by > 0 ? "done" : by < 0 ? "open" : null;
}

function editLabel(written: Values, name: string, before: Values): string | undefined {
  const keys = Object.keys(written);
  if (keys.length === 2 && movesDay(written)) return dayAt(written.day) > dayAt(before.day) ? words.markDone(name) : words.markOpen(name);
  if (keys.length !== 1) return undefined;
  if (written.state === done) return words.markDone(name);
  if (written.state === open) return words.markOpen(name);
  return undefined;
}

function bulkLabel(written: Values, n: number): string | undefined {
  if (Object.keys(written).length !== 1) return undefined;
  if (written.state === done) return words.markedDone(n);
  if (written.state === open) return words.markedOpen(n);
  return undefined;
}

export const taskType = defineEntityType({
  slug: "tasks",
  labels: terms.task,
  titleField: "title",
  fields: [
    { key: "title", label: words.title, kind: "text" },
    { key: "day", label: words.day, kind: "reminder", role: "due", calendarNoun: terms.task, allDay: true, rings: "timed" },
    { key: "state", label: words.state, kind: "fixedOption", fixedList: "reminder-states", required: true },
    { key: "links", label: records.fields.links, kind: "recordLinks" },
    { key: "notes", label: terms.notes.title, kind: "richText", placeholder: records.fields.notePlaceholder },
  ],
  searchable: ["title", "notes"],
  recordPage: { facts: [], notes: "notes", fieldCards: ["day"] },
  capabilities: { taggable: false, linkable: true, inNav: true, savedViews: true },
  list: { sort: { field: "day", direction: "asc" }, kanban: "state", cardFields: ["day"], columnsOff: ["state"] },
  done: { reads: ["state"], is: (values) => values.state === done, keepsDay: true },
  editLabel,
  bulkLabel,
});

const fields: readonly FieldDefinition[] = taskType.fields;
const dayField = fields.find((field): field is FieldOfKind<"reminder"> => field.kind === "reminder");
if (!dayField) throw new Error("tasks have no day field");

export const taskDayField = dayField;
