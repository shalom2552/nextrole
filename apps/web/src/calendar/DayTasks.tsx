import { copy, type DatedItem, type EntityValues, entityTypeOf, formatClock, formatClockRange, reminderOf, taskDayField, taskType } from "@nextrole/shared";
import { CheckIcon, PlusIcon, RepeatIcon } from "lucide-react";
import { type ComponentProps, type KeyboardEvent, type ReactNode, type Ref, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { usePendingTicks } from "../api/pending-ticks";
import { ErrorText } from "../components/ErrorText";
import { LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { bleedVar, MenuScroller, pickerNote } from "../components/picker/PickerMenu";
import { PickerSurface } from "../components/picker/PickerSurface";
import { useSteadyOrder } from "../components/steady-order";
import type { WhenTone } from "../components/when-tone";
import { placed } from "../entities/fields/controls";
import { LinkedRecordRow, RowWhen } from "../links/LinkedRecordRow";
import { AddTaskRow, PendingTasks, useAddTask } from "../tasks/AddTaskRow";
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
}

export const dayValues = (day: string): EntityValues => ({ [taskDayField.key]: reminderOf({ at: placed(day, null), timed: false }, "never") });

const overdueOn = (item: DatedItem, today: string) => item.allDay === true && item.ahead !== true && item.done !== true && item.day < today;

const tickableOf = (task: DatedItem) => ({ id: task.id, title: task.title, done: task.done === true, due: task.rule ?? null });

const aheadLead = <RepeatIcon aria-hidden className="size-row-lead text-muted-foreground" />;

interface HeadTaskProps {
  task: DatedItem;
  today: string;
  label: string;
  onOpen: (task: DatedItem, opener: HTMLElement) => void;
}

export function HeadTask({ task, today, label, onOpen }: HeadTaskProps) {
  const tickable = tickableOf(task);
  const { done } = useShownDone(tickable);
  const ahead = task.ahead === true;
  return (
    <div data-slot="calendar-task" className="flex min-h-calendar-task min-w-0 items-center gap-calendar-task-gap px-calendar-head-x">
      {ahead ? <RepeatIcon aria-hidden className="size-icon shrink-0 text-muted-foreground" /> : <TaskTick task={tickable} />}
      <button
        type="button"
        data-item-type={task.type}
        data-item-id={task.id}
        aria-label={label}
        title={task.title}
        onClick={(event) => onOpen(task, event.currentTarget)}
        className={cn(
          "relative flex min-w-0 flex-1 items-center self-stretch rounded-item text-start text-calendar-task outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring",
          !ahead && done && "text-faint line-through",
          !done && overdueOn(task, today) && "text-overdue",
        )}
      >
        <span className="truncate">{task.title}</span>
      </button>
    </div>
  );
}

const headLineLook =
  "relative flex min-h-calendar-task max-w-full items-center gap-calendar-task-gap self-start whitespace-nowrap rounded-item px-calendar-head-x text-calendar-task text-faint outline-none hover:bg-row-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring";

export function HeadMore({ day, hidden, onOpen }: { day: string; hidden: number; onOpen: (day: string, opener: HTMLElement) => void }) {
  return (
    <button type="button" data-slot="calendar-more" data-day={day} onClick={(event) => onOpen(day, event.currentTarget)} className={headLineLook}>
      <span className="min-w-0 truncate">{copy.calendar.more(hidden)}</span>
    </button>
  );
}

export function HeadAddTask({ day }: { day: string }) {
  const [adding, setAdding] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const close = (refocus: boolean) => {
    setAdding(false);
    if (refocus) requestAnimationFrame(() => opener.current?.focus());
  };
  if (adding) return <HeadAddBox day={day} onClose={close} />;
  return (
    <button ref={opener} type="button" data-slot="calendar-add-task" aria-label={copy.records.tasks.add} onClick={() => setAdding(true)} className={headLineLook}>
      <PlusIcon aria-hidden className="size-icon shrink-0" />
      <span className="min-w-0 truncate">{taskType.labels.title.one}</span>
    </button>
  );
}

function HeadAddBox({ day, onClose }: { day: string; onClose: (refocus: boolean) => void }) {
  const { error, errorId, input, pending } = useAddTask(dayValues(day));
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    void input.onKeyDown(event);
    if (event.key === "Escape") onClose(true);
  }
  return (
    <div data-slot="calendar-add-task" className="flex flex-col">
      <LineInput
        autoFocus
        {...nativeInput.text}
        {...input}
        onKeyDown={onKeyDown}
        onBlur={() => input.value.trim() === "" && onClose(false)}
        name={inputName(taskType.slug, "add")}
        aria-label={copy.records.tasks.add}
        placeholder={copy.records.tasks.add}
        className="h-calendar-add"
      />
      {error && <ErrorText id={errorId}>{error}</ErrorText>}
      <PendingTasks pending={pending} className="px-calendar-head-x text-calendar-task" />
    </div>
  );
}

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
  today: string;
  onOpen: (day: string, opener: HTMLElement) => void;
}

export function useCounts(items: readonly DatedItem[], today: string): Counts {
  return countOf(items, today, usePendingTicks());
}

export function useDayCounts(tasks: readonly DatedItem[], others: readonly DatedItem[], today: string) {
  const taskCount = useCounts(tasks, today);
  const otherCount = useCounts(others, today);
  return { tasks: taskCount, others: otherCount, label: countLabel(taskCount, otherCount) };
}

export function DayCount({ day, tasks, others, today, onOpen }: DayCountProps) {
  const { tasks: taskCount, others: otherCount, label } = useDayCounts(tasks, others, today);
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

interface DayTasksSurfaceProps {
  opened: OpenDay;
  title: string;
  tasks: readonly DatedItem[];
  others: readonly DayGroup[];
  adds: boolean;
  today: string;
  timeZone: string;
  onOpenChange: (open: boolean) => void;
}

export function DayTasksSurface({ opened, title, tasks, others, adds, today, timeZone, onOpenChange }: DayTasksSurfaceProps) {
  const rows = (
    <>
      {adds && (
        <AddTaskRow
          values={dayValues(opened.day)}
          inCard
          ruled={false}
          empty={tasks.length === 0 && others.length === 0 ? <p className={cn(pickerNote, "px-card")}>{copy.lists.empty.none(taskType.labels.title.many)}</p> : undefined}
        />
      )}
      <DayTaskRows tasks={tasks} today={today} timeZone={timeZone} />
    </>
  );
  return (
    <PickerSurface open={opened.open} onOpenChange={onOpenChange} anchor={opened.anchor} title={title} slot="day-tasks" className="w-picker-menu-max">
      {(inSheet) => (
        <MenuScroller className={cn(bleedVar, "-mx-(--bleed)", inSheet && "[--spacing-card:var(--spacing-dialog-x)]")}>
          {others.length > 0 ? (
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
            </div>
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
