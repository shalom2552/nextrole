import { copy, type DatedItem, type EntityValues, entityTypeOf, type ExternalCalendarEvent, formatClock, formatClockRange, reminderOf, taskDayField, taskType } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { CheckIcon, ChevronRightIcon, PlusIcon, RepeatIcon } from "lucide-react";
import { type ComponentProps, type ReactNode, type Ref, useId } from "react";
import { cn } from "@/lib/utils";
import { usePendingTicks } from "../api/pending-ticks";
import { bleedVar, MenuRowIcon, MenuScroller, menuRow, pickerNote } from "../components/picker/PickerMenu";
import { PickerSurface } from "../components/picker/PickerSurface";
import { useSteadyOrder } from "../components/steady-order";
import type { WhenTone } from "../components/when-tone";
import { placed } from "../entities/fields/controls";
import { LinkedRecordRow, RowWhen } from "../links/LinkedRecordRow";
import { AddTaskRow } from "../tasks/AddTaskRow";
import { TaskTick, useShownDone } from "../tasks/TaskTick";
import { taskTickKey } from "../tasks/use-tick";

export interface DayGroup {
  key: string;
  label: string;
  items: readonly DatedItem[];
}

export interface OpenDay {
  day: string;
  anchor: HTMLElement;
  open: boolean;
  overBlocks: boolean;
  adding?: boolean;
}

export const dayValues = (day: string): EntityValues => ({ [taskDayField.key]: reminderOf({ at: placed(day, null), timed: false }, "never") });

const overdueOn = (item: DatedItem, today: string) => item.allDay === true && item.ahead !== true && item.done !== true && item.day < today;

export const tickableOf = (task: DatedItem) => ({ id: task.id, title: task.title, done: task.done === true, due: task.rule ?? null });

const aheadLead = <RepeatIcon aria-hidden className="size-row-lead text-muted-foreground" />;

interface Counts {
  open: number;
  overdue: number;
  done: number;
}

function countOf(items: readonly DatedItem[], today: string, pending: ReadonlyMap<string, boolean>): Counts {
  const isDone = (item: DatedItem) => item.ahead !== true && (pending.get(taskTickKey(item.id)) ?? item.done === true);
  const open = items.filter((item) => !isDone(item));
  return { open: open.length, overdue: open.filter((item) => overdueOn(item, today)).length, done: items.length - open.length };
}

function countLabel(tasks: Counts, others: Counts) {
  const open = [tasks.open > 0 && copy.calendar.openTasks(tasks.open, tasks.overdue), others.open > 0 && copy.calendar.allDayItems(others.open)];
  const done = [tasks.done > 0 && copy.calendar.doneTasks(tasks.done), others.done > 0 && copy.calendar.allDayDone(others.done)];
  return (tasks.open + others.open > 0 ? open : done).filter(Boolean).join(", ");
}

interface DayCountProps {
  day: string;
  tasks: readonly DatedItem[];
  others: readonly DatedItem[];
  extra?: number;
  today: string;
  onOpen: (day: string, opener: HTMLElement) => void;
}

export function useCounts(items: readonly DatedItem[], today: string): Counts {
  return countOf(items, today, usePendingTicks());
}

export function useDayCounts(tasks: readonly DatedItem[], others: readonly DatedItem[], today: string, extra = 0) {
  const taskCount = useCounts(tasks, today);
  const rawOther = useCounts(others, today);
  const otherCount = extra > 0 ? { ...rawOther, open: rawOther.open + extra } : rawOther;
  return { tasks: taskCount, others: otherCount, label: countLabel(taskCount, otherCount) };
}

export function DayCount({ day, tasks, others, extra = 0, today, onOpen }: DayCountProps) {
  const { tasks: taskCount, others: otherCount, label } = useDayCounts(tasks, others, today, extra);
  const open = taskCount.open + otherCount.open;
  const done = taskCount.done + otherCount.done;
  if (open + done === 0) return null;
  const tone = taskCount.overdue > 0 ? "overdue" : open > 0 ? "open" : "done";
  return (
    <button
      type="button"
      data-slot="calendar-day-count"
      data-day={day}
      data-tone={tone}
      aria-label={label}
      onClick={(event) => onOpen(day, event.currentTarget)}
      className={cn(
        "relative flex h-chip w-full shrink-0 items-center justify-center gap-calendar-chips rounded-full text-calendar-chip tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring",
        tone === "done" ? "text-faint" : "bg-muted",
        tone === "overdue" && "text-overdue",
      )}
    >
      {open === 0 && <CheckIcon aria-hidden className="size-icon shrink-0" />}
      {open > 0 ? open : done}
    </button>
  );
}

