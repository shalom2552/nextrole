import { copy, type EntityRecord } from "@nextrole/shared";
import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { DoneAction } from "../components/DoneAction";
import { useRowWrite } from "../components/RowActions";
import { tickable, tickError, type Tickable, useTick } from "./use-tick";

export function TaskTick({ task }: { task: Tickable }) {
  const tick = useTick();
  const write = useRowWrite();
  const [aim, setAim] = useState(task.done);
  return (
    <Checkbox
      data-tick
      aria-label={copy.records.tasks.tick.label(task.title)}
      aria-busy={write.busy || undefined}
      checked={write.busy ? aim : task.done}
      onClick={() => {
        if (write.busy) return;
        setAim(!task.done);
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
  return <DoneAction done={task.done} busy={write.busy} onPress={() => write.run(() => tick(task), tickError(task))} />;
}
