import { copy, doneNoun, type EntityRecord, entityTitle, isDoneReminder, noteType, readReminder, type ReminderState } from "@nextrole/shared";
import { PinIcon, PinOffIcon } from "lucide-react";
import { useCallback, useMemo } from "react";
import { useRowWrite } from "../components/RowActions";
import { useUpdateEntity } from "../entities/api";
import type { Action } from "../components/Actions";
import { type Markable, useMarkDone } from "../entities/use-mark-done";
import { pinError, pinnableNote, usePin } from "./use-pin";

const words = copy.records.notes;

export function markableNote(record: Pick<EntityRecord, "id" | "values">): Markable | null {
  const { values } = record;
  const reminder = readReminder(values.reminder);
  if (!reminder || isDoneReminder(values)) return null;
  return { id: record.id, title: entityTitle(noteType, record), reminder };
}

export function useNoteDueDone() {
  const markDone = useMarkDone(noteType);
  return useMemo(() => ({ run: markDone, error: words.markDone.error }), [markDone]);
}

export function useMarkNotDone(): (note: Pick<Markable, "id">) => Promise<void> {
  const { mutateAsync } = useUpdateEntity(noteType);
  return useCallback(
    async ({ id }) => {
      await mutateAsync({ id, values: { state: "open" satisfies ReminderState }, said: { kind: "reopened", thing: doneNoun(noteType) } });
    },
    [mutateAsync],
  );
}

export function useNoteMenu(record: EntityRecord): readonly Action[] {
  const pin = usePin();
  const write = useRowWrite();
  const note = pinnableNote(record);
  return [{ label: note.pinned ? words.pin.unpin : words.pin.pin, icon: note.pinned ? PinOffIcon : PinIcon, inMenu: true, afterClose: () => write.run(() => pin(note), pinError(note)) }];
}