export function tasksLabel({ open, overdue, done }: Counts) {
  return open > 0 ? copy.calendar.openTasks(open, overdue) : copy.calendar.doneTasks(done);
}

interface HeadTasksProps {
  day: string;
  tasks: readonly DatedItem[];
  today: string;
  onOpen: (day: string, opener: HTMLElement) => void;
}

export function HeadTasks({ day, tasks, today, onOpen }: HeadTasksProps) {
  const counts = useCounts(tasks, today);
  const { open, overdue, done } = counts;
  if (open + done === 0) return null;
  const shown = open > 0 ? open : done;
  return (
    <button
      type="button"
      data-slot="calendar-head-tasks"
      data-day={day}
      aria-label={tasksLabel(counts)}
      onClick={(event) => onOpen(day, event.currentTarget)}
      className={cn(
        "relative ms-auto flex h-chip shrink-0 items-center gap-inline rounded-full px-chip-x text-calendar-task tabular-nums outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
        open > 0 ? "bg-muted" : "text-faint hover:bg-row-hover",
        overdue > 0 && "text-overdue",
      )}
    >
      {open === 0 && <CheckIcon aria-hidden data-wide="" className="size-icon shrink-0" />}
      <span aria-hidden>
        {shown}
        <span data-wide=""> {shown === 1 ? taskType.labels.title.one : taskType.labels.title.many}</span>
      </span>
      <ChevronRightIcon aria-hidden data-wide="" className="size-icon shrink-0 text-faint" />
    </button>
  );
}

function whenOf(item: DatedItem, today: string, timeZone: string): { text: string; tone: WhenTone } {
  const tone = item.done ? "done" : overdueOn(item, today) ? "overdue" : "due";
  if (item.at === null) return { text: "", tone };
  return { text: item.end === null ? formatClock(item.at, timeZone) : formatClockRange(item.at, item.end, timeZone), tone };
}

export function Trailing({ task, today, timeZone }: { task: DatedItem; today: string; timeZone: string }) {
  const { text, tone } = whenOf(task, today, timeZone);
  const timed = text !== "" || task.rule !== undefined;
  const { linked } = task;
  if (!timed && !linked) return null;
  return (
    <span className="flex min-w-0 flex-1 items-center justify-end gap-inline">
      {linked && (
        <span data-slot="task-linked" title={copy.calendar.linked(linked.title, linked.more)} className="flex min-w-0 flex-1 gap-inline text-faint">
          <span className="flex min-w-0 flex-1 justify-end contain-inline-size">
            <span className="truncate">{linked.title}</span>
          </span>
          {linked.more > 0 && <span className="shrink-0">{copy.calendar.linkedMore(linked.more)}</span>}
        </span>
      )}
      {timed && (
        <span className="shrink-0">
          <RowWhen tone={tone} rule={task.rule}>
            {text}
          </RowWhen>
        </span>
      )}
    </span>
  );
}

interface TaskRowProps {
  task: DatedItem;
  today: string;
  timeZone: string;
  compact?: boolean;
  ref?: Ref<HTMLLIElement>;
  item?: ComponentProps<typeof LinkedRecordRow>["item"];
}

export function TaskRow({ task, today, timeZone, compact = false, ref, item }: TaskRowProps) {
  const tickable = tickableOf(task);
  const { done } = useShownDone(tickable);
  const ahead = task.ahead === true;
  return (
    <LinkedRecordRow
      type={taskType}
      id={task.id}
      title={task.title}
      avatar={false}
      done={!ahead && done}
      overdue={overdueOn(task, today)}
      lead={ahead ? aheadLead : <TaskTick task={tickable} />}
      trailing={<Trailing task={task} today={today} timeZone={timeZone} />}
      inCard
      ruled={false}
      compact={compact}
      ref={ref}
      item={item}
    />
  );
}

const taskKey = (task: DatedItem) => `${task.id}:${task.field}`;

export function DayTaskRows({ tasks, today, timeZone, compact = false }: { tasks: readonly DatedItem[]; today: string; timeZone: string; compact?: boolean }) {
  const shown = useSteadyOrder(tasks, taskKey);
  if (shown.length === 0) return null;
  return (
    <ul className="flex flex-col">
      {shown.map((task) => (
        <TaskRow key={taskKey(task)} task={task} today={today} timeZone={timeZone} compact={compact} />
      ))}
    </ul>
  );
}

