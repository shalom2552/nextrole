import { copy, daysAfter, formatDay, goalActivities, goalNumberKey, goalOnKey, type GoalWeek, noteType, type Settings, type WeekAsked } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { MinusIcon, NotebookPenIcon, PlusIcon, SettingsIcon, TargetIcon } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { bothLoaded } from "../../api/query-client";
import { browserTimeZone } from "../../api/client";
import { IconButton } from "../../components/IconButton";
import { Loaded } from "../../components/LoadError";
import { SegmentedControl, segmentedFill } from "../../components/SegmentedControl";
import { newPath } from "../../entities/paths";
import { type GoalPress, useGoalPress, useGoalWeek } from "../../goals/api";
import { useToday } from "../../hooks/use-today";
import { useSettings } from "../../settings/api";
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

interface GoalLine {
  key: string;
  name: string;
  count: number;
  number: number;
  hand: boolean;
}

function goalLines(settings: Settings, week: GoalWeek): GoalLine[] {
  const counted = goalActivities
    .filter(({ key }) => settings[goalOnKey(key)])
    .map(({ key, label }) => ({ key, name: label, count: week.counts[key], number: settings[goalNumberKey(key)], hand: false }));
  const hand = week.hand.filter((goal) => goal.on).map((goal) => ({ key: goal.id, name: goal.name, count: goal.count, number: goal.number, hand: true }));
  return [...counted, ...hand];
}

function useHandCount(asked: WeekAsked) {
  const press = useGoalPress();
  const presses = useRef(0);
  const [pending, setPending] = useState<Readonly<Record<string, number>>>({});
  const shift = (id: string, by: number) => setPending((was) => ({ ...was, [id]: (was[id] ?? 0) + by }));
  return {
    pending: (id: string) => pending[id] ?? 0,
    press(id: string, more: boolean) {
      const by = more ? 1 : -1;
      presses.current += 1;
      const sent: GoalPress = { id, more, asked, press: presses.current };
      shift(id, by);
      void press.mutateAsync(sent).then(
        () => shift(id, -by),
        () => shift(id, -by),
      );
    },
  };
}

function GoalRow({ line, counting }: { line: GoalLine; counting?: ReturnType<typeof useHandCount> }) {
  const count = Math.max(0, line.count + (counting?.pending(line.key) ?? 0));
  const share = Math.min(1, count / line.number);
  return (
    <li data-slot="goal-row" className="flex flex-col gap-label border-b px-card py-linked-row-y last:border-b-0">
      <div className="flex min-h-control items-center gap-x-icon-label">
        <span className="min-w-0 flex-1 truncate text-body">{line.name}</span>
        {counting && <IconButton label={words.fewer(line.name)} tooltip={words.fewer(line.name)} icon={MinusIcon} size="icon" disabled={count === 0} onClick={() => counting.press(line.key, false)} />}
        <span className="shrink-0 text-body tabular-nums">
          <span className="sr-only">{words.of(count, line.number)}</span>
          <span aria-hidden className="text-row-title">
            {count}
          </span>
          <span aria-hidden className="text-faint">
            {" "}
            / {line.number}
          </span>
        </span>
        {counting && <IconButton label={words.more(line.name)} tooltip={words.more(line.name)} icon={PlusIcon} size="icon" onClick={() => counting.press(line.key, true)} />}
      </div>
      <div aria-hidden className="h-goal-bar overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${share * 100}%` }} />
      </div>
    </li>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-h-control items-center gap-x-icon-label border-b px-card py-linked-row-y">
      <dt className="min-w-0 flex-1 truncate text-body text-muted-foreground">{label}</dt>
      <dd className="shrink-0 text-body tabular-nums">{value}</dd>
    </div>
  );
}

function LastWeekFacts({ week }: { week: GoalWeek }) {
  const review = words.reviewTitle(formatDay(week.from, { month: "short", day: "numeric" }));
  return (
    <>
      <dl className="flex flex-col border-t">
        <Fact label={words.replies} value={String(week.repliesReceived)} />
        <Fact label={words.tasksDone} value={week.tasks.total === 0 ? words.noneDue : words.of(week.tasks.done, week.tasks.total)} />
      </dl>
      <div className="px-card py-linked-row-y">
        <Button asChild variant="outline" className="max-md:w-full">
          <Link to={newPath(noteType)} search={{ title: review }}>
            <NotebookPenIcon />
            {words.review}
          </Link>
        </Button>
      </div>
    </>
  );
}

function GoalsBody() {
  const [week, setWeek] = useState<Week>("this");
  const today = useToday();
  const settings = useSettings();
  const weekStart = settings.data?.weekStart;
  const timeZone = browserTimeZone();
  const thisWeek: WeekAsked = { day: today, timeZone, weekStart: weekStart ?? "monday" };
  const asked = week === "this" ? thisWeek : { ...thisWeek, day: daysAfter(today, -7) };
  const answer = useGoalWeek(asked);
  const counting = useHandCount(thisWeek);
  return (
    <div className="flex flex-col">
      <div className="px-card pt-linked-row-y">
        <SegmentedControl label={words.week} options={weeks} value={week} onChange={setWeek} className={segmentedFill} />
      </div>
      <Loaded query={bothLoaded(settings, answer)} title={words.loadError} loading={<WidgetLoading show={3} />}>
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
            <>
              <ul className="flex flex-col">
                {lines.map((line) => (
                  <GoalRow key={line.key} line={line} counting={line.hand && week === "this" ? counting : undefined} />
                ))}
              </ul>
              {week === "last" && <LastWeekFacts week={shown} />}
            </>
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
