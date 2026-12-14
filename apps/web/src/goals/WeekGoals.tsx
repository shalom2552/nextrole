import { copy, type WeekAsked } from "@nextrole/shared";
import { ArrowUpRightIcon } from "lucide-react";
import { useId } from "react";
import { cn } from "@/lib/utils";
import { IconButton } from "../components/IconButton";
import { LoadError } from "../components/LoadError";
import { plannerGoals, plannerPath } from "../planner/paths";
import { useSettings } from "../settings/api";
import { useGoalWeek } from "./api";
import { GoalCount, type GoalLine, goalLines, HandButton, type HandCount, useHandCount } from "./goal-lines";

const words = copy.goals;

export function WeekGoals({ asked, counts }: { asked: WeekAsked; counts: boolean }) {
  const titleId = useId();
  const settings = useSettings();
  const week = useGoalWeek(asked);
  const counting = useHandCount(asked);
  const lines = settings.data && week.data ? goalLines(settings.data, week.data) : [];
  const live = counts && !week.isPlaceholderData;
  if (lines.length === 0 && !week.isError) return null;
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-label">
      <div className="flex items-center justify-between gap-buttons px-card">
        <h3 id={titleId} className="text-field-label text-faint">
          {words.title}
        </h3>
        <IconButton label={words.open} tooltip={words.openIn} icon={ArrowUpRightIcon} to={plannerPath} search={plannerGoals} />
      </div>
      {lines.length === 0 ? (
        <LoadError inline title={words.loadError} error={week.error} onRetry={() => void week.refetch()} className="px-card" />
      ) : (
        <ul className="mx-card grid grid-cols-[auto_minmax(0,1fr)_auto_auto_auto] overflow-hidden rounded-card border">
          {lines.map((line) => (
            <GoalRow key={line.key} line={line} counting={line.hand && live ? counting : undefined} />
          ))}
        </ul>
      )}
    </section>
  );
}

function GoalRow({ line, counting }: { line: GoalLine; counting: HandCount | undefined }) {
  const count = counting ? counting.shown(line) : line.count;
  return (
    <li data-slot="goal-line" className="col-span-full grid min-h-compact-row grid-cols-subgrid items-center border-b ps-card pe-card last:border-b-0">
      <span className="flex w-avatar justify-center">
        <GoalRing count={count} number={line.number} />
      </span>
      <span className={cn("truncate ps-linked-row pe-inline text-body", !counting && "col-span-2")}>{line.name}</span>
      {counting && (
        <span className="flex pe-inline">
          <HandButton line={line} more={false} counting={counting} />
          <HandButton line={line} more counting={counting} />
        </span>
      )}
      <GoalCount count={count} number={line.number} className="col-span-2 grid grid-cols-subgrid" />
    </li>
  );
}

function GoalRing({ count, number }: { count: number; number: number }) {
  const share = Math.min(1, count / number);
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="size-control-icon -rotate-90">
      <circle cx="8" cy="8" r="6.5" fill="none" strokeWidth="3" className="stroke-muted" />
      {share > 0 && <circle cx="8" cy="8" r="6.5" fill="none" strokeWidth="3" strokeLinecap="round" pathLength="1" strokeDasharray={`${share} 1`} className="stroke-primary" />}
    </svg>
  );
}
