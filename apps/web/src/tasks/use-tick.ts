import { copy, type EntityRecord, entityTitle, type ReminderState, taskType } from "@nextrole/shared";
import { useCallback } from "react";
import { useUpdateEntity } from "../entities/api";

const words = copy.records.tasks;

export interface Tickable {
  id: string;
  title: string;
  done: boolean;
}

export const tickable = (record: Pick<EntityRecord, "id" | "values">): Tickable => ({
  id: record.id,
  title: entityTitle(taskType, record),
  done: taskType.done?.is(record.values) ?? false,
});

export const tickError = ({ done }: Tickable) => (done ? words.tick.openError : words.tick.doneError);

export function useTick(): (task: Tickable) => Promise<unknown> {
  const { mutateAsync } = useUpdateEntity(taskType);
  return useCallback(
    ({ id, title, done }: Tickable) =>
      mutateAsync({ id, values: { state: (done ? "open" : "done") satisfies ReminderState }, said: { label: done ? words.markNotDone(title) : words.markDone(title) } }),
    [mutateAsync],
  );
}
