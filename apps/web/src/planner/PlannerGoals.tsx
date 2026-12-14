import { copy, goalActivities, goalNumberKey, goalOnKey, type GoalWeek, type HandGoal, type SettingKey, type Settings, settingDefinitions, type WeekAsked } from "@nextrole/shared";
import { cn } from "@/lib/utils";
import { Loaded, LoadingBlock } from "../components/LoadError";
import { PanelHead } from "../components/page-parts";
import { RowGroup } from "../components/RowGroup";
import { useGoalWeek } from "../goals/api";
import { GoalBar, GoalCountLine, type GoalLine, type HandCount, shownCount, useHandCount } from "../goals/goal-lines";
import { HandGoalsGroup } from "../goals/HandGoalsGroup";
import { useSettings, useUpdateSettings } from "../settings/api";
import { SettingsRows } from "../settings/SettingsRows";

const words = copy.goals;

const onKeys = goalActivities.map(({ key }) => goalOnKey(key)) as [SettingKey, ...SettingKey[]];

const numbers: Partial<Record<SettingKey, SettingKey>> = Object.fromEntries(goalActivities.map(({ key }) => [goalOnKey(key), goalNumberKey(key)]));

function countedLines(settings: Settings, week: GoalWeek | undefined) {
  if (!week) return {};
  return Object.fromEntries(
    goalActivities
      .filter(({ key }) => settings[goalOnKey(key)])
      .map(({ key, label }) => [goalOnKey(key), <CountLine key={key} line={{ key, name: label, count: week.counts[key], number: settings[goalNumberKey(key)], hand: false }} counting={undefined} />]),
  );
}

export function PlannerGoals({ titleId, asked, inset = "px-card" }: { titleId: string; asked: WeekAsked; inset?: string }) {
  const settings = useSettings();
  const update = useUpdateSettings();
  const week = useGoalWeek(asked);
  const counting = useHandCount(asked);
  const shown = week.isPlaceholderData ? undefined : week.data;
  const handLine = (goal: HandGoal) =>
    goal.on && shown && <CountLine line={{ key: goal.id, name: goal.name, count: shown.hand.find((each) => each.id === goal.id)?.count ?? 0, number: goal.number, hand: true }} counting={counting} />;
  return (
    <>
      <PanelHead id={titleId} title={words.title} caption={words.description} className={inset} />
      <div className={cn("flex flex-col gap-cards", inset)}>
        <Loaded query={settings} title={copy.app.settings.loadError} loading={<LoadingBlock size="card" />}>
          {(values) => (
            <RowGroup>
              <SettingsRows definitions={settingDefinitions} keys={onKeys} beside={numbers} below={countedLines(values, shown)} values={values} onSave={(patch) => update.mutateAsync(patch)} />
            </RowGroup>
          )}
        </Loaded>
        <HandGoalsGroup below={handLine} />
      </div>
    </>
  );
}

function CountLine({ line, counting }: { line: GoalLine; counting: HandCount | undefined }) {
  return (
    <GoalCountLine
      line={line}
      counting={counting}
      lead={
        <div className="min-w-0 flex-1">
          <GoalBar count={shownCount(line, counting)} number={line.number} />
        </div>
      }
    />
  );
}
