import { copy, type EntityRecord } from "@nextrole/shared";
import { Checkbox } from "@/components/ui/checkbox";
import { usePendingTicks } from "../api/pending-ticks";
import { useConfirmPulse } from "../components/confirm-pulse";
import { DoneAction } from "../components/DoneAction";
import { useRowWrite } from "../components/RowActions";
import { taskTickKey, tickable, tickError, type Tickable, useTick } from "./use-tick";

export function useShownDone(task: Pick<Tickable, "id" | "done">): { done: boolean; pending: boolean } {
  const aim = usePendingTicks().get(taskTickKey(task.id));
  return { done: aim ?? task.done, pending: aim !== undefined };
}

export function TaskTick({ task }: { task: Tickable }) {
  const tick = useTick();
  const write = useRowWrite();
  const { done, pending } = useShownDone(task);
  const pulse = useConfirmPulse(done);
  return (
    <Checkbox
      data-tick
      {...pulse}
      aria-label={task.title}
      aria-busy={pending || undefined}
      checked={done}
      onClick={() => {
        if (pending) return;
        write.run(() => tick(task), tickError(task));
      }}
    />
  );
}

export const rowTick = (record: EntityRecord) => <TaskTick task={tickable(record)} />;

export function RecordTick({ record }: { record: EntityRecord }) {
  const tick = useTick();
  const write = useRowWrite();
  const task = tickable(record);
  const { done, pending } = useShownDone(task);
  return <DoneAction done={done} busy={pending} reopen={copy.records.tasks.reopen} onPress={() => write.run(() => tick(task), tickError(task))} />;
}
