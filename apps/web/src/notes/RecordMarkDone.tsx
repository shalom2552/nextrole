import { copy, type EntityRecord, isDoneReminder, noteType } from "@nextrole/shared";
import { DoneAction } from "../components/DoneAction";
import { useRowWrite } from "../components/RowActions";
import { useMarkDone } from "../entities/use-mark-done";
import { markableNote, useMarkNotDone } from "./use-mark-done";

const words = copy.records.notes;

export function RecordMarkDone({ record }: { record: EntityRecord }) {
  const markDone = useMarkDone(noteType);
  const markNotDone = useMarkNotDone();
  const write = useRowWrite();
  const note = markableNote(record);
  const done = isDoneReminder(record.values);
  if (!done && note === null) return null;
  function press() {
    if (done) write.run(() => markNotDone({ id: record.id }), words.markNotDone.error);
    else if (note) write.run(() => markDone(note), words.markDone.error);
  }
  return <DoneAction done={done} busy={write.busy} onPress={press} />;
}
