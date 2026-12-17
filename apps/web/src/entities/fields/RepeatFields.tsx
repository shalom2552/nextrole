import {
  copy,
  dayOfTimes,
  everyMax,
  formatDay,
  formatWeekdayOf,
  monthAfter,
  onItsDays,
  plural,
  type Reminder,
  type Repeat,
  reminderOf,
  repeatLabel,
  repeats,
  sameRule,
  type WeekStart,
  weekDays,
  weekdayOf,
  whenDay,
} from "@nextrole/shared";
import type { RefObject } from "react";
import { browserTimeZone } from "../../api/client";
import { CardField } from "../../components/CardField";
import { SegmentedControl, SegmentedToggles, segmentedFill } from "../../components/SegmentedControl";
import { Stepper } from "../../components/Stepper";
import { useWeekStart } from "../../settings/api";
import { DateControl } from "./controls";

const words = copy.records.notes;

const timesMax = 999;

const firstTimes = 10;

const endsField = { key: "until", label: words.endDay, kind: "date" } as const;

type Ending = keyof typeof words.endings;

const endings = (Object.keys(words.endings) as Ending[]).map((value) => ({ value, label: words.endings[value] }));

interface Draft {
  repeat: Repeat;
  days: readonly number[];
  anchor: number | null;
  every: number;
  ending: Ending;
  until: string;
  times: number;
}

const draftOf = (reminder: Reminder): Draft => ({
  repeat: reminder.repeat,
  days: reminder.days,
  anchor: reminder.anchor,
  every: reminder.every ?? 1,
  ending: reminder.until === undefined ? "never" : "on",
  until: reminder.until ?? monthAfter(whenDay(reminder)),
  times: firstTimes,
});

function ruleOf(reminder: Reminder, draft: Draft, weekStart: WeekStart): Reminder {
  const anchor = draft.repeat === reminder.repeat ? draft.anchor : null;
  const timeZone = browserTimeZone();
  const open = onItsDays(reminderOf(reminder, draft.repeat, { days: draft.days, anchor, every: draft.every }), timeZone, weekStart);
  if (draft.repeat === "never" || draft.ending === "never") return open;
  const day = whenDay(open);
  const until = draft.ending === "on" ? [draft.until, day].sort()[1] : dayOfTimes(open, draft.times, timeZone, weekStart);
  return reminderOf(open, draft.repeat, { ...open, until });
}

const plainDays = (rule: Reminder) => (rule.repeat === "weekly" && rule.days.length === 1 && rule.days[0] === weekdayOf(whenDay(rule)) ? { ...rule, days: [] } : rule);

const sameAsSaved = (a: Reminder, b: Reminder) => sameRule(plainDays(a), plainDays(b));

const chosenDays = (draft: Draft, day: string) => (draft.days.length > 0 ? draft.days : [weekdayOf(day)]);

export const weekdayOptions = (weekStart: WeekStart) =>
  Array.from({ length: weekDays }, (_, at) => (at + (weekStart === "monday" ? 1 : 0)) % weekDays).map((weekday) => ({
    value: String(weekday),
    label: formatWeekdayOf(weekday, "long"),
    short: formatWeekdayOf(weekday, "short"),
  }));

interface RepeatFieldsProps {
  id: string;
  name: string;
  reminder: Reminder;
  property?: boolean;
  instant?: boolean;
  offSwitch?: RefObject<HTMLElement | null>;
  onSave: (next: Reminder) => unknown;
}

