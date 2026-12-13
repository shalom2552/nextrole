import { copy, daysAfter, type WeekAsked } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { SettingsIcon, TargetIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { bothLoaded } from "../../api/query-client";
import { browserTimeZone } from "../../api/client";
import { Loaded } from "../../components/LoadError";
import { SegmentedControl, segmentedFill } from "../../components/SegmentedControl";
import { useGoalWeek } from "../../goals/api";
import { GoalBar, GoalCount, type GoalLine, goalLines, HandButton, type HandCount, useHandCount } from "../../goals/goal-lines";
import { useToday } from "../../hooks/use-today";
import { useSettings, useWeekStart } from "../../settings/api";
import { settingsSections } from "../../settings/layout";
import { settingsSectionPath } from "../../settings/paths";
import { defineWidgetKind } from "../kind";
import { OpenButton } from "../OpenButton";
import { WidgetEmpty } from "../WidgetEmpty";
import { WidgetLoading } from "../WidgetLoading";

const words = copy.dashboard.kinds.goals;

const settingsPath = settingsSectionPath(settingsSections.goals);

type Week = "this" | "last";

const weeks = [
  { value: "this", label: words.thisWeek },
  { value: "last", label: words.lastWeek },
] as const;

function GoalRow({ line, counting }: { line: GoalLine; counting: HandCount | undefined }) {
  const count = counting ? counting.shown(line) : line.count;
  return (
    <li data-slot="goal-row" className="flex flex-col gap-label border-b px-card py-linked-row-y last:border-b-0">
      <div className="flex min-h-control items-center gap-x-icon-label">
        <span className="min-w-0 flex-1 truncate text-body">{line.name}</span>
        {counting && <HandButton line={line} more={false} counting={counting} size="icon" />}
        <GoalCount count={count} number={line.number} />
        {counting && <HandButton line={line} more counting={counting} size="icon" />}
      </div>
      <GoalBar count={count} number={line.number} />
    </li>
  );
}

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
                  <Link to={settingsPath}>
                    <SettingsIcon />
                    {words.settings}
                  </Link>
                </Button>
              </WidgetEmpty>
            );
          return (
            <ul className="flex flex-col">
              {lines.map((line) => (
                <GoalRow key={line.key} line={line} counting={line.hand && week === "this" && !answer.isPlaceholderData ? counting : undefined} />
              ))}
            </ul>
          );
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
  Action: ({ title }) => <OpenButton title={title} words={words} to={settingsPath} where={words.settings} />,
  Body: GoalsBody,
});
