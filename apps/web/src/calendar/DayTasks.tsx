import { copy, type DatedAnswer, type DatedItem, formatClock, readDate, reminderOf, taskType } from "@nextrole/shared";
import { CheckIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { bleedVar, MenuScroller, pickerNote } from "../components/picker/PickerMenu";
import { PickerSurface } from "../components/picker/PickerSurface";
import { entityLooks } from "../entities/look";
import { placed } from "../entities/fields/controls";
import { LinkedRecordRow, RowWhen } from "../links/LinkedRecordRow";
import { AddTaskRow } from "../tasks/AddTaskRow";
import { TaskTick } from "../tasks/TaskTick";
import { allDayOrder } from "./layout";

export interface DayTasks {
  tasks: DatedItem[];
  rest: number;
}

export interface OpenDay {
  day: string;
  anchor: HTMLElement;
  open: boolean;
}

const dayField = taskType.fields.find((field) => field.kind === "reminder");

const isTask = (item: Pick<DatedItem, "type">) => item.type === taskType.slug;

export function dayTasksOf(answer: DatedAnswer | undefined, timeZone: string): ReadonlyMap<string, DayTasks> {
  const days = new Map<string, DayTasks>();
  const of = (day: string) => {
    const known = days.get(day);
    if (known) return known;
    const made = { tasks: [], rest: 0 };
    days.set(day, made);
    return made;
  };
  for (const item of answer?.items ?? []) if (isTask(item)) of(item.day).tasks.push(item);
  for (const rest of answer?.overdueMore ?? []) if (isTask(rest)) of(rest.day).rest += rest.more;
  const order = allDayOrder(timeZone);
  for (const { tasks } of days.values()) tasks.sort(order);
  return days;
}

export const withoutTasks = (items: readonly DatedItem[]) => items.filter((item) => !isTask(item));

function countOf({ tasks, rest }: DayTasks) {
  const open = tasks.filter((task) => !task.done);
  return { open: open.length + rest, overdue: open.filter((task) => task.overdue !== undefined).length + rest, done: tasks.length - open.length };
}

const TaskIcon = entityLooks.tasks.icon;

export function TasksChip({ day, tasks, onOpen }: { day: string; tasks: DayTasks; onOpen: (day: string, opener: HTMLElement) => void }) {
  const { open, overdue, done } = countOf(tasks);
  if (open === 0 && done === 0) return null;
  const tone = overdue > 0 ? "overdue" : open > 0 ? "open" : "done";
  const Icon = open > 0 ? TaskIcon : CheckIcon;
  const { labels } = taskType;
  return (
    <button
      type="button"
      data-slot="calendar-tasks"
      data-day={day}
      data-tone={tone}
      aria-label={open > 0 ? copy.calendar.openTasks(open, overdue) : copy.calendar.doneTasks(done)}
      onClick={(event) => onOpen(day, event.currentTarget)}
      className={cn(
        "relative flex h-chip w-full shrink-0 items-center gap-calendar-chip rounded-item border border-transparent px-calendar-item-x text-calendar-chip tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:justify-center max-md:gap-calendar-chips max-md:px-0 md:w-fit",
        tone === "done" ? "text-faint" : "bg-muted",
        "hover:border-rule-strong",
        tone === "overdue" && "text-overdue",
      )}
    >
      <Icon aria-hidden className="size-icon shrink-0" />
      <span className="truncate">
        {open > 0 ? open : done}
        <span className="max-md:hidden"> {(open > 0 ? open : done) === 1 ? labels.title.one : labels.title.many}</span>
      </span>
    </button>
  );
}

function When({ task, today, timeZone }: { task: DatedItem; today: string; timeZone: string }) {
  if (task.overdue !== undefined) return <RowWhen tone={task.done ? "done" : "overdue"}>{readDate(task.at ?? task.overdue, today, { time: task.at !== null })}</RowWhen>;
  if (task.at === null) return null;
  return <RowWhen tone={task.done ? "done" : "due"}>{formatClock(task.at, timeZone)}</RowWhen>;
}

interface DayTasksSurfaceProps {
  opened: OpenDay;
  title: string;
  tasks: DayTasks | undefined;
  today: string;
  timeZone: string;
  onOpenChange: (open: boolean) => void;
}

export function DayTasksSurface({ opened, title, tasks, today, timeZone, onOpenChange }: DayTasksSurfaceProps) {
  const day = dayField && { [dayField.key]: reminderOf({ at: placed(opened.day, null), timed: false }, "never") };
  return (
    <PickerSurface open={opened.open} onOpenChange={onOpenChange} anchor={opened.anchor} title={title} slot="day-tasks" className="w-picker-menu-max">
      {(inSheet) => (
        <MenuScroller className={cn(bleedVar, "-mx-(--bleed)", inSheet && "[--spacing-card:var(--spacing-dialog-x)]")}>
          <AddTaskRow values={day} inCard />
          {tasks && tasks.tasks.length > 0 && (
            <ul className="flex flex-col">
              {tasks.tasks.map((task) => (
                <LinkedRecordRow
                  key={task.id}
                  type={taskType}
                  id={task.id}
                  title={task.title}
                  avatar={false}
                  done={task.done === true}
                  lead={<TaskTick task={{ id: task.id, title: task.title, done: task.done === true }} />}
                  trailing={<When task={task} today={today} timeZone={timeZone} />}
                  inCard
                />
              ))}
            </ul>
          )}
          {tasks && tasks.rest > 0 && <p className={cn(pickerNote, "px-card")}>{copy.calendar.more(tasks.rest)}</p>}
        </MenuScroller>
      )}
    </PickerSurface>
  );
}
