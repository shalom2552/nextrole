import { copy, type DatedAnswer, type DatedItem, type EntityValues, entityTypeOf, formatClock, readDate, reminderOf, taskDayField, taskType } from "@nextrole/shared";
import { CheckIcon } from "lucide-react";
import { type ReactNode, useId } from "react";
import { cn } from "@/lib/utils";
import { GroupBand } from "../components/GroupBand";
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

export interface DayGroup {
  key: string;
  label: string;
  items: readonly DatedItem[];
}

export interface DayOthers {
  groups: readonly DayGroup[];
  more: number;
}

export interface OthersCount {
  open: number;
  done: number;
}

export function othersCount({ groups, more }: DayOthers): OthersCount {
  const items = groups.flatMap((group) => group.items);
  const done = items.filter((item) => item.done === true).length;
  return { open: items.length - done + more, done };
}

export interface OpenDay {
  day: string;
  anchor: HTMLElement;
  open: boolean;
}

const isTask = (item: Pick<DatedItem, "allDay">) => item.allDay === true;

export const dayValues = (day: string): EntityValues => ({ [taskDayField.key]: reminderOf({ at: placed(day, null), timed: false }, "never") });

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
  for (const rest of answer?.overdueMore ?? []) of(rest.day).rest += rest.more;
  const order = allDayOrder(timeZone);
  for (const { tasks } of days.values()) tasks.sort(order);
  return days;
}

export const withoutTasks = (items: readonly DatedItem[]) => items.filter((item) => !isTask(item));

function countOf(tasks: DayTasks | undefined) {
  const open = tasks?.tasks.filter((task) => !task.done) ?? [];
  const rest = tasks?.rest ?? 0;
  return { open: open.length + rest, overdue: open.filter((task) => task.overdue !== undefined).length + rest, done: (tasks?.tasks.length ?? 0) - open.length };
}

const noOthers: OthersCount = { open: 0, done: 0 };

function chipLabel(tasks: ReturnType<typeof countOf>, others: OthersCount) {
  const open = [tasks.open > 0 && copy.calendar.openTasks(tasks.open, tasks.overdue), others.open > 0 && copy.calendar.allDayItems(others.open)];
  const done = [tasks.done > 0 && copy.calendar.doneTasks(tasks.done), others.done > 0 && copy.calendar.allDayDone(others.done)];
  return (tasks.open + others.open > 0 ? open : done).filter(Boolean).join(", ");
}

const TaskIcon = entityLooks.tasks.icon;

interface DayChipProps {
  day: string;
  tasks: DayTasks | undefined;
  others?: OthersCount;
  onOpen: (day: string, opener: HTMLElement) => void;
}

export function DayChip({ day, tasks, others = noOthers, onOpen }: DayChipProps) {
  const counts = countOf(tasks);
  const shown = counts.open + others.open;
  const done = counts.done + others.done;
  if (shown === 0 && done === 0) return null;
  const tone = counts.overdue > 0 ? "overdue" : shown > 0 ? "open" : "done";
  const Icon = shown > 0 ? TaskIcon : CheckIcon;
  const number = shown > 0 ? shown : done;
  const { labels } = taskType;
  return (
    <button
      type="button"
      data-slot="calendar-day-chip"
      data-day={day}
      data-tone={tone}
      aria-label={chipLabel(counts, others)}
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
        {number}
        <span className="max-md:hidden"> {number === 1 ? labels.title.one : labels.title.many}</span>
      </span>
    </button>
  );
}

function When({ task, today, timeZone }: { task: DatedItem; today: string; timeZone: string }) {
  if (task.overdue !== undefined) return <RowWhen tone={task.done ? "done" : "overdue"}>{readDate(task.at ?? task.overdue, today, { time: task.at !== null })}</RowWhen>;
  if (task.at === null) return null;
  return <RowWhen tone={task.done ? "done" : "due"}>{formatClock(task.at, timeZone)}</RowWhen>;
}

export function TaskRow({ task, trailing }: { task: { id: string; title: string; done?: true | undefined }; trailing?: ReactNode }) {
  const done = task.done === true;
  return <LinkedRecordRow type={taskType} id={task.id} title={task.title} avatar={false} done={done} lead={<TaskTick task={{ id: task.id, title: task.title, done }} />} trailing={trailing} inCard />;
}

export const DayTaskRow = ({ task, today, timeZone }: { task: DatedItem; today: string; timeZone: string }) => (
  <TaskRow task={task} trailing={<When task={task} today={today} timeZone={timeZone} />} />
);

interface RowsGroupProps {
  label: ReactNode;
  name?: string;
  tone?: "overdue";
  sticky?: boolean;
  children: ReactNode;
}

export function RowsGroup({ label, name, tone, sticky = false, children }: RowsGroupProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col">
      <GroupBand data-slot="day-group" className={cn("px-card", sticky && "sticky top-0 z-10")}>
        <h3 id={id} aria-label={name} className={cn("flex min-w-0 items-center gap-group-gap text-group", tone === "overdue" && "text-overdue")}>
          {label}
        </h3>
      </GroupBand>
      {children}
    </section>
  );
}

interface DayTasksSurfaceProps {
  opened: OpenDay;
  title: string;
  tasks: DayTasks | undefined;
  adds: boolean;
  others?: DayOthers | undefined;
  today: string;
  timeZone: string;
  onOpenChange: (open: boolean) => void;
}

export function DayTasksSurface({ opened, title, tasks, adds, others, today, timeZone, onOpenChange }: DayTasksSurfaceProps) {
  const rows = (
    <>
      {adds && <AddTaskRow values={dayValues(opened.day)} inCard />}
      {tasks && tasks.tasks.length > 0 && (
        <ul className="flex flex-col">
          {tasks.tasks.map((task) => (
            <DayTaskRow key={task.id} task={task} today={today} timeZone={timeZone} />
          ))}
        </ul>
      )}
      {tasks && tasks.rest > 0 && <p className={cn(pickerNote, "px-card")}>{copy.calendar.more(tasks.rest)}</p>}
    </>
  );
  const grouped = others && (others.groups.length > 0 || others.more > 0) ? others : undefined;
  return (
    <PickerSurface open={opened.open} onOpenChange={onOpenChange} anchor={opened.anchor} title={title} slot="day-tasks" className="w-picker-menu-max">
      {(inSheet) => (
        <MenuScroller className={cn(bleedVar, "-mx-(--bleed)", inSheet && "[--spacing-card:var(--spacing-dialog-x)]")}>
          {grouped ? (
            <>
              {(adds || (tasks?.tasks.length ?? 0) > 0) && <RowsGroup label={taskType.labels.title.many}>{rows}</RowsGroup>}
              {grouped.groups.map((group) => (
                <RowsGroup key={group.key} label={group.label}>
                  <ul className="flex flex-col">
                    {group.items.map((item) => (
                      <OtherRow key={`${item.type}:${item.id}:${item.field}`} item={item} />
                    ))}
                  </ul>
                </RowsGroup>
              ))}
              {grouped.more > 0 && <p className={cn(pickerNote, "px-card")}>{copy.calendar.more(grouped.more)}</p>}
            </>
          ) : (
            rows
          )}
        </MenuScroller>
      )}
    </PickerSurface>
  );
}

function OtherRow({ item }: { item: DatedItem }) {
  const type = entityTypeOf(item.type);
  if (!type) return null;
  return <LinkedRecordRow type={type} id={item.id} title={item.title} done={item.done === true} inCard />;
}
