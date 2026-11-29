import type { OpenReminder } from "../notifications/facts.js";

export const remindersPath = "/api/reminders";

export interface RemindersCut {
  reminders: OpenReminder[];
  total: number;
}
