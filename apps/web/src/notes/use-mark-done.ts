import { copy, type DayTime, dayOf, type EntityRecord, entityTitle, isDoneReminder, isRepeating, nextReminder, noteType, readDayTime, type Repeat } from "@nextrole/shared";
import { useCallback } from "react";
import { browserTimeZone } from "../api/client";
import { useUpdateEntity } from "../entities/api";
import { dayTimeText } from "../entities/fields/cells";
import { showToast } from "../undo/undo";

const words = copy.records.notes;

export interface DoneNote {
  id: string;
  title: string;
  reminder: DayTime;
  repeat: Repeat;
}

export function doneNoteOf(record: EntityRecord): DoneNote | null {
  const reminder = readDayTime(record.values.reminder);
  if (!reminder || isDoneReminder(record.values)) return null;
  return { id: record.id, title: entityTitle(noteType, record), reminder, repeat: isRepeating(record.values) ? (record.values.repeat as Repeat) : "never" };
}

export function useMarkDone(): (note: DoneNote) => Promise<void> {
  const { mutateAsync } = useUpdateEntity(noteType);
  return useCallback(
    async ({ id, title, reminder, repeat }: DoneNote) => {
      if (repeat === "never") {
        await mutateAsync({ id, values: { state: "done" } });
        showToast(words.markDone.done(title));
        return;
      }
      const today = dayOf(new Date());
      const next = nextReminder(reminder, repeat, today, browserTimeZone());
      await mutateAsync({ id, values: { reminder: next } });
      showToast(words.markDone.done(title), { note: words.markDone.next(dayTimeText(next, today) ?? "") });
    },
    [mutateAsync],
  );
}

export function useMarkNotDone(): (note: Pick<DoneNote, "id" | "title">) => Promise<void> {
  const { mutateAsync } = useUpdateEntity(noteType);
  return useCallback(
    async ({ id, title }) => {
      await mutateAsync({ id, values: { state: "open" } });
      showToast(words.markNotDone.done(title));
    },
    [mutateAsync],
  );
}
