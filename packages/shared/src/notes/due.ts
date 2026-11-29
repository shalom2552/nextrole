import { showMax } from "../dashboard/show.js";
import type { DayTime } from "../fields/day-time.js";
import type { OpenReminder } from "../notifications/facts.js";

export const remindersDuePath = "/api/reminders/due";

export interface RemindersDue {
  reminders: OpenReminder[];
  total: number;
  next: string | null;
  upcoming: DayTime | null;
}

const soonestFirst = (a: OpenReminder, b: OpenReminder) => Date.parse(a.at) - Date.parse(b.at) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id);

export function remindersDue(open: readonly OpenReminder[], now: Date): RemindersDue {
  const sorted = open.toSorted(soonestFirst);
  const due = sorted.filter((one) => Date.parse(one.at) <= now.getTime());
  const ahead = sorted.find((one) => Date.parse(one.at) > now.getTime());
  return { reminders: due.slice(0, showMax), total: due.length, next: ahead?.at ?? null, upcoming: ahead ? { at: ahead.at, timed: ahead.timed } : null };
}
