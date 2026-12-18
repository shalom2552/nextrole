import { doneFieldOf, doneOptionSync, taskType, writesDoneState } from "@nextrole/shared";
import { holdOptions, type ListsContext } from "../option-lists/parts.js";
import type { SyncWrite } from "../entities/store.js";

export function doneOptionOnWrite(lists: ListsContext["lists"]): SyncWrite {
  const builtIn = new Set<string>(taskType.fields.map((field) => field.key));

  return async (tx, values, mode, resolve) => {
    if (!writesDoneState(values, mode) && Object.keys(values).every((key) => builtIn.has(key))) return { values };
    const field = doneFieldOf((await resolve()).fields.flatMap((candidate) => candidate.custom ?? []));
    const sync = field && doneOptionSync(field, values, mode);
    if (!field || !sync || !(await holdOptions(tx, lists, field.list, [field.done]))) return { values };
    return sync;
  };
}
