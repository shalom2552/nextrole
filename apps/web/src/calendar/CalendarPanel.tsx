import { copy, type DatedItem, formatDay, formatWeekdayOf, taskType, type WeekStart, weekdayOf, weekOf } from "@nextrole/shared";
import { ArrowUpRightIcon } from "lucide-react";
import { Tabs } from "radix-ui";
import { useId } from "react";
import { IconButton } from "../components/IconButton";
import { LoadingBlock } from "../components/LoadError";
import { DockedPanel, PanelHead } from "../components/page-parts";
import { listPath } from "../entities/paths";
import { WeekGoals } from "../goals/WeekGoals";
import type { Exit } from "../hooks/use-exit";
import { AddTaskRow } from "../tasks/AddTaskRow";
import { dayName } from "./Calendar";
import { DayTab, DayTabList } from "./DayTab";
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

const openWords = copy.dashboard.kinds.tasks;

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
      <AddTaskRow values={dayValues(day)} inCard compact ruled={false} />
      {read ? <DayTaskRows tasks={tasksOf(day)} today={today} timeZone={timeZone} compact /> : <LoadingBlock size="row" className="mx-card my-option-row-y w-auto" />}
    </div>
  );
  return (
    <DockedPanel exit={exit} labelledBy={titleId}>
      <PanelHead id={titleId} title={oneDay ? dayTitle(first) : copy.calendar.weekOf(formatDay(first, { month: "short", day: "numeric" }))} caption={read && copy.calendar.blockCount(read.blocks)} />
      <WeekGoals asked={{ day: first, timeZone, weekStart }} counts={thisWeek} />
      {adds && (
        <section aria-labelledby={tasksId} className="flex flex-col gap-label">
          <div className="flex items-center justify-between gap-buttons px-card">
            <h3 id={tasksId} className="text-field-label text-faint">
              {taskType.labels.title.many}
            </h3>
            <IconButton label={openWords.open(taskType.labels.title.many)} tooltip={openWords.openIn(taskType.labels.title.many)} icon={ArrowUpRightIcon} to={listPath(taskType)} />
          </div>
          {oneDay ? (
            <div className="mx-card overflow-hidden rounded-card border">{body(first)}</div>
          ) : (
            <Tabs.Root value={picked} onValueChange={onPick} className="mx-card overflow-hidden rounded-card border">
              <DayTabList days={days} value={picked} aria-labelledby={tasksId}>
                {days.map((day) => (
                  <DayTasksTab key={day} day={day} name={dayName(day, today)} tasks={read ? tasksOf(day) : null} today={today} />
                ))}
              </DayTabList>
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
    </DockedPanel>
  );
}

function DayTasksTab({ day, name, tasks, today }: { day: string; name: string; tasks: readonly DatedItem[] | null; today: string }) {
  const counts = useCounts(tasks ?? noTasks, today);
  const label = [name, tasks && counts.open > 0 && tasksLabel(counts)].filter(Boolean).join(copy.calendar.countJoin);
  return (
    <DayTab
      value={day}
      label={label}
      weekday={formatWeekdayOf(weekdayOf(day), "narrow")}
      face={formatDay(day, { day: "numeric" })}
      today={day === today}
      count={counts.open > 0 ? String(counts.open) : ""}
      alert={counts.overdue > 0}
    />
  );
}
