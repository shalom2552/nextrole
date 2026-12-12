import { copy, type DatedItem, type EntityValues, entityTypeOf, formatClock, formatClockRange, type Reminder, reminderOf, taskDayField, taskType } from "@nextrole/shared";
import { CheckIcon, PlusIcon, RepeatIcon } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { usePendingTicks } from "../api/pending-ticks";
import { ErrorText } from "../components/ErrorText";
import { GroupBand } from "../components/GroupBand";
import { LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { bleedVar, MenuScroller, pickerNote } from "../components/picker/PickerMenu";
import { PickerSurface } from "../components/picker/PickerSurface";
import { useSteadyOrder } from "../components/steady-order";
import type { WhenTone } from "../components/when-tone";
import { placed } from "../entities/fields/controls";
import { LinkedRecordRow, RowWhen } from "../links/LinkedRecordRow";
import { AddTaskRow, useAddTask } from "../tasks/AddTaskRow";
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
}

export const dayValues = (day: string): EntityValues => ({ [taskDayField.key]: reminderOf({ at: placed(day, null), timed: false }, "never") });

export const overdueOn = (item: DatedItem, today: string) => item.allDay === true && item.ahead !== true && item.done !== true && item.day < today;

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
          "min-w-0 flex-1 self-stretch truncate rounded-item text-start text-calendar-task outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring max-md:text-clip",
          !ahead && done && "text-faint line-through",
          !done && overdueOn(task, today) && "text-overdue",
        )}
      >
        {task.title}
      </button>
    </div>
  );
}

const headLineLook =
  "flex min-h-calendar-task items-center gap-calendar-task-gap self-start rounded-item px-calendar-head-x text-calendar-task text-faint outline-none hover:bg-row-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring";

export function HeadMore({ day, hidden, onOpen }: { day: string; hidden: number; onOpen: (day: string, opener: HTMLElement) => void }) {
  return (
    <button type="button" data-slot="calendar-more" data-day={day} onClick={(event) => onOpen(day, event.currentTarget)} className={headLineLook}>
      {copy.calendar.more(hidden)}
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
      {taskType.labels.title.one}
    </button>
  );
}

function HeadAddBox({ day, onClose }: { day: string; onClose: (refocus: boolean) => void }) {
  const { error, errorId, input } = useAddTask(dayValues(day));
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

export function DayCount({ day, tasks, others, today, onOpen }: DayCountProps) {
  const pending = usePendingTicks();
  const taskCount = countOf(tasks, today, pending);
  const otherCount = countOf(others, today, pending);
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
      aria-label={countLabel(taskCount, otherCount)}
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

export function whenOf(item: DatedItem, today: string, timeZone: string): { text: string; tone: WhenTone } {
  const tone = item.done ? "done" : overdueOn(item, today) ? "overdue" : "due";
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

function TaskRow({ task, trailing }: { task: ShownTask; trailing?: ReactNode }) {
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
  sticky?: boolean;
  children: ReactNode;
}

export function RowsGroup({ label, name, sticky = false, children }: RowsGroupProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col">
      <GroupBand data-slot="day-group" className={cn("px-card", sticky && "sticky top-0 z-10")}>
        <h3 id={id} aria-label={name} className="flex min-w-0 items-center gap-group-gap text-group">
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
      {adds && tasks.length === 0 && others.length === 0 && <p className={cn(pickerNote, "px-card")}>{copy.lists.empty.none(taskType.labels.title.many)}</p>}
      {adds && <AddTaskRow values={dayValues(opened.day)} inCard />}
      <DayTaskRows tasks={tasks} today={today} timeZone={timeZone} />
    </>
  );
  return (
    <PickerSurface open={opened.open} onOpenChange={onOpenChange} anchor={opened.anchor} title={title} slot="day-tasks" className="w-picker-menu-max">
      {(inSheet) => (
        <MenuScroller className={cn(bleedVar, "-mx-(--bleed)", inSheet && "[--spacing-card:var(--spacing-dialog-x)]")}>
          {others.length > 0 ? (
            <>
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
