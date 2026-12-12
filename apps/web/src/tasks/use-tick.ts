import { copy, type EntityRecord, entityTitle, type Reminder, readReminder, taskDayField, taskType } from "@nextrole/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { aimTick, tickKey } from "../api/pending-ticks";
import { type Markable, useMarkDone, useMarkOpen } from "../entities/use-mark-done";
import { durationOf } from "../settings/motion";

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
  const markOpen = useMarkOpen(taskType);
  const queryClient = useQueryClient();
  return useCallback(
    async ({ id, done, due }: Tickable) => {
      const key = taskTickKey(id);
      aimTick(queryClient, key, !done);
      const rolls = !done && due !== null && due.repeat !== "never";
      try {
        return await (done ? markOpen : markDone)({ id, reminder: due });
      } finally {
        const release = () => aimTick(queryClient, key, undefined);
        if (rolls) window.setTimeout(release, durationOf(getComputedStyle(document.documentElement), "--duration-page"));
        else release();
      }
    },
    [markDone, markOpen, queryClient],
  );
}
