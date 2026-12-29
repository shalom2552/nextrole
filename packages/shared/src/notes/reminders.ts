import { type ToDo, toDoOrder } from "../fields/due.js";
import type { OpenReminder } from "../notifications/facts.js";

export const remindersPath = "/api/reminders";

export const remindersQuery = (timeZone: string) => `${remindersPath}?${new URLSearchParams({ timeZone })}`;

export interface RemindersCut {
  reminders: OpenReminder[];
  total: number;
}

type Ordered = ToDo & { id: string };

export function reminderOrder(timeZone?: string): (a: Ordered, b: Ordered) => number {
  const toDo = toDoOrder(timeZone);
  return (a, b) => toDo(a, b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
