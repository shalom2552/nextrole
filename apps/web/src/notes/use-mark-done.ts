import { copy, type DayTime, type EntityRecord, entityTitle, isDoneReminder, isRepeating, nextReminder, noteType, readDayTime, type ReminderState, type Repeat } from "@nextrole/shared";
import { PaletteIcon, PinIcon, PinOffIcon, RotateCcwIcon } from "lucide-react";
import { useCallback } from "react";
import { useRowWrite } from "../components/RowActions";
import { browserTimeZone } from "../api/client";
import { useUpdateEntity } from "../entities/api";
import type { RecordMenu } from "../entities/EntityDetailPage";
import { dayTimeText } from "../entities/fields/cells";
import { useToday } from "../hooks/use-today";
import { useNoteColoring } from "./note-color";
import { pinError, pinnableNote, usePin } from "./use-pin";

const words = copy.records.notes;

export interface MarkableNote {
  id: string;
  title: string;
  reminder: DayTime;
  repeat: Repeat;
  repeatDay: number | null;
}

export function markableNote(record: EntityRecord): MarkableNote | null {
  const { values } = record;
  const reminder = readDayTime(values.reminder);
  if (!reminder || isDoneReminder(values)) return null;
  return {
    id: record.id,
    title: entityTitle(noteType, record),
    reminder,
    repeat: isRepeating(values) ? (values.repeat as Repeat) : ("never" satisfies Repeat),
    repeatDay: typeof values.repeatDay === "number" ? values.repeatDay : null,
  };
}

export function useMarkDone(): (note: MarkableNote) => Promise<void> {
  const { mutateAsync } = useUpdateEntity(noteType);
  const today = useToday();
  return useCallback(
    async ({ id, title, reminder, repeat, repeatDay }: MarkableNote) => {
      const label = words.markDone.done(title);
      if (repeat === "never") {
        await mutateAsync({ id, values: { state: "done" satisfies ReminderState }, said: { label } });
        return;
      }
      const next = nextReminder(reminder, repeat, today, browserTimeZone(), repeatDay);
      await mutateAsync({ id, values: { ...next }, said: { label, note: words.markDone.next(dayTimeText(next.reminder, today) ?? "") } });
    },
    [mutateAsync, today],
  );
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

export function useNoteMenu(record: EntityRecord): RecordMenu {
  const markNotDone = useMarkNotDone();
  const pin = usePin();
  const coloring = useNoteColoring();
  const write = useRowWrite();
  const note = pinnableNote(record);
  const reopen = () => write.run(() => markNotDone({ id: record.id, title: entityTitle(noteType, record) }), words.markNotDone.error);
  return {
    actions: [
      { label: note.pinned ? words.pin.unpin : words.pin.pin, icon: note.pinned ? PinOffIcon : PinIcon, inMenu: true, afterClose: () => write.run(() => pin(note), pinError(note)) },
      { label: words.color, icon: PaletteIcon, inMenu: true, afterClose: (opener) => coloring.choose(record, write, opener) },
      ...(isDoneReminder(record.values) ? [{ label: words.markNotDone.label, icon: RotateCcwIcon, inMenu: true, afterClose: reopen }] : []),
    ],
    dialog: coloring.picker,
  };
}
