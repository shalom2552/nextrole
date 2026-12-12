import { showMax } from "../dashboard/show.js";
import { taskDayField, taskType } from "../entities/tasks.js";
import { toDoOrder } from "../fields/due.js";
import type { Reminder } from "../fields/reminder.js";

export const openTasksPath = "/api/tasks/open";

export const openTasksQuery = (timeZone: string) => `${openTasksPath}?${new URLSearchParams({ timeZone })}`;

export interface OpenTask {
  type: string;
  id: string;
  title: string;
  field: string;
  due: Reminder | null;
  rule?: Reminder;
  done?: true;
}

export interface OpenTasksCut {
  items: OpenTask[];
  total: number;
}

export interface MadeTask {
  id: string;
  title: string;
  due: Reminder | null;
  made: string;
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const rowOf = ({ id, title, due }: MadeTask): OpenTask => ({
  type: taskType.slug,
  id,
  title,
  field: taskDayField.key,
  due,
  ...(due && due.repeat !== "never" && { rule: due }),
});

export function openTasksCut(tasks: readonly MadeTask[], timeZone: string): OpenTasksCut {
  const toDo = toDoOrder(timeZone);
  const dated = tasks
    .flatMap((task) => (task.due ? [{ at: task.due.at, timed: task.due.timed, made: task.made, task }] : []))
    .toSorted((a, b) => toDo(a, b) || byText(a.task.id, b.task.id))
    .map(({ task }) => task);
  const undated = tasks.filter((task) => task.due === null).toSorted((a, b) => byText(a.made, b.made) || byText(a.id, b.id));
  return { items: [...dated, ...undated].slice(0, showMax).map(rowOf), total: tasks.length };
}
