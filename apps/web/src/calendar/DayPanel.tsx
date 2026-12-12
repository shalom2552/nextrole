import { copy, type DatedItem, formatDay, taskType } from "@nextrole/shared";
import { useId } from "react";
import type { Exit } from "../hooks/use-exit";
import { LoadingBlock } from "../components/LoadError";
import { calendarPanelScrollerProps } from "../components/page-scroller";
import { AddTaskRow } from "../tasks/AddTaskRow";
import { DayPanelTasks, dayValues } from "./DayTasks";

export interface DayRead {
  tasks: readonly DatedItem[];
  blocks: number;
}

interface DayPanelProps {
  exit: Exit<true>["props"];
  day: string;
  read: DayRead | null;
  adds: boolean;
  today: string;
  timeZone: string;
}

export function DayPanel({ exit, day, read, adds, today, timeZone }: DayPanelProps) {
  const titleId = useId();
  const tasksId = useId();
  const year = day.slice(0, 4) !== today.slice(0, 4);
  return (
    <aside {...exit} aria-labelledby={titleId} data-slot="calendar-panel" className="flex w-calendar-panel shrink-0 flex-col border-l bg-background [--spacing-card:var(--spacing-calendar-panel-x)]">
      <div {...calendarPanelScrollerProps} className="flex min-h-0 flex-1 flex-col gap-calendar-panel-gap overflow-y-auto overscroll-contain py-calendar-panel-y">
        <div className="flex flex-col px-card">
          <h2 id={titleId} className="truncate text-dialog-title">
            {formatDay(day, { weekday: "long", month: "short", day: "numeric", ...(year && { year: "numeric" }) })}
          </h2>
          {read && <p className="text-caption text-muted-foreground">{copy.calendar.blockCount(read.blocks)}</p>}
        </div>
        {adds && (
          <section aria-labelledby={tasksId} className="flex flex-col gap-label">
            <h3 id={tasksId} className="px-card text-field-label text-faint">
              {taskType.labels.title.many}
            </h3>
            <div className="flex flex-col">
              <AddTaskRow values={dayValues(day)} inCard />
              {read ? <DayPanelTasks tasks={read.tasks} today={today} timeZone={timeZone} /> : <LoadingBlock size="row" className="mx-card my-option-row-y w-auto" />}
            </div>
          </section>
        )}
        {read?.blocks === 0 && <p className="px-card text-help text-muted-foreground">{copy.calendar.addHint}</p>}
      </div>
    </aside>
  );
}
