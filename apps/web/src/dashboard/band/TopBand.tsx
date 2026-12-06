import { type Band, copy, formatLocal, localDate, stagesList } from "@nextrole/shared";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useStageCounts } from "../../applications/stage-counts-api";
import { useCommands } from "../../commands/context";
import { useRunCommand } from "../../commands/run";
import { TileName, Tiles } from "../../components/Tiles";
import { useMinuteClock } from "../../hooks/use-minute-clock";
import { useToday } from "../../hooks/use-today";
import { useWaitingRows } from "../../interactions/api";
import { useReminders } from "../../notes/api";
import { useOptionList } from "../../option-lists/api";
import { useProfile } from "../../profile/api";
import { activeCount, dueCount, firstName, greetingPart } from "./band-counts";

const words = copy.dashboard.band;

const newCommandIds = ["new:interactions", "new:applications", "new:reminder"];

export function TopBand({ band, editing }: { band: Band; editing: boolean }) {
  if (band.show === "hidden") return null;
  return (
    <section
      aria-label={words.label}
      inert={editing}
      data-slot="top-band"
      className={cn("flex flex-col gap-card inert:opacity-inert", band.look === "card" && "rounded-card border bg-card p-card")}
    >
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
  return { due: dueCount(reminders, today, waiting.states.followUpDue.total), waiting: waiting.states.waitingOnMe.total, quiet: waiting.states.quiet.total };
}

function Greeting() {
  const today = useToday();
  const now = useMinuteClock();
  const name = firstName(useProfile().data?.fullName);
  const counts = useDue();
  const summary = counts && [counts.due !== "0" && words.due(counts.due), counts.waiting > 0 && words.waiting(counts.waiting)].filter((part) => part !== false);
  return (
    <div className="flex min-w-0 flex-col gap-label">
      <p className="text-body text-muted-foreground">{formatLocal(localDate(today), { weekday: "long", month: "long", day: "numeric" })}</p>
      <h2 className="truncate text-record-title">{words.greeting(greetingPart(now.getHours()), name)}</h2>
      {counts !== null && <p className="min-h-lh text-body">{summary && (summary.length > 0 ? summary.join(" · ") : words.nothingDue)}</p>}
    </div>
  );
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

function Numbers() {
  const counts = useDue();
  const stageRead = useStageCounts();
  const stagesRead = useOptionList(stagesList);
  const stageCounts = stageRead.data;
  const stages = stagesRead.data;
  const active = stageCounts && stages ? activeCount(stages, stageCounts.counts) : failed(stageRead, stagesRead);
  const tiles = [
    { key: "due", label: words.numbers.due, value: counts === null ? null : counts?.due },
    { key: "waiting", label: words.numbers.waitingOnMe, value: counts === null ? null : counts?.waiting },
    { key: "active", label: words.numbers.active, value: active },
    { key: "quiet", label: words.numbers.quiet, value: counts === null ? null : counts?.quiet },
  ];
  return (
    <div className="overflow-hidden rounded-card border">
      <Tiles equal items={tiles}>
        {({ key, label, value }, span) => (
          <li key={key} style={span} className="col-span-(--tile-span) flex min-w-0 flex-col-reverse gap-label px-tile-x py-card shadow-tile-rule">
            <TileName name={label} className="text-field-label text-muted-foreground" />
            <span className="flex h-lh items-center text-tile-count tabular-nums">{value === undefined ? <Skeleton className="h-inbox-skeleton-title w-dot" /> : (value ?? words.noCount)}</span>
          </li>
        )}
      </Tiles>
    </div>
  );
}
