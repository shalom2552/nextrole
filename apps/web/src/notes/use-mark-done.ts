import { copy, type EntityRecord, entityTitle, isDoneReminder, nextReminder, noteType, type Reminder, readReminder, reminderOf, type ReminderState } from "@nextrole/shared";
import { PinIcon, PinOffIcon } from "lucide-react";
import { useCallback, useMemo } from "react";
import { useRowWrite } from "../components/RowActions";
import { browserTimeZone } from "../api/client";
import { useUpdateEntity } from "../entities/api";
import type { Action } from "../components/Actions";
import { dayTimeText } from "../entities/fields/cells";
import { useToday } from "../hooks/use-today";
import { pinError, pinnableNote, usePin } from "./use-pin";

const words = copy.records.notes;

export interface MarkableNote {
  id: string;
  title: string;
  reminder: Reminder;
}

export function markableNote(record: Pick<EntityRecord, "id" | "values">): MarkableNote | null {
  const { values } = record;
  const reminder = readReminder(values.reminder);
  if (!reminder || isDoneReminder(values)) return null;
  return { id: record.id, title: entityTitle(noteType, record), reminder };
}

export function useMarkDone(): (note: MarkableNote) => Promise<void> {
  const { mutateAsync } = useUpdateEntity(noteType);
  const today = useToday();
  return useCallback(
    async ({ id, title, reminder }: MarkableNote) => {
      const label = words.markDone.done(title);
      const next = reminder.repeat === "never" ? null : nextReminder(reminder, today, browserTimeZone());
      if (next === null) {
        await mutateAsync({ id, values: { ...(reminder.repeat !== "never" && { reminder: reminderOf(reminder, "never") }), state: "done" satisfies ReminderState }, said: { label } });
        return;
      }
      await mutateAsync({ id, values: { reminder: next, state: "open" satisfies ReminderState }, said: { label, note: words.markDone.next(dayTimeText(next, today) ?? "") } });
    },
    [mutateAsync, today],
  );
}

export function useNoteDueDone() {
  const markDone = useMarkDone();
  return useMemo(() => ({ run: markDone, error: words.markDone.error }), [markDone]);
}

export function useMarkNotDone(): (note: Pick<MarkableNote, "id" | "title">) => Promise<void> {
  const { mutateAsync } = useUpdateEntity(noteType);
  return useCallback(
    async ({ id, title }) => {
      await mutateAsync({ id, values: { state: "open" satisfies ReminderState }, said: { label: words.markNotDone.done(title) } });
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
