import type { OpenReminder } from "../notifications/facts.js";

export const remindersPath = "/api/reminders";

export interface RemindersCut {
  reminders: OpenReminder[];
  total: number;
}

type Ordered = Pick<OpenReminder, "id" | "title" | "at">;

export const reminderOrder = (a: Ordered, b: Ordered) => Date.parse(a.at) - Date.parse(b.at) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
