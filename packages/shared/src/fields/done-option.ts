import type { WeekStart } from "../days.js";
import { taskType } from "../entities/tasks.js";
import type { DoneField } from "./custom-fields.js";
import { doneRule, doneState, doneValues, openState } from "./done.js";
import type { EntityValues, EntityWriteMode } from "./entity-values.js";
import type { Reminder } from "./reminder.js";
import { isEmptyValue } from "./values.js";

export interface DoneSync {
  values: EntityValues;
  emptied?: { key: string; option: string };
  rolls?: boolean;
}

const { state } = doneRule(taskType);

const writes = (values: EntityValues, mode: EntityWriteMode, key: string) => (mode === "create" ? !isEmptyValue(values[key]) : Object.hasOwn(values, key));

export const writesDoneState = (values: EntityValues, mode: EntityWriteMode): boolean => writes(values, mode, state);

export function doneOptionSync(field: DoneField, values: EntityValues, mode: EntityWriteMode): DoneSync | null {
  const ticks = writes(values, mode, state);
  const picks = writes(values, mode, field.id);
  if (ticks === picks) return null;
  if (picks) return values[field.id] === field.done ? { values: { ...values, [state]: doneState }, rolls: true } : { values: { ...values, [state]: openState } };
  if (values[state] === doneState) return { values: { ...values, [field.id]: field.done } };
  if (values[state] === openState) return { values, emptied: { key: field.id, option: field.done } };
  return null;
}

export function rolledOnDone(field: DoneField, rule: Reminder | null, today: string, timeZone: string, weekStart: WeekStart): EntityValues | null {
  const { values, next } = doneValues(taskType, rule, today, timeZone, weekStart);
  return next ? { ...values, [field.id]: null } : null;
}
