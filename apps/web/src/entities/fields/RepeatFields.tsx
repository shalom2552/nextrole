import {
  copy,
  dayOfTimes,
  dayParts,
  everyMax,
  formatWeekdayOf,
  ordinal,
  plural,
  type Reminder,
  type RepeatParts,
  reminderOf,
  repeatedAs,
  repeats,
  type Repeat,
  repeatWords,
  settingDefaults,
  weekDays,
  weekdayOf,
  whenDay,
} from "@nextrole/shared";
import { type KeyboardEvent, useState } from "react";
import { cn } from "@/lib/utils";
import { browserTimeZone } from "../../api/client";
import { FoldButton } from "../../components/FoldButton";
import { numberBoxSize } from "../../components/LineInput";
import { nativeInput } from "../../components/native-input";
import { NumberBox } from "../../components/NumberBox";
import { SegmentedControl, SegmentedToggles, segmentedFill } from "../../components/SegmentedControl";
import { useSettings } from "../../settings/api";
import { DateControl } from "./controls";

const words = copy.records.notes;

const timesMax = 999;

const endsField = { key: "until", label: words.endDay, kind: "date" } as const;

type Ending = keyof typeof words.endings;

const endings = (Object.keys(words.endings) as Ending[]).map((value) => ({ value, label: words.endings[value] }));

const dayOptions = (first: number) =>
  Array.from({ length: weekDays }, (_, at) => (first + at) % weekDays).map((day) => ({ value: String(day), label: formatWeekdayOf(day, "long"), short: formatWeekdayOf(day, "narrow") }));

const shownDays = (reminder: Reminder) => (reminder.days.length > 0 ? reminder.days : [weekdayOf(whenDay(reminder))]).map(String);

const wholeNumber = /^\d+$/;

const parseWhole = (text: string) => (text.trim() === "" ? null : wholeNumber.test(text.trim()) ? Number(text) : Number.NaN);

interface CountBoxProps {
  id: string;
  name: string;
  value: number | null;
  max: number;
  describedBy?: string;
  onCommit: (count: number) => void;
}

function CountBox({ id, name, value, max, describedBy, onCommit }: CountBoxProps) {
  const [draft, setDraft] = useState<number | null | undefined>(undefined);
  const shown = draft === undefined ? value : draft;
  const fits = (count: number | null | undefined): count is number => Number.isInteger(count) && (count as number) >= 1 && (count as number) <= max;
  function commit() {
    if (fits(draft) && draft !== value) onCommit(draft);
    setDraft(undefined);
  }
  return (
    <NumberBox
      id={id}
      name={name}
      {...nativeInput.integer}
      className={cn("w-auto shrink-0", numberBoxSize)}
      value={shown}
      parse={parseWhole}
      aria-invalid={(draft !== undefined && draft !== null && !fits(draft)) || undefined}
      aria-describedby={describedBy}
      onChange={setDraft}
      onBlur={commit}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        commit();
      }}
    />
  );
}

interface RepeatFieldsProps {
  id: string;
  name: string;
  reminder: Reminder;
  property?: boolean;
  picksSave?: boolean;
  onChange: (next: Reminder) => void;
  onCommit: (next: Reminder) => unknown;
}

