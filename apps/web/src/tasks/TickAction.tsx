import { copy, type EntityRecord, type EntityType, movesOnDone, type ReminderState } from "@nextrole/shared";
import { CircleCheckIcon, CircleIcon } from "lucide-react";
import { useBulkUpdateEntities } from "../entities/api";
import { BulkButton, useBulkStart } from "../lists/bulk/BulkBar";
import type { BulkAction, BulkActionProps } from "../lists/bulk/registry";
import { showErrorToast, showMessageToast } from "../undo/undo";

const looks = {
  done: { label: copy.lists.bulk.markDone, icon: CircleCheckIcon },
  open: { label: copy.lists.bulk.markOpen, icon: CircleIcon },
};

const isDone = (type: EntityType) => (record: EntityRecord) => type.done?.is(record.values) ?? false;

const marksDone = (type: EntityType) => (record: EntityRecord) => !isDone(type)(record) && !movesOnDone(type, record.values);

const ticks = (type: EntityType, to: ReminderState) => (to === "done" ? marksDone(type) : isDone(type));

function TickControl({ type, records, done, launch, to }: BulkActionProps & { to: ReminderState }) {
  const write = useBulkUpdateEntities(type, to === "done" ? "done" : "reopened");
  const ids = records.filter(ticks(type, to)).map((record) => record.id);
  const left = to === "done" ? records.filter((record) => !isDone(type)(record) && movesOnDone(type, record.values)).length : 0;
  const start = () => {
    if (ids.length === 0) {
      showMessageToast(copy.lists.bulk.repeatingLeftOpen(left));
      return;
    }
    write
      .mutateAsync({ ids, values: { state: to }, ...(left > 0 && { note: copy.lists.bulk.repeatingLeftOpen(left) }) })
      .then(done, (error: unknown) => showErrorToast(error, copy.lists.bulk.changeError(ids.length, type.labels)));
  };

  useBulkStart(launch, start);

  return launch ? null : <BulkButton {...looks[to]} busy={write.isPending} onClick={start} />;
}

export const markDoneAction: BulkAction = {
  key: "mark-done",
  ...looks.done,
  offered: (records, type) => records.some((record) => !isDone(type)(record)),
  Control: (props) => <TickControl {...props} to="done" />,
};

export const markOpenAction: BulkAction = {
  key: "mark-open",
  ...looks.open,
  offered: (records, type) => records.some(isDone(type)),
  Control: (props) => <TickControl {...props} to="open" />,
};
