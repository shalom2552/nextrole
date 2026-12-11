import { copy, type EntityRecord, entityTitle, type ReminderState, taskType } from "@nextrole/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { aimTick, tickKey } from "../api/pending-ticks";
import { useUpdateEntity } from "../entities/api";

const words = copy.records.tasks;

export interface Tickable {
  id: string;
  title: string;
  done: boolean;
}

export const isTaskDone = (record: Pick<EntityRecord, "values">) => taskType.done?.is(record.values) ?? false;

export const tickable = (record: Pick<EntityRecord, "id" | "values">): Tickable => ({ id: record.id, title: entityTitle(taskType, record), done: isTaskDone(record) });

export const taskTickKey = (id: string) => tickKey(taskType.slug, id);

export const tickError = ({ done }: Tickable) => (done ? words.tick.openError : words.tick.doneError);

export function useTaskDueDone() {
  const tick = useTick();
  return useMemo(() => ({ run: ({ id, title }: { id: string; title: string }) => tick({ id, title, done: false }), error: words.tick.doneError }), [tick]);
}

export function useTick(): (task: Tickable) => Promise<unknown> {
  const { mutateAsync } = useUpdateEntity(taskType);
  const queryClient = useQueryClient();
  return useCallback(
    async ({ id, title, done }: Tickable) => {
      const key = taskTickKey(id);
      aimTick(queryClient, key, !done);
      try {
        return await mutateAsync({ id, values: { state: (done ? "open" : "done") satisfies ReminderState }, said: { label: done ? words.markOpen(title) : words.markDone(title) } });
      } finally {
        aimTick(queryClient, key, undefined);
      }
    },
    [mutateAsync, queryClient],
  );
}
