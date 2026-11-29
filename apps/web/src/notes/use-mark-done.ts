import { copy, type DayTime, type EntityRecord, entityTitle, isDoneReminder, isRepeating, nextReminder, noteType, readDayTime, type ReminderState, type Repeat } from "@nextrole/shared";
import { useCallback } from "react";
import { browserTimeZone } from "../api/client";
import { useUpdateEntity } from "../entities/api";
import { dayTimeText } from "../entities/fields/cells";
import { useToday } from "../hooks/use-today";
import { showToast } from "../undo/undo";

const words = copy.records.notes;

export interface MarkableNote {
  id: string;
  title: string;
  reminder: DayTime;
  repeat: Repeat;
}

export function markableNote(record: EntityRecord): MarkableNote | null {
  const reminder = readDayTime(record.values.reminder);
  if (!reminder || isDoneReminder(record.values)) return null;
  return { id: record.id, title: entityTitle(noteType, record), reminder, repeat: isRepeating(record.values) ? (record.values.repeat as Repeat) : ("never" satisfies Repeat) };
}

export function useMarkDone(): (note: MarkableNote) => Promise<void> {
  const { mutateAsync } = useUpdateEntity(noteType);
  const today = useToday();
  return useCallback(
    async ({ id, title, reminder, repeat }: MarkableNote) => {
      if (repeat === "never") {
        await mutateAsync({ id, values: { state: "done" satisfies ReminderState } });
        showToast(words.markDone.done(title));
        return;
      }
      const next = nextReminder(reminder, repeat, today, browserTimeZone());
      await mutateAsync({ id, values: { reminder: next } });
      showToast(words.markDone.done(title), { note: words.markDone.next(dayTimeText(next, today) ?? "") });
    },
    [mutateAsync, today],
  );
}

export function useMarkNotDone(): (note: Pick<MarkableNote, "id" | "title">) => Promise<void> {
  const { mutateAsync } = useUpdateEntity(noteType);
  return useCallback(
    async ({ id, title }) => {
      await mutateAsync({ id, values: { state: "open" satisfies ReminderState } });
      showToast(words.markNotDone.done(title));
    },
    [mutateAsync],
  );
}
