import { copy, type WeekAsked } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { ArrowUpRightIcon, CalendarRangeIcon } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { bothLoaded } from "../api/query-client";
import { CardState } from "../components/EmptyState";
import { IconButton } from "../components/IconButton";
import { Loaded, LoadError, LoadingBlock } from "../components/LoadError";
import { plannerGoals, plannerPath } from "../planner/paths";
import { useSettings } from "../settings/api";
import { useGoalWeek } from "./api";
import { GoalRows, goalLines, useHandCount } from "./goal-lines";

const words = copy.goals;
const box = "overflow-hidden rounded-card border";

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
        <GoalRows lines={lines} counting={live ? counting : undefined} className={`mx-card ${box}`} />
      )}
    </section>
  );
}

export function GoalsThisWeek({ asked }: { asked: WeekAsked }) {
  const settings = useSettings();
  const week = useGoalWeek(asked);
  const counting = useHandCount(asked);
  const empty = copy.dashboard.kinds.goals.empty;
  return (
    <Loaded query={bothLoaded(settings, week)} title={words.loadError} loading={<LoadingBlock size="card" />}>
      {([values, shown]) => {
        const lines = goalLines(values, shown);
        if (lines.length > 0) return <GoalRows lines={lines} counting={week.isPlaceholderData ? undefined : counting} bar className={box} />;
        return (
          <div className={box}>
            <CardState title={empty.title} description={empty.description}>
              <Button asChild variant="outline">
                <Link to={plannerPath} search={plannerGoals}>
                  <CalendarRangeIcon />
                  {copy.dashboard.kinds.goals.planner}
                </Link>
              </Button>
            </CardState>
          </div>
        );
      }}
    </Loaded>
  );
}
