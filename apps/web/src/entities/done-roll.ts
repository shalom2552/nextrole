import { copy, doneFieldsOf, doneNoun, doneValues, type EntityRecord, type EntityType, type EntityValues, readReminder, type Reminder, type WeekStart } from "@nextrole/shared";
import type { QueryClient } from "@tanstack/react-query";
import { browserTimeZone } from "../api/client";
import { doneSyncOf } from "../api/done-sync";
import type { EntityEdit } from "./api";
import { dayTimeText } from "./fields/cells";

interface DoneWrite {
  values: EntityValues;
  said: EntityEdit;
}

const doneSaid = (type: EntityType, next: Reminder | null, today: string): EntityEdit => ({
  kind: "done",
  thing: doneNoun(type),
  ...(next && { note: copy.fields.reminder.next(dayTimeText(next, today) ?? "") }),
});

export function doneWrite(type: EntityType, reminder: Reminder | null, today: string, weekStart: WeekStart): DoneWrite {
  const { values, next } = doneValues(type, reminder, today, browserTimeZone(), weekStart);
  return { values, said: doneSaid(type, next, today) };
}

export function pickSaid(queryClient: QueryClient, type: EntityType, before: EntityRecord | undefined, after: EntityRecord, sent: EntityValues, today: string): EntityEdit | undefined {
  const fields = doneFieldsOf(type);
  const rule = type.done;
  if (!fields || !rule || !before || Object.hasOwn(sent, fields.state) || !doneSyncOf(queryClient, type, sent)) return undefined;
  const was = rule.is(before.values);
  const now = rule.is(after.values);
  if (!was && now) return doneSaid(type, null, today);
  if (was && !now) return { kind: "reopened", thing: doneNoun(type) };
  const due = (record: EntityRecord) => JSON.stringify(record.values[fields.due] ?? null);
  return !Object.hasOwn(sent, fields.due) && due(before) !== due(after) ? doneSaid(type, readReminder(after.values[fields.due]), today) : undefined;
}
