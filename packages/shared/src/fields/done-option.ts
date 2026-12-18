import { taskType } from "../entities/tasks.js";
import type { ReminderState } from "../fixed-lists.js";
import type { DoneField } from "./custom-fields.js";
import { doneFieldsOf } from "./done.js";
import type { EntityValues, EntityWriteMode } from "./entity-values.js";
import { isEmptyValue } from "./values.js";

export interface DoneSync {
  values: EntityValues;
  emptied?: { key: string; option: string };
}

const done: ReminderState = "done";
const open: ReminderState = "open";

function stateKey(): string {
  const key = doneFieldsOf(taskType)?.state;
  if (!key) throw new Error("tasks have no done state");
  return key;
}

const state = stateKey();

const writes = (values: EntityValues, mode: EntityWriteMode, key: string) => (mode === "create" ? !isEmptyValue(values[key]) : Object.hasOwn(values, key));

export const writesDoneState = (values: EntityValues, mode: EntityWriteMode): boolean => writes(values, mode, state);

export function doneOptionSync(field: DoneField, values: EntityValues, mode: EntityWriteMode): DoneSync | null {
  const ticks = writes(values, mode, state);
  const picks = writes(values, mode, field.id);
  if (ticks === picks) return null;
  if (picks) return { values: { ...values, [state]: values[field.id] === field.done ? done : open } };
  if (values[state] === done) return { values: { ...values, [field.id]: field.done } };
  if (values[state] === open) return { values, emptied: { key: field.id, option: field.done } };
  return null;
}
