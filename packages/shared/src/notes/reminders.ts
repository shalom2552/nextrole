import { dueKey } from "../fields/due.js";
import type { OpenReminder } from "../notifications/facts.js";

export const remindersPath = "/api/reminders";

export interface RemindersCut {
  reminders: OpenReminder[];
  total: number;
}

type Ordered = Pick<OpenReminder, "id" | "title" | "at" | "timed">;

export const reminderOrder = (a: Ordered, b: Ordered) => (dueKey(a) ?? 0) - (dueKey(b) ?? 0) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