export function RepeatFields({ id, name, reminder, property = false, picksSave = false, onChange, onCommit }: RepeatFieldsProps) {
  const [open, setOpen] = useState(false);
  const [ending, setEnding] = useState<Ending | null>(null);
  const [times, setTimes] = useState<number | null>(null);
  const weekStart = useSettings().data?.weekStart ?? settingDefaults.weekStart;
  const day = whenDay(reminder);
  const { repeat } = reminder;
  const every = reminder.every ?? 1;
  const shownEnding: Ending = repeat === "never" ? "never" : (ending ?? (reminder.until === undefined ? "never" : "on"));
  const ids = { options: `${id}-options`, every: `${id}-every`, unit: `${id}-unit`, ends: `${id}-ends`, times: `${id}-times`, timesUnit: `${id}-times-unit` };
  const withParts = (parts: RepeatParts) => reminderOf(reminder, repeat, { ...reminder, ...parts });
  const endingOn = (until: unknown) => withParts({ until: typeof until === "string" ? until : null });

  function chooseEnding(next: Ending) {
    setEnding(next);
    setTimes(null);
    if (next === "never" && reminder.until !== undefined) void onCommit(withParts({ until: null }));
  }

  function endAfter(count: number) {
    setTimes(count);
    void onCommit(withParts({ until: dayOfTimes(reminder, count, browserTimeZone()) }));
  }

  return (
    <div data-slot="repeat-fields" className="flex min-w-0 flex-col gap-label">
      <FoldButton
        id={id}
        open={open}
        controls={ids.options}
        className={cn("min-w-0", property && "grid grid-cols-[var(--spacing-property-label)_minmax(0,1fr)_auto] gap-property-gap")}
        onClick={() => setOpen(!open)}
      >
        <span className="shrink-0 text-field-label text-faint">{words.repeat}</span>
        <span data-slot="repeat-words" className="min-w-0 flex-1 wrap-break-word">
          {repeatWords(reminder, day) ?? words.rule.none}
        </span>
      </FoldButton>
      {open && (
        <div id={ids.options} data-slot="repeat-options" data-fill-row="" className="flex min-w-0 flex-col gap-buttons">
          <SegmentedControl
            label={words.repeat}
            className={segmentedFill}
            options={repeats.values}
            value={repeat}
            onChange={(next: Repeat) => {
              setEnding(null);
              void onCommit(repeatedAs(reminder, next));
            }}
          />
          {repeat !== "never" && (
            <>
              <div className="flex min-w-0 items-center gap-icon-label">
                <label htmlFor={ids.every} className="text-field-label text-faint">
                  {words.every}
                </label>
                <CountBox id={ids.every} name={`${name}-every`} value={every} max={everyMax} describedBy={ids.unit} onCommit={(count) => void onCommit(withParts({ every: count }))} />
                <span id={ids.unit} className="text-field-label text-faint">
                  {plural(every, words.rule.units[repeat])}
                </span>
              </div>
              {repeat === "weekly" && (
                <SegmentedToggles
                  label={words.days}
                  options={dayOptions(weekStart === "monday" ? 1 : 0)}
                  value={shownDays(reminder)}
                  onChange={(days) => {
                    if (days.length > 0) void onCommit(repeatedAs(reminder, "weekly", days.map(Number)));
                  }}
                />
              )}
              {repeat === "monthly" && <p className="text-field-label text-faint">{words.rule.landsOn(ordinal(reminder.anchor ?? dayParts(day)[2]))}</p>}
              <div className="flex min-w-0 flex-col gap-label">
                <span className="text-field-label text-faint">{words.ends}</span>
                <SegmentedControl label={words.ends} className={segmentedFill} options={endings} value={shownEnding} onChange={chooseEnding} />
              </div>
              {shownEnding === "on" && (
                <div className="flex min-w-0 flex-col">
                  <label htmlFor={ids.ends} className="sr-only">
                    {words.endDay}
                  </label>
                  <DateControl
                    id={ids.ends}
                    name={`${name}-ends`}
                    field={endsField}
                    value={reminder.until ?? null}
                    invalid={false}
                    describedBy={undefined}
                    inPlace
                    min={day}
                    picksSave={picksSave}
                    onChange={(until) => onChange(endingOn(until))}
                    onCommit={async (until) => (await onCommit(endingOn(until))) !== false}
                  />
                </div>
              )}
              {shownEnding === "after" && (
                <div className="flex min-w-0 items-center gap-icon-label">
                  <label htmlFor={ids.times} className="sr-only">
                    {words.timesLabel}
                  </label>
                  <CountBox id={ids.times} name={`${name}-times`} value={times} max={timesMax} describedBy={ids.timesUnit} onCommit={endAfter} />
                  <span id={ids.timesUnit} className="text-field-label text-faint">
                    {plural(times ?? 2, words.times)}
                  </span>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
