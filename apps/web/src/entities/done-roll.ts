import { copy, doneFieldsOf, doneNoun, doneValues, type EntityRecord, type EntityType, type EntityValues, readReminder, type Reminder, type WeekStart } from "@nextrole/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { browserTimeZone } from "../api/client";
import { cachedDoneField } from "../api/done-sync";
import { tickKey, whileTicked } from "../api/pending-ticks";
import { useToday } from "../hooks/use-today";
import { useWeekStart } from "../settings/api";
import type { EntityEdit } from "./api";
import { dayTimeText } from "./fields/cells";

interface DoneWrite {
  values: EntityValues;
  next: Reminder | null;
  said: EntityEdit;
}

export function doneWrite(type: EntityType, reminder: Reminder | null, today: string, weekStart: WeekStart): DoneWrite {
  const { values, next } = doneValues(type, reminder, today, browserTimeZone(), weekStart);
  return { values, next, said: { kind: "done", thing: doneNoun(type), ...(next && { note: copy.fields.reminder.next(dayTimeText(next, today) ?? "") }) } };
}

interface Update {
  id: string;
  values: EntityValues;
  said?: EntityEdit;
}

export function useDoneRoll<U extends Update, R>(type: EntityType, cached: (id: string) => EntityRecord | undefined): (update: U, send: (update: U) => Promise<R>) => Promise<R> {
  const queryClient = useQueryClient();
  const today = useToday();
  const weekStart = useWeekStart();
  return useCallback(
    (update, send) => {
      const fields = doneFieldsOf(type);
      const field = cachedDoneField(queryClient, type);
      const { values } = update;
      if (!fields || !field || values[field.id] !== field.done || Object.hasOwn(values, fields.state) || Object.hasOwn(values, fields.due)) return send(update);
      const write = doneWrite(type, readReminder(cached(update.id)?.values[fields.due]), today, weekStart);
      if (!write.next) return send(update);
      const rolled = { ...update, values: { ...write.values, [field.id]: null }, said: write.said };
      return whileTicked(queryClient, tickKey(type.slug, update.id), true, true, () => send(rolled));
    },
    [type, queryClient, cached, today, weekStart],
  );
}
