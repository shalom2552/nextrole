import { copy, type EntityRecord, movesOnDone, type ReminderState, taskType } from "@nextrole/shared";
import { CircleCheckIcon, CircleIcon } from "lucide-react";
import { useBulkUpdateEntities } from "../entities/api";
import { BulkButton, useBulkStart } from "../lists/bulk/BulkBar";
import type { BulkAction, BulkActionProps } from "../lists/bulk/registry";
import { showErrorToast } from "../undo/undo";
import { isTaskDone } from "./use-tick";

const looks = {
  done: { label: copy.lists.bulk.markDone, icon: CircleCheckIcon },
  open: { label: copy.lists.bulk.markOpen, icon: CircleIcon },
};

const marksDone = (record: EntityRecord) => !isTaskDone(record) && !movesOnDone(taskType, record.values);

const ticks = (to: ReminderState) => (to === "done" ? marksDone : isTaskDone);

function TickControl({ type, records, done, launch, to }: BulkActionProps & { to: ReminderState }) {
  const write = useBulkUpdateEntities(type, to === "done" ? "done" : "reopened");
  const ids = records.filter(ticks(to)).map((record) => record.id);
  const start = () => {
    write.mutateAsync({ ids, values: { state: to } }).then(done, (error: unknown) => showErrorToast(error, copy.lists.bulk.changeError(ids.length, type.labels)));
  };

  useBulkStart(launch, start);

  return launch ? null : <BulkButton {...looks[to]} busy={write.isPending} onClick={start} />;
}

export const markDoneAction: BulkAction = {
  key: "mark-done",
  ...looks.done,
  offered: (records) => records.some(marksDone),
  Control: (props) => <TickControl {...props} to="done" />,
};

export const markOpenAction: BulkAction = {
  key: "mark-open",
  ...looks.open,
  offered: (records) => records.some(isTaskDone),
  Control: (props) => <TickControl {...props} to="open" />,
};
