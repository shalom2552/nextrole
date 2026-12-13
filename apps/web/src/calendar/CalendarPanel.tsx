import { copy, type DatedItem, formatDay, taskType } from "@nextrole/shared";
import { type ReactNode, useId, useState } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import { FoldButton } from "../components/FoldButton";
import { LoadingBlock } from "../components/LoadError";
import { calendarPanelScrollerProps } from "../components/page-scroller";
import type { Exit } from "../hooks/use-exit";
import { AddTaskRow } from "../tasks/AddTaskRow";
import { DayTaskRows, dayValues, useCounts } from "./DayTasks";

interface PanelRead {
  tasks: ReadonlyMap<string, readonly DatedItem[]>;
  blocks: number;
}

interface CalendarPanelProps {
  exit: Exit<true>["props"];
  days: readonly string[];
  read: PanelRead | null;
  adds: boolean;
  today: string;
  timeZone: string;
}

const noTasks: readonly DatedItem[] = [];

export function CalendarPanel({ exit, days, read, adds, today, timeZone }: CalendarPanelProps) {
  const titleId = useId();
  const tasksId = useId();
  const first = days[0] ?? today;
  const oneDay = days.length === 1;
  const lead = days.includes(today) ? today : first;
  const dayTitle = (day: string) => formatDay(day, { weekday: "long", month: "short", day: "numeric", ...(day.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }) });
  const tasksOf = (day: string) => read?.tasks.get(day) ?? noTasks;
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
        {adds && (
          <section aria-labelledby={tasksId} className="flex flex-col gap-label">
            <h3 id={tasksId} className="px-card text-field-label text-faint">
              {taskType.labels.title.many}
            </h3>
            {oneDay
              ? body(first)
              : [lead, ...days.filter((day) => day !== lead)].map((day) => (
                  <PanelDay key={day} label={dayTitle(day)} tasks={read ? tasksOf(day) : null} today={today} open={day === lead} current={day === today}>
                    {body(day)}
                  </PanelDay>
                ))}
          </section>
        )}
        {read?.blocks === 0 && <p className="px-card text-help text-muted-foreground">{copy.calendar.addHint}</p>}
      </div>
    </aside>
  );
}

interface PanelDayProps {
  label: string;
  tasks: readonly DatedItem[] | null;
  today: string;
  open: boolean;
  current: boolean;
  children: ReactNode;
}

function PanelDay({ label, tasks, today, open: opensOpen, current, children }: PanelDayProps) {
  const [open, setOpen] = useState(opensOpen);
  const counts = useCounts(tasks ?? noTasks, today);
  const contentId = useId();
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="flex flex-col">
      <h4 className="px-card">
        <CollapsibleTrigger asChild>
          <FoldButton open={open} controls={contentId} className={cn("text-row-title", current ? "text-foreground" : "text-muted-foreground")}>
            {label}
            {counts.open > 0 && <span className="text-count text-faint">{counts.open}</span>}
          </FoldButton>
        </CollapsibleTrigger>
      </h4>
      <CollapsibleContent id={contentId}>{children}</CollapsibleContent>
    </Collapsible>
  );
}
