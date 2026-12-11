import type { Noun } from "../copy/terms.js";
import type { WeekStart } from "../days.js";
import type { EntityType } from "../entity-types.js";
import type { ReminderState } from "../fixed-lists.js";
import { isRepeatingReminder, type Reminder, reminderOf } from "./reminder.js";
import { nextReminder } from "./repeat.js";

export interface DoneFields {
  due: string;
  state: string;
}

export interface DoneWrite {
  values: Record<string, unknown>;
  next: Reminder | null;
}

const done: ReminderState = "done";
const open: ReminderState = "open";

export function doneFieldsOf(type: Pick<EntityType, "fields">): DoneFields | null {
  const due = type.fields.find((field) => field.kind === "reminder" && field.done !== undefined);
  const state = type.fields.find((field) => field.kind === "fixedOption" && field.fixedList === "reminder-states");
  return due && state ? { due: due.key, state: state.key } : null;
}

export function doneNoun(type: Pick<EntityType, "fields" | "labels">): Noun {
  const due = doneFieldsOf(type)?.due;
  return type.fields.find((field) => field.key === due)?.calendarNoun ?? type.labels;
}

function fieldsOf(type: Pick<EntityType, "slug" | "fields">): DoneFields {
  const fields = doneFieldsOf(type);
  if (!fields) throw new Error(`${type.slug} has no done rule`);
  return fields;
}

export const movesOnDone = (type: Pick<EntityType, "slug" | "fields">, values: Readonly<Record<string, unknown>>): boolean => isRepeatingReminder(values[fieldsOf(type).due]);

export function doneValues(type: Pick<EntityType, "slug" | "fields">, rule: Reminder | null, today: string, timeZone: string, weekStart: WeekStart): DoneWrite {
  const { due, state } = fieldsOf(type);
  if (rule === null || rule.repeat === "never") return { values: { [state]: done }, next: null };
  const next = nextReminder(rule, today, timeZone, weekStart);
  if (next === null) return { values: { [due]: reminderOf(rule, "never"), [state]: done }, next: null };
  return { values: { [due]: next, [state]: open }, next };
}

export function reopenValues(type: Pick<EntityType, "slug" | "fields">, rule: Reminder | null): Record<string, unknown> {
  const { due, state } = fieldsOf(type);
  return { [state]: open, ...(rule && rule.repeat !== "never" && { [due]: rule }) };
}
