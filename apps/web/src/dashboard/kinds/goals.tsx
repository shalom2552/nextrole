import { copy, daysAfter, type WeekAsked } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { CalendarRangeIcon, TargetIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { bothLoaded } from "../../api/query-client";
import { browserTimeZone } from "../../api/client";
import { Loaded } from "../../components/LoadError";
import { SegmentedControl, segmentedFill } from "../../components/SegmentedControl";
import { useGoalWeek } from "../../goals/api";
import { GoalRows, goalLines, useHandCount } from "../../goals/goal-lines";
import { useToday } from "../../hooks/use-today";
import { plannerGoals, plannerPath } from "../../planner/paths";
import { useSettings, useWeekStart } from "../../settings/api";
import { defineWidgetKind } from "../kind";
import { OpenButton } from "../OpenButton";
import { WidgetEmpty } from "../WidgetEmpty";
import { WidgetLoading } from "../WidgetLoading";

const words = copy.dashboard.kinds.goals;

type Week = "this" | "last";

const weeks = [
  { value: "this", label: words.thisWeek },
  { value: "last", label: words.lastWeek },
] as const;

function GoalsBody() {
  const [week, setWeek] = useState<Week>("this");
  const today = useToday();
  const settings = useSettings();
  const thisWeek: WeekAsked = { day: today, timeZone: browserTimeZone(), weekStart: useWeekStart() };
  const asked = week === "this" ? thisWeek : { ...thisWeek, day: daysAfter(today, -7) };
  const answer = useGoalWeek(asked);
  const counting = useHandCount(thisWeek);
  return (
    <div className="flex flex-col">
      <div className="px-card pt-linked-row-y">
        <SegmentedControl label={words.week} options={weeks} value={week} onChange={setWeek} className={segmentedFill} />
      </div>
      <Loaded query={bothLoaded(settings, answer)} title={copy.goals.loadError} loading={<WidgetLoading show={3} />}>
        {([values, shown]) => {
          const lines = goalLines(values, shown);
          if (lines.length === 0)
            return (
              <WidgetEmpty title={words.empty.title} description={words.empty.description}>
                <Button asChild variant="outline">
                  <Link to={plannerPath} search={plannerGoals}>
                    <CalendarRangeIcon />
                    {words.planner}
                  </Link>
                </Button>
              </WidgetEmpty>
            );
          return <GoalRows lines={lines} counting={week === "this" && !answer.isPlaceholderData ? counting : undefined} bar />;
        }}
      </Loaded>
    </div>
  );
}

export default defineWidgetKind({
  slug: "goals",
  icon: TargetIcon,
  words,
  width: 1,
  several: false,
  rank: 11,
  options: {},
  Action: ({ title }) => <OpenButton title={title} words={words} to={plannerPath} search={plannerGoals} where={copy.terms.planner.title} />,
  Body: GoalsBody,
});
