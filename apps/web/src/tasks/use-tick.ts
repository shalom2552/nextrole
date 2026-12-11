import { copy, doneNoun, type EntityRecord, entityTitle, type Reminder, type ReminderState, readReminder, taskDayField, taskType } from "@nextrole/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { aimTick, tickKey } from "../api/pending-ticks";
import { useUpdateEntity } from "../entities/api";
import { type Markable, useMarkDone } from "../entities/use-mark-done";

const words = copy.records.tasks;

export interface Tickable {
  id: string;
  title: string;
  done: boolean;
  due: Reminder | null;
}

export const isTaskDone = (record: Pick<EntityRecord, "values">) => taskType.done?.is(record.values) ?? false;

export const tickable = (record: Pick<EntityRecord, "id" | "values">): Tickable => ({
  id: record.id,
  title: entityTitle(taskType, record),
  done: isTaskDone(record),
  due: readReminder(record.values[taskDayField.key]),
});

export const taskTickKey = (id: string) => tickKey(taskType.slug, id);

export const tickError = ({ done }: Pick<Tickable, "done">) => (done ? words.tick.openError : words.tick.doneError);

export function useTaskDueDone() {
  const tick = useTick();
  return useMemo(() => ({ run: ({ id, title, reminder }: Markable) => tick({ id, title, done: false, due: reminder }), error: words.tick.doneError }), [tick]);
}

export function useTick(): (task: Tickable) => Promise<unknown> {
  const markDone = useMarkDone(taskType);
  const { mutateAsync } = useUpdateEntity(taskType);
  const queryClient = useQueryClient();
  return useCallback(
    async ({ id, done, due }: Tickable) => {
      const key = taskTickKey(id);
      aimTick(queryClient, key, !done);
      try {
        if (!done) return await markDone({ id, reminder: due });
        return await mutateAsync({ id, values: { state: "open" satisfies ReminderState }, said: { kind: "reopened", thing: doneNoun(taskType) } });
      } finally {
        aimTick(queryClient, key, undefined);
      }
    },
    [markDone, mutateAsync, queryClient],
  );
}
