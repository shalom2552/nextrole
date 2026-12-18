import { type Band, copy, formatClock, formatLocal, localDate, stagesList } from "@nextrole/shared";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { browserTimeZone } from "../../api/client";
import { useStageCounts } from "../../applications/stage-counts-api";
import { useDated } from "../../calendar/api";
import { useCommands } from "../../commands/context";
import { useGoalWeek } from "../../goals/api";
import { useRunCommand } from "../../commands/run";
import { TileName, Tiles } from "../../components/Tiles";
import { useMinuteClock } from "../../hooks/use-minute-clock";
import { useToday } from "../../hooks/use-today";
import { useWaitingRows } from "../../interactions/api";
import { useReminders } from "../../notes/api";
import { useOptionList } from "../../option-lists/api";
import { useProfile } from "../../profile/api";
import { useWeekStart } from "../../settings/api";
import { activeCount, dueCount, firstName, greetingPart, nextToday } from "./band-counts";

const words = copy.dashboard.band;

const newCommandIds = ["new:interactions", "new:applications", "new:reminder"];

export function TopBand({ band, editing }: { band: Band; editing: boolean }) {
  if (band.show === "hidden") return null;
  return (
    <section aria-label={words.label} inert={editing} data-slot="top-band" className={cn("flex flex-col gap-card inert:opacity-inert", band.look === "card" && "rounded-card border bg-card p-card")}>
      <div className="flex flex-col gap-card md:flex-row md:items-start md:justify-between">
        <Greeting />
        {band.show === "buttons" && <NewButtons count={band.buttons} />}
      </div>
      {band.show !== "greeting" && <Numbers />}
    </section>
  );
}

const failed = (...reads: { isError: boolean }[]) => (reads.some((read) => read.isError) ? null : undefined);

function useDue() {
  const today = useToday();
  const waitingRead = useWaitingRows();
  const remindersRead = useReminders();
  const waiting = waitingRead.data;
  const reminders = remindersRead.data;
  if (!waiting || !reminders) return failed(waitingRead, remindersRead);
  return { due: dueCount(reminders, today, waiting.states.followUpDue.total), quiet: waiting.states.quiet.total };
}

function Greeting() {
  const today = useToday();
  const now = useMinuteClock();
  const name = firstName(useProfile().data?.fullName);
  return (
    <div className="flex min-w-0 flex-col gap-label">
      <p className="text-body text-muted-foreground">{formatLocal(localDate(today), { weekday: "long", month: "long", day: "numeric" })}</p>
      <h2 className="truncate text-record-title">{words.greeting(greetingPart(now.getHours()), name)}</h2>
      <NextLine today={today} now={now.getTime()} />
    </div>
  );
}

function NextLine({ today, now }: { today: string; now: number }) {
  const timeZone = browserTimeZone();
  const weekStart = useWeekStart();
  const range = useMemo(() => ({ from: today, to: today, timeZone, weekStart }), [today, timeZone, weekStart]);
  const items = useDated(range).data?.items;
  const next = items && nextToday(items, today, now);
  return next ? <p className="truncate text-body">{words.next(formatClock(next.at, timeZone), next.item.title)}</p> : null;
}

function NewButtons({ count }: { count: Band["buttons"] }) {
  const commands = useCommands();
  const run = useRunCommand();
  const shown = newCommandIds.slice(0, count).flatMap((id) => commands.find((command) => command.id === id) ?? []);
  return (
    <div data-fill-row="" className="flex flex-wrap gap-buttons md:shrink-0 md:justify-end">
      {shown.map(({ id, label, icon: Icon, run: action }, at) => (
        <Button key={id} variant={at === 0 ? "default" : "outline"} onClick={() => action && run(action)}>
          <Icon aria-hidden />
          {label}
        </Button>
      ))}
    </div>
  );
}

function useAppliedThisWeek() {
  const day = useToday();
  const week = useGoalWeek({ day, timeZone: browserTimeZone(), weekStart: useWeekStart() });
  return week.data && !week.isPlaceholderData ? week.data.counts.applied : failed(week);
}

function Numbers() {
  const counts = useDue();
  const applied = useAppliedThisWeek();
  const stageRead = useStageCounts();
  const stagesRead = useOptionList(stagesList);
  const stageCounts = stageRead.data;
  const stages = stagesRead.data;
  const active = stageCounts && stages ? activeCount(stages, stageCounts.counts) : failed(stageRead, stagesRead);
  const tiles = [
    { key: "due", label: words.numbers.due, value: counts === null ? null : counts?.due },
    { key: "active", label: words.numbers.active, value: active },
    { key: "applied", label: words.numbers.applied, value: applied },
    { key: "quiet", label: words.numbers.quiet, value: counts === null ? null : counts?.quiet },
  ];
  return (
    <div className="overflow-hidden rounded-card border">
      <Tiles equal items={tiles}>
        {({ key, label, value }, span) => (
          <li key={key} style={span} className="col-span-(--tile-span) flex min-w-0 flex-col-reverse justify-end gap-label px-tile-x py-card shadow-tile-rule">
            <TileName name={label} className="text-field-label text-muted-foreground" />
            <span className="flex h-lh items-center text-tile-count tabular-nums">{value === undefined ? <Skeleton className="h-inbox-skeleton-title w-dot" /> : (value ?? words.noCount)}</span>
          </li>
        )}
      </Tiles>
    </div>
  );
}
