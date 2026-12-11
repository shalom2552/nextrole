import { copy, type EntityRecord } from "@nextrole/shared";
import { Checkbox } from "@/components/ui/checkbox";
import { DoneAction } from "../components/DoneAction";
import { useRowWrite } from "../components/RowActions";
import { tickable, tickError, type Tickable, useTick } from "./use-tick";

export function TaskTick({ task }: { task: Tickable }) {
  const tick = useTick();
  const write = useRowWrite();
  return (
    <Checkbox
      data-tick
      aria-label={copy.records.tasks.tick.label(task.title)}
      aria-busy={write.busy || undefined}
      checked={write.busy ? !task.done : task.done}
      onClick={() => write.run(() => tick(task), tickError(task))}
    />
  );
}

export const rowTick = (record: EntityRecord) => <TaskTick task={tickable(record)} />;

export function RecordTick({ record }: { record: EntityRecord }) {
  const tick = useTick();
  const write = useRowWrite();
  const task = tickable(record);
  return <DoneAction done={task.done} busy={write.busy} onPress={() => write.run(() => tick(task), tickError(task))} />;
}
