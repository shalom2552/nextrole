import { copy, type DatedAnswer, type DatedItem, type EntityValues, entityTypeOf, formatClock, formatClockRange, readDate, type Reminder, reminderOf, taskDayField, taskType } from "@nextrole/shared";
import { CheckIcon, ChevronRightIcon, PlusIcon, RepeatIcon } from "lucide-react";
import { type MouseEvent, type ReactNode, useId } from "react";
import { cn } from "@/lib/utils";
import { GroupBand } from "../components/GroupBand";
import { bleedVar, MenuScroller, pickerNote } from "../components/picker/PickerMenu";
import { PickerSurface } from "../components/picker/PickerSurface";
import { entityLooks } from "../entities/look";
import { placed } from "../entities/fields/controls";
import type { WhenTone } from "../components/when-tone";
import { LinkedRecordRow, RowWhen } from "../links/LinkedRecordRow";
import { AddTaskRow } from "../tasks/AddTaskRow";
import { usePendingTicks } from "../api/pending-ticks";
import { useSteadyOrder } from "../components/steady-order";
import { TaskTick, useShownDone } from "../tasks/TaskTick";
import { taskTickKey } from "../tasks/use-tick";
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

function countOf(tasks: DayTasks | undefined, pending: ReadonlyMap<string, boolean>) {
  const open = tasks?.tasks.filter((task) => task.ahead === true || !(pending.get(taskTickKey(task.id)) ?? task.done === true)) ?? [];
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

const dayRowLook =
  "flex min-h-button-hit w-full min-w-0 items-center gap-icon-label ps-calendar-text-x pe-edge text-start text-calendar-chip outline-none transition-colors hover:bg-row-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:bg-muted";
const dayRowIcon = "size-icon shrink-0";
const dayRowChevron = <ChevronRightIcon aria-hidden className="size-icon shrink-0 text-faint" />;

interface DayChipProps {
  day: string;
  tasks: DayTasks | undefined;
  others?: OthersCount;
  onOpen: (day: string, opener: HTMLElement) => void;
  button?: boolean;
  adds?: boolean;
}

export function DayChip({ day, tasks, others = noOthers, onOpen, button = false, adds = false }: DayChipProps) {
  const counts = countOf(tasks, usePendingTicks());
  const detailId = useId();
  const shown = counts.open + others.open;
  const done = counts.done + others.done;
  const empty = shown === 0 && done === 0;
  if (empty && !(button && adds)) return null;
  const tone = counts.overdue > 0 ? "overdue" : shown > 0 ? "open" : "done";
  const allLate = counts.overdue > 0 && counts.overdue >= shown;
  const Icon = shown > 0 ? TaskIcon : CheckIcon;
  const number = shown > 0 ? shown : done;
  const { labels } = taskType;
  if (button) {
    const open = (event: MouseEvent<HTMLButtonElement>) => onOpen(day, event.currentTarget);
    if (empty)
      return (
        <button type="button" data-slot="calendar-day-chip" data-row="" data-day={day} data-tone="empty" onClick={open} className={cn(dayRowLook, "text-muted-foreground")}>
          <PlusIcon aria-hidden className={dayRowIcon} />
          <span className="flex-1 truncate">{copy.records.tasks.add}</span>
          {dayRowChevron}
        </button>
      );
    return (
      <>
        <button type="button" data-slot="calendar-day-chip" data-row="" data-day={day} data-tone={tone} aria-describedby={detailId} onClick={open} className={cn(dayRowLook, "tabular-nums")}>
          <Icon aria-hidden className={cn(dayRowIcon, tone === "done" ? "text-faint" : "text-muted-foreground")} />
          <span className="flex-1 truncate">
            {!allLate && <span className={cn(tone === "done" && "text-faint")}>{shown > 0 ? copy.calendar.toDo(shown) : copy.calendar.doneCount(done)}</span>}
            {counts.overdue > 0 && (
              <>
                {!allLate && copy.common.listSeparator}
                <span className="text-overdue">{copy.calendar.overdueCount(counts.overdue)}</span>
              </>
            )}
          </span>
          {dayRowChevron}
        </button>
        <span id={detailId} hidden>
          {chipLabel(counts, others)}
        </span>
      </>
    );
  }
  return (
    <button
      type="button"
      data-slot="calendar-day-chip"
      data-day={day}
      data-tone={tone}
      aria-label={chipLabel(counts, others)}
      onClick={(event) => onOpen(day, event.currentTarget)}
      className={cn(
        "relative flex h-chip w-full max-w-full shrink-0 items-center gap-calendar-chip rounded-item border border-transparent px-calendar-item-x text-calendar-chip tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:justify-center max-md:gap-calendar-chips max-md:rounded-full max-md:px-0 md:w-fit",
        tone === "done" ? "text-faint" : "bg-muted",
        "hover:border-rule-strong",
        tone === "overdue" && "text-overdue",
      )}
    >
      <Icon aria-hidden className={cn("size-icon shrink-0", shown > 0 && "max-md:hidden")} />
      <span className="truncate">
        {number}
        <span data-slot="calendar-chip-noun" className="max-md:hidden">
          {" "}
          {number === 1 ? labels.title.one : labels.title.many}
        </span>
      </span>
    </button>
  );
}

export function whenOf(item: DatedItem, today: string, timeZone: string): { text: string; tone: WhenTone } {
  const tone = item.done ? "done" : item.overdue !== undefined ? "overdue" : "due";
  if (item.overdue !== undefined) return { text: readDate(item.at ?? item.overdue, today, { time: item.at !== null }), tone };
  if (item.at === null) return { text: "", tone };
  return { text: item.end === null ? formatClock(item.at, timeZone) : formatClockRange(item.at, item.end, timeZone), tone };
}

function When({ task, today, timeZone }: { task: DatedItem; today: string; timeZone: string }) {
  const { text, tone } = whenOf(task, today, timeZone);
  return text === "" && task.rule === undefined ? null : (
    <RowWhen tone={tone} rule={task.rule}>
      {text}
    </RowWhen>
  );
}

interface ShownTask {
  id: string;
  title: string;
  done?: true | undefined;
  rule?: Reminder | undefined;
  ahead?: true | undefined;
}

const aheadLead = <RepeatIcon aria-hidden className="size-row-lead text-muted-foreground" />;

export function TaskRow({ task, trailing }: { task: ShownTask; trailing?: ReactNode }) {
  const tickable = { id: task.id, title: task.title, done: task.done === true, due: task.rule ?? null };
  const { done } = useShownDone(tickable);
  const ahead = task.ahead === true;
  return <LinkedRecordRow type={taskType} id={task.id} title={task.title} avatar={false} done={!ahead && done} lead={ahead ? aheadLead : <TaskTick task={tickable} />} trailing={trailing} inCard />;
}

const taskId = (task: { id: string }) => task.id;

export function TaskRows<Task extends ShownTask>({ tasks, trailing }: { tasks: readonly Task[]; trailing?: (task: Task) => ReactNode }) {
  const shown = useSteadyOrder(tasks, taskId);
  if (shown.length === 0) return null;
  return (
    <ul className="flex flex-col">
      {shown.map((task) => (
        <TaskRow key={task.id} task={task} trailing={trailing?.(task)} />
      ))}
    </ul>
  );
}

export const DayTaskRows = ({ tasks, today, timeZone }: { tasks: readonly DatedItem[]; today: string; timeZone: string }) => (
  <TaskRows tasks={tasks} trailing={(task) => <When task={task} today={today} timeZone={timeZone} />} />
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
  listsTasks: boolean;
  others?: DayOthers | undefined;
  today: string;
  timeZone: string;
  onOpenChange: (open: boolean) => void;
}

export function DayTasksSurface({ opened, title, tasks, adds, listsTasks, others, today, timeZone, onOpenChange }: DayTasksSurfaceProps) {
  const none = listsTasks && (tasks?.tasks.length ?? 0) + (tasks?.rest ?? 0) === 0;
  const rows = (
    <>
      {none && <p className={cn(pickerNote, "px-card")}>{copy.lists.empty.none(taskType.labels.title.many)}</p>}
      {adds && <AddTaskRow values={dayValues(opened.day)} inCard />}
      {tasks && <DayTaskRows tasks={tasks.tasks} today={today} timeZone={timeZone} />}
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
