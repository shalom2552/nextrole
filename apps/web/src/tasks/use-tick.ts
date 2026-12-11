import { copy, type EntityRecord, entityTitle, type ReminderState, taskType } from "@nextrole/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { datedAgain, markDated, markToday, todayAgain } from "../calendar/api";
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
  const queryClient = useQueryClient();
  return useCallback(
    async ({ id, title, done }: Tickable) => {
      await Promise.all([markDated(queryClient, taskType.slug, id, !done), markToday(queryClient, taskType.slug, id, !done)]);
      return mutateAsync({ id, values: { state: (done ? "open" : "done") satisfies ReminderState }, said: { label: done ? words.markNotDone(title) : words.markDone(title) } }).catch(
        (error: unknown) => {
          void datedAgain(queryClient);
          void todayAgain(queryClient);
          throw error;
        },
      );
    },
    [mutateAsync, queryClient],
  );
}
