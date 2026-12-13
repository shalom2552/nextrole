import { carriedOver, copy, type DatedAnswer, type DatedItem, formatDay, taskType } from "@nextrole/shared";
import { useMemo } from "react";
import type { Exit } from "../hooks/use-exit";
import { cn } from "@/lib/utils";
import { Loaded, LoadingBlock } from "../components/LoadError";
import { calendarPanelScrollerProps } from "../components/page-scroller";
import { pickerNote } from "../components/picker/PickerMenu";
import { AddTaskRow } from "../tasks/AddTaskRow";
import { useUndated, useUndatedTicksForgotten } from "./api";
import { dayName } from "./Calendar";
import { DayTaskRows, dayTasksOf, dayValues, RowsGroup, TaskRows } from "./DayTasks";

interface TasksPanelProps {
  exit: Exit<true>["props"];
  days: readonly string[];
  past: (day: string) => boolean;
  answer: DatedAnswer | undefined;
  today: string;
  timeZone: string;
}

const noTasks: readonly DatedItem[] = [];

const loading = <LoadingBlock size="row" className="mx-card my-option-row-y w-auto" />;

const More = ({ more }: { more: number }) => more > 0 && <p className={cn(pickerNote, "px-card")}>{copy.calendar.more(more)}</p>;

function DayLine({ day, today }: { day: string; today: string }) {
  return (
    <>
      <span className="truncate">{formatDay(day, { weekday: "short", month: "short", day: "numeric" })}</span>
      {day === today && <span className="flex h-chip shrink-0 items-center rounded-chip bg-primary px-chip-x text-count text-primary-foreground">{copy.common.when.today}</span>}
    </>
  );
}

export function TasksPanel({ exit, days, past, answer, today, timeZone }: TasksPanelProps) {
  const tasks = useMemo(() => dayTasksOf(answer, timeZone), [answer, timeZone]);
  const undated = useUndated(true);
  useUndatedTicksForgotten();
  const late = days.includes(today) ? tasks.get(today) : undefined;
  const overdue = late?.tasks.filter(carriedOver) ?? [];
  const rest = late?.rest ?? 0;
  return (
    <aside {...exit} aria-label={copy.calendar.tasksPanel} data-slot="calendar-panel" className="flex w-calendar-panel shrink-0 flex-col border-l bg-background">
      <div {...calendarPanelScrollerProps} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {answer === undefined
          ? loading
          : overdue.length + rest > 0 && (
              <RowsGroup label={copy.calendar.overdue} tone="overdue" sticky>
                <DayTaskRows tasks={overdue} today={today} timeZone={timeZone} />
                <More more={rest} />
              </RowsGroup>
            )}
        {answer !== undefined &&
          days.map((day) => {
            const listed = tasks.get(day)?.tasks.filter((task) => !carriedOver(task)) ?? noTasks;
            const before = past(day);
            if (before && listed.length === 0) return null;
            return (
              <RowsGroup key={day} label={<DayLine day={day} today={today} />} name={dayName(day, today)} sticky>
                <DayTaskRows tasks={listed} today={today} timeZone={timeZone} />
                {!before && <AddTaskRow values={dayValues(day)} inCard />}
              </RowsGroup>
            );
          })}
        <RowsGroup label={copy.calendar.noDate} sticky>
          <Loaded query={undated} title={copy.common.loadError(taskType.labels.title.many)} inline loading={loading}>
            {(cut) => (
              <>
                <TaskRows tasks={cut.items} />
                <More more={cut.total - cut.items.length} />
              </>
            )}
          </Loaded>
          <AddTaskRow inCard />
        </RowsGroup>
      </div>
    </aside>
  );
}