export function RepeatFields({ id, name, reminder, property = false, instant = false, offSwitch, onSave }: RepeatFieldsProps) {
  const weekStart = useWeekStart();
  const day = whenDay(reminder);
  const ids = { every: `${id}-every`, unit: `${id}-unit`, ends: `${id}-ends`, times: `${id}-times`, timesUnit: `${id}-times-unit` };

  return (
    <CardField<Reminder, Draft>
      id={id}
      label={words.repeat}
      slot="repeat"
      value={reminder}
      draftOf={draftOf}
      valueFrom={(draft) => ruleOf(reminder, draft, weekStart)}
      same={sameAsSaved}
      trigger={(shown) => ({ text: shown.repeat === "never" ? undefined : repeatLabel(shown), placeholder: repeatLabel(shown) })}
      layout={property ? "property" : "labelled"}
      instant={instant}
      offSwitch={offSwitch}
      onSave={onSave}
    >
      {(draft, edit) => (
        <>
          <div data-picker-start="">
            <SegmentedControl label={words.repeat} className={segmentedFill} options={repeats.values} value={draft.repeat} onChange={(repeat: Repeat) => edit({ repeat })} />
          </div>
          <div
            data-slot="repeat-rule"
            className="@container grid grid-cols-[minmax(var(--spacing-repeat-label),auto)_minmax(0,1fr)] grid-rows-[repeat(3,var(--spacing-control))] auto-rows-[var(--spacing-control)] items-center gap-x-icon-label gap-y-well"
          >
            {draft.repeat === "never" ? (
              <p className="col-span-full row-span-3 text-center text-field-label text-faint">{words.rule.pick}</p>
            ) : (
              <>
                <label htmlFor={ids.every} className="text-field-label text-faint">
                  {words.every}
                </label>
                <div className="flex min-w-0 items-center gap-icon-label">
                  <Stepper
                    id={ids.every}
                    name={`${name}-every`}
                    value={draft.every}
                    max={everyMax}
                    fewer={words.step.fewer(words.rule.units[draft.repeat])}
                    more={words.step.more(words.rule.units[draft.repeat])}
                    describedBy={ids.unit}
                    onChange={(every) => edit({ every })}
                  />
                  <span id={ids.unit} className="truncate text-body">
                    {plural(draft.every, words.rule.units[draft.repeat])}
                  </span>
                </div>
                {draft.repeat === "weekly" ? (
                  <div className="col-span-full min-w-0">
                    <SegmentedToggles
                      label={words.days}
                      options={weekdayOptions(weekStart)}
                      value={chosenDays(draft, day).map(String)}
                      onChange={(days) => {
                        if (days.length > 0) edit({ days: days.map(Number) });
                      }}
                    />
                  </div>
                ) : (
                  <>
                    <span className="text-field-label text-faint">{words.starts}</span>
                    <span className="truncate text-body">{formatDay(day, { weekday: "short", month: "short", day: "numeric" })}</span>
                  </>
                )}
                <span className="text-field-label text-faint">{words.ends}</span>
                <SegmentedControl label={words.ends} className={segmentedFill} options={endings} value={draft.ending} onChange={(ending: Ending) => edit({ ending })} />
                {draft.ending === "on" && (
                  <div className="col-start-2 min-w-0 **:data-[slot=input]:w-full">
                    <label htmlFor={ids.ends} className="sr-only">
                      {words.endDay}
                    </label>
                    <DateControl
                      id={ids.ends}
                      name={`${name}-ends`}
                      field={endsField}
                      value={draft.until}
                      invalid={false}
                      required
                      inPlace
                      min={day}
                      onChange={(until) => typeof until === "string" && edit({ until })}
                    />
                  </div>
                )}
                {draft.ending === "after" && (
                  <div className="col-start-2 flex min-w-0 items-center gap-icon-label">
                    <label htmlFor={ids.times} className="sr-only">
                      {words.timesLabel}
                    </label>
                    <Stepper
                      id={ids.times}
                      name={`${name}-times`}
                      value={draft.times}
                      max={timesMax}
                      fewer={words.step.fewer(words.times)}
                      more={words.step.more(words.times)}
                      describedBy={ids.timesUnit}
                      onChange={(times) => edit({ times })}
                    />
                    <span id={ids.timesUnit} className="truncate text-body @max-2xs:sr-only">
                      {plural(draft.times, words.times)}
                    </span>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
    </CardField>
  );
}
