import { copy, goalActivities, goalNumberKey, goalOnKey, type SettingKey, settingDefinitions } from "@nextrole/shared";
import { cn } from "@/lib/utils";
import { Loaded, LoadingBlock } from "../components/LoadError";
import { PanelHead } from "../components/page-parts";
import { RowGroup } from "../components/RowGroup";
import { HandGoalsGroup } from "../goals/HandGoalsGroup";
import { useSettings, useUpdateSettings } from "../settings/api";
import { SettingsRows } from "../settings/SettingsRows";

const words = copy.goals;

const onKeys = goalActivities.map(({ key }) => goalOnKey(key)) as [SettingKey, ...SettingKey[]];

const weekKeys: readonly SettingKey[] = ["weekStart", "calendarFrom", "calendarTo"];

const numbers: Partial<Record<SettingKey, SettingKey>> = Object.fromEntries(goalActivities.map(({ key }) => [goalOnKey(key), goalNumberKey(key)]));

export type PlannerSide = "goals" | "week" | "both";

export function PlannerGoals({ titleId, shows, inset = "px-card" }: { titleId: string; shows: PlannerSide; inset?: string }) {
  const settings = useSettings();
  const update = useUpdateSettings();
  const save = (patch: Parameters<typeof update.mutateAsync>[0]) => update.mutateAsync(patch);
  return (
    <>
      {shows !== "week" && <PanelHead id={titleId} title={words.title} caption={words.description} className={inset} />}
      <div className={cn("flex flex-col gap-cards", inset)}>
        {shows !== "week" && (
          <>
            <Loaded query={settings} title={copy.app.settings.loadError} loading={<LoadingBlock size="card" />}>
              {(values) => (
                <RowGroup>
                  <SettingsRows definitions={settingDefinitions} keys={onKeys} beside={numbers} values={values} onSave={save} />
                </RowGroup>
              )}
            </Loaded>
            <HandGoalsGroup />
          </>
        )}
        {shows !== "goals" && settings.data && (
          <RowGroup title={copy.planner.week}>
            <SettingsRows definitions={settingDefinitions} keys={weekKeys} values={settings.data} bare onSave={save} />
          </RowGroup>
        )}
      </div>
    </>
  );
}
