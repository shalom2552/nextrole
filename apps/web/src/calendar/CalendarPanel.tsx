import { copy, type DatedItem, formatDay, formatWeekdayOf, taskType, type WeekStart, weekdayOf, weekOf } from "@nextrole/shared";
import { Tabs } from "radix-ui";
import { useId } from "react";
import { cn } from "@/lib/utils";
import { LoadingBlock } from "../components/LoadError";
import { calendarPanelScrollerProps } from "../components/page-scroller";
import { WeekGoals } from "../goals/WeekGoals";
import type { Exit } from "../hooks/use-exit";
import { AddTaskRow } from "../tasks/AddTaskRow";
import { dayName } from "./Calendar";
import { DayTaskRows, dayValues, tasksLabel, useCounts } from "./DayTasks";

interface PanelRead {
  tasks: ReadonlyMap<string, readonly DatedItem[]>;
  blocks: number;
}

interface CalendarPanelProps {
  exit: Exit<true>["props"];
  days: readonly string[];
  picked: string;
  onPick: (day: string) => void;
  read: PanelRead | null;
  adds: boolean;
  today: string;
  timeZone: string;
  weekStart: WeekStart;
}

const noTasks: readonly DatedItem[] = [];

export function CalendarPanel({ exit, days, picked, onPick, read, adds, today, timeZone, weekStart }: CalendarPanelProps) {
  const titleId = useId();
  const tasksId = useId();
  const first = days[0] ?? today;
  const oneDay = days.length === 1;
  const dayTitle = (day: string) => formatDay(day, { weekday: "long", month: "short", day: "numeric", ...(day.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }) });
  const tasksOf = (day: string) => read?.tasks.get(day) ?? noTasks;
  const thisWeek = weekOf(first, weekStart).from === weekOf(today, weekStart).from;
  const body = (day: string) => (
    <div className="flex flex-col">
      <AddTaskRow values={dayValues(day)} inCard ruled={false} />
      {read ? <DayTaskRows tasks={tasksOf(day)} today={today} timeZone={timeZone} compact /> : <LoadingBlock size="row" className="mx-card my-option-row-y w-auto" />}
    </div>
  );
  return (
    <aside {...exit} aria-labelledby={titleId} data-slot="calendar-panel" className="flex w-side-panel shrink-0 flex-col border-l bg-background [--spacing-card:var(--spacing-calendar-panel-x)]">
      <div {...calendarPanelScrollerProps} className="flex min-h-0 flex-1 flex-col gap-calendar-panel-gap overflow-y-auto overscroll-contain py-calendar-panel-y">
        <div className="flex flex-col px-card">
          <h2 id={titleId} className="truncate text-dialog-title">
            {oneDay ? dayTitle(first) : copy.calendar.weekOf(formatDay(first, { month: "short", day: "numeric" }))}
          </h2>
          {read && <p className="text-caption text-muted-foreground">{copy.calendar.blockCount(read.blocks)}</p>}
        </div>
        <WeekGoals asked={{ day: first, timeZone, weekStart }} counts={thisWeek} />
        {adds && (
          <section aria-labelledby={tasksId} className="flex flex-col gap-label">
            <h3 id={tasksId} className="px-card text-field-label text-faint">
              {taskType.labels.title.many}
            </h3>
            {oneDay ? (
              <div className="mx-card overflow-hidden rounded-card border">{body(first)}</div>
            ) : (
              <Tabs.Root value={picked} onValueChange={onPick} className="mx-card overflow-hidden rounded-card border">
                <Tabs.List aria-labelledby={tasksId} className="grid grid-cols-7 p-segment">
                  {days.map((day) => (
                    <DayTab key={day} day={day} name={dayName(day, today)} tasks={read ? tasksOf(day) : null} today={today} />
                  ))}
                </Tabs.List>
                {days.map((day) => (
                  <Tabs.Content key={day} value={day} className="border-t outline-none">
                    {body(day)}
                  </Tabs.Content>
                ))}
              </Tabs.Root>
            )}
          </section>
        )}
        {read?.blocks === 0 && <p className="px-card text-help text-muted-foreground">{copy.calendar.addHint}</p>}
      </div>
    </aside>
  );
}

function DayTab({ day, name, tasks, today }: { day: string; name: string; tasks: readonly DatedItem[] | null; today: string }) {
  const counts = useCounts(tasks ?? noTasks, today);
  const label = [name, tasks && counts.open > 0 && tasksLabel(counts)].filter(Boolean).join(copy.calendar.countJoin);
  return (
    <Tabs.Trigger
      value={day}
      aria-label={label}
      className="flex min-w-0 flex-col items-center rounded-item py-segment outline-none hover:bg-row-hover focus-visible:ring-2 focus-visible:ring-ring data-[state=active]:bg-muted"
    >
      <span aria-hidden className="text-calendar-weekday text-faint uppercase">
        {formatWeekdayOf(weekdayOf(day), "narrow")}
      </span>
      <span aria-hidden className={cn("grid size-calendar-today place-items-center rounded-full text-calendar-date", day === today && "bg-primary text-primary-foreground")}>
        {formatDay(day, { day: "numeric" })}
      </span>
      <span aria-hidden className={cn("min-h-lh text-count tabular-nums", counts.overdue > 0 ? "text-overdue" : "text-faint")}>
        {counts.open > 0 ? counts.open : ""}
      </span>
    </Tabs.Trigger>
  );
}
