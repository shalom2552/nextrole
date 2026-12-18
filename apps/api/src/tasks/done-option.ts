import { doneFieldOf, doneFieldsOf, type EntityValues, type EntityWriteMode, isEmptyValue, type ReminderState, taskType } from "@nextrole/shared";
import { holdOptions, type ListsContext } from "../option-lists/parts.js";
import type { SyncWrite } from "../entities/store.js";

const done: ReminderState = "done";
const open: ReminderState = "open";

const writes = (values: EntityValues, mode: EntityWriteMode, key: string) => (mode === "create" ? !isEmptyValue(values[key]) : Object.hasOwn(values, key));

export function doneOptionOnWrite(lists: ListsContext["lists"]): SyncWrite {
  const state = doneFieldsOf(taskType)?.state;
  if (!state) throw new Error("tasks have no done state");
  const builtIn = new Set<string>(taskType.fields.map((field) => field.key));

  return async (tx, values, mode, resolve) => {
    const ticks = writes(values, mode, state);
    if (!ticks && Object.keys(values).every((key) => builtIn.has(key))) return { values };
    const field = doneFieldOf((await resolve()).fields.flatMap((candidate) => candidate.custom ?? []));
    if (!field) return { values };
    const picks = writes(values, mode, field.id);
    if (ticks === picks || !(await holdOptions(tx, lists, field.list, [field.done]))) return { values };
    if (picks) return { values: { ...values, [state]: values[field.id] === field.done ? done : open } };
    if (values[state] === done) return { values: { ...values, [field.id]: field.done } };
    if (values[state] === open) return { values, emptied: { key: field.id, option: field.done } };
    return { values };
  };
}