function RowsGroup({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-label">
      <h3 id={id} data-slot="day-group" className="truncate px-card text-field-label text-faint">
        {label}
      </h3>
      {children}
    </section>
  );
}

export interface DayAddAction {
  label: string;
  to: string;
  search?: Record<string, string>;
}

interface DayTasksSurfaceProps {
  opened: OpenDay;
  title: string;
  tasks: readonly DatedItem[];
  others: readonly DayGroup[];
  external?: readonly ExternalCalendarEvent[] | undefined;
  onGrid: boolean;
  adds: boolean;
  addAction?: DayAddAction | undefined;
  emptyText?: string | undefined;
  today: string;
  timeZone: string;
  onOpenExternal?: ((event: ExternalCalendarEvent, opener: HTMLElement) => void) | undefined;
  onOpenChange: (open: boolean) => void;
}

const noExternalEvents: readonly ExternalCalendarEvent[] = [];

export function DayTasksSurface({
  opened,
  title,
  tasks,
  others,
  external = noExternalEvents,
  onGrid,
  adds,
  addAction,
  emptyText,
  today,
  timeZone,
  onOpenExternal,
  onOpenChange,
}: DayTasksSurfaceProps) {
  const emptyMessage = emptyText ?? copy.lists.empty.none(taskType.labels.title.many);
  const nothing = tasks.length === 0 && others.length === 0 && external.length === 0 && !onGrid;
  const hasSections = others.length > 0 || external.length > 0;
  const rows = (
    <>
      {adds && (
        <div data-picker-start={opened.adding ? "" : undefined} className="contents">
          <AddTaskRow values={dayValues(opened.day)} inCard ruled={false} empty={nothing ? <p className={cn(pickerNote, "px-card")}>{emptyMessage}</p> : undefined} />
        </div>
      )}
      <DayTaskRows tasks={tasks} today={today} timeZone={timeZone} />
    </>
  );
  return (
    <PickerSurface open={opened.open} onOpenChange={onOpenChange} anchor={opened.anchor} title={title} slot="day-tasks" className="w-picker-menu-max">
      {(inSheet) => (
        <MenuScroller className={cn(bleedVar, "-mx-(--bleed)", inSheet && "[--spacing-card:var(--spacing-dialog-x)]")}>
          {opened.adding && !inSheet && <h2 className="truncate px-card pt-picker-item-y font-heading text-body text-foreground">{title}</h2>}
          {!adds && addAction && (
            <div className="px-picker-item-x">
              <Link to={addAction.to} search={addAction.search} onClick={() => onOpenChange(false)} className={menuRow(inSheet)}>
                <MenuRowIcon icon={PlusIcon} />
                <span className="min-w-0 flex-1 truncate">{addAction.label}</span>
              </Link>
            </div>
          )}
          {hasSections ? (
            <div className="flex flex-col gap-calendar-panel-gap pt-calendar-panel-gap">
              {(adds || tasks.length > 0) && <RowsGroup label={taskType.labels.title.many}>{rows}</RowsGroup>}
              {others.map((group) => (
                <RowsGroup key={group.key} label={group.label}>
                  <ul className="flex flex-col">
                    {group.items.map((item) => (
                      <OtherRow key={`${item.type}:${item.id}:${item.field}`} item={item} />
                    ))}
                  </ul>
                </RowsGroup>
              ))}
              {external.length > 0 && (
                <RowsGroup label={copy.calendar.calendars}>
                  <ul className="flex flex-col gap-calendar-rows px-card pb-calendar-cell">
                    {external.map((event) => (
                      <li key={event.id}>
                        <button
                          type="button"
                          data-slot="calendar-busy-chip"
                          onClick={(click) => {
                            onOpenChange(false);
                            onOpenExternal?.(event, click.currentTarget);
                          }}
                          className={cn(
                            "flex min-h-calendar-task w-full items-center justify-between gap-inline rounded-item px-calendar-chip-x py-calendar-item-y text-start text-calendar-chip outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            onOpenExternal && "cursor-pointer",
                          )}
                        >
                          <span className="min-w-0 truncate">{event.title}</span>
                          <span className="shrink-0 text-calendar-time text-faint">{event.calendarName}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </RowsGroup>
              )}
            </div>
          ) : !adds && nothing ? (
            <p className={cn(pickerNote, "px-card")}>{emptyMessage}</p>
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
  return <LinkedRecordRow type={type} id={item.id} title={item.title} done={item.done === true} inCard ruled={false} />;
}
