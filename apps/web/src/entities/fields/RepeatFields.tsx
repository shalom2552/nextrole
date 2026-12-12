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
  repeatLines,
  repeats,
  sameRule,
  type WeekStart,
  weekDays,
  weekdayOf,
  whenDay,
} from "@nextrole/shared";
import { type AnimationEvent, type KeyboardEvent, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { matchesChord } from "@/lib/chord";
import { cn } from "@/lib/utils";
import { browserTimeZone } from "../../api/client";
import { ownChords } from "../../commands/keys";
import { ChoicePicker } from "../../components/ChoiceField";
import { FoldButton } from "../../components/FoldButton";
import { PickerTrigger } from "../../components/picker/PickerTrigger";
import { SegmentedControl, SegmentedToggles, segmentedFill } from "../../components/SegmentedControl";
import { Stepper } from "../../components/Stepper";
import { useUnsavedDraft } from "../../components/UnsavedChangesGuard";
import { useExit } from "../../hooks/use-exit";
import { motionIsReduced } from "../../settings/motion";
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

const dayOptions = (first: number) =>
  Array.from({ length: weekDays }, (_, at) => (first + at) % weekDays).map((weekday) => ({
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
  note?: string;
  onSave: (next: Reminder) => unknown;
}

export function RepeatFields({ id, name, reminder, property = false, instant = false, note, onSave }: RepeatFieldsProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const weekStart = useWeekStart();
  const labelId = useId();
  const wordsId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const exit = useExit(open || null);
  const day = whenDay(reminder);
  const shownDraft = draft ?? draftOf(reminder);
  const shown = draft ? ruleOf(reminder, draft, weekStart) : reminder;
  const lines = repeatLines(shown, day);
  const ids = { well: `${id}-well`, every: `${id}-every`, unit: `${id}-unit`, ends: `${id}-ends`, times: `${id}-times`, timesUnit: `${id}-times-unit` };

  const pending = useRef<Reminder | null>(null);
  pending.current = draft && !instant && !sameAsSaved(shown, reminder) ? shown : null;
  const save = useRef(onSave);
  save.current = onSave;

  function commit() {
    const next = pending.current;
    pending.current = null;
    setDraft(null);
    if (next) save.current(next);
  }

  useUnsavedDraft({
    unsaved: () => pending.current !== null,
    save: async () => {
      commit();
      return true;
    },
  });

  const commitLater = useRef(commit);
  commitLater.current = commit;
  useLayoutEffect(() => () => commitLater.current(), []);

  const root = useRef<HTMLDivElement>(null);
  const pressedInside = useRef(false);
  const leaving = useRef<number | undefined>(undefined);
  const leave = useRef(() => {});
  leave.current = () => {
    if (!root.current || root.current.closest("[hidden]")) return;
    commit();
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    const forget = () => {
      pressedInside.current = false;
    };
    const pressed = () => {
      if (!pressedInside.current) leave.current();
    };
    document.addEventListener("pointerdown", forget, true);
    document.addEventListener("keydown", forget, true);
    document.addEventListener("pointerdown", pressed);
    return () => {
      window.clearTimeout(leaving.current);
      document.removeEventListener("pointerdown", forget, true);
      document.removeEventListener("keydown", forget, true);
      document.removeEventListener("pointerdown", pressed);
    };
  }, [open]);

  function blurred() {
    if (!open) return;
    window.clearTimeout(leaving.current);
    leaving.current = window.setTimeout(() => {
      if (!document.hasFocus() || pressedInside.current || root.current?.contains(document.activeElement)) return;
      leave.current();
    });
  }

  function edit(patch: Partial<Draft>) {
    const next = { ...shownDraft, ...patch };
    setDraft(next);
    if (instant) save.current(ruleOf(reminder, next, weekStart));
  }

  function toggle() {
    if (open) commit();
    setOpen(!open);
  }

  function cancel(event: KeyboardEvent<HTMLDivElement>) {
    if (!open || !matchesChord(event.nativeEvent, ownChords.cancelEdit) || !(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return;
    event.preventDefault();
    pending.current = null;
    setDraft(null);
    setOpen(false);
    button.current?.focus();
  }

  function settled(event: AnimationEvent<HTMLElement>) {
    exit.props.onAnimationEnd(event);
    if (open && event.target === event.currentTarget) event.currentTarget.scrollIntoView({ block: "nearest", behavior: motionIsReduced() ? "auto" : "smooth" });
  }

  const label = (
    <span id={labelId} className="shrink-0 text-field-label text-faint">
      {words.repeat}
    </span>
  );
  const ruleWords = (
    <span id={wordsId} className="flex min-w-0 flex-1 flex-col">
      <span data-slot="repeat-beat" className={cn("truncate text-body", !lines && "text-faint")}>
        {lines?.beat ?? words.rule.none}
      </span>
      {lines?.detail && (
        <span data-slot="repeat-detail" className={cn("text-caption text-faint", open && "truncate")}>
          {lines.detail}
        </span>
      )}
    </span>
  );

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only hears Escape, focus and presses from the controls inside.
    <div
      ref={root}
      data-slot="repeat-fields"
      data-editing={open || undefined}
      className="flex min-w-0 flex-col"
      onKeyDown={cancel}
      onBlur={blurred}
      onFocus={() => window.clearTimeout(leaving.current)}
      onPointerDownCapture={() => {
        pressedInside.current = true;
      }}
    >
      {!property && <div className="mb-label">{label}</div>}
      <FoldButton
        ref={button}
        id={id}
        open={open}
        opensBelow
        controls={ids.well}
        aria-labelledby={property ? undefined : `${labelId} ${wordsId}`}
        data-slot="repeat-row"
        className={cn("-me-button-x min-h-property min-w-0 hover:bg-row-hover", property && "grid grid-cols-[var(--spacing-property-label)_minmax(0,1fr)_auto] items-center gap-property-gap")}
        onClick={toggle}
      >
        {property && label}
        {ruleWords}
      </FoldButton>
      {exit.value && (
        <fieldset {...exit.props} onAnimationEnd={settled} id={ids.well} aria-labelledby={labelId} data-slot="repeat-well" className="m-0 min-w-0 border-0 p-0">
          <div className="min-h-0 overflow-hidden">
            <div data-slot="repeat-well-body" data-fill-row="" data-field-look="" className="mt-label flex flex-col gap-well rounded-panel bg-panel-tint p-well">
              <SegmentedControl label={words.repeat} className={segmentedFill} options={repeats.values} value={shownDraft.repeat} onChange={(repeat: Repeat) => edit({ repeat })} />
              <div data-slot="repeat-rule" className="@container grid grid-cols-[auto_minmax(0,1fr)] grid-rows-[repeat(3,var(--spacing-control))] items-center gap-x-icon-label gap-y-well">
                {shownDraft.repeat === "never" ? (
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
                        value={shownDraft.every}
                        max={everyMax}
                        fewer={words.step.fewer(words.rule.units[shownDraft.repeat])}
                        more={words.step.more(words.rule.units[shownDraft.repeat])}
                        describedBy={ids.unit}
                        onChange={(every) => edit({ every })}
                      />
                      <span id={ids.unit} className="truncate text-body">
                        {plural(shownDraft.every, words.rule.units[shownDraft.repeat])}
                      </span>
                    </div>
                    {shownDraft.repeat === "weekly" ? (
                      <div className="col-span-full min-w-0">
                        <SegmentedToggles
                          label={words.days}
                          options={dayOptions(weekStart === "monday" ? 1 : 0)}
                          value={chosenDays(shownDraft, day).map(String)}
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
                    <div className="flex min-w-0 items-center gap-icon-label">
                      <ChoicePicker
                        label={words.ends}
                        value={shownDraft.ending}
                        choices={endings}
                        onPick={(ending) => ending && edit({ ending })}
                        trigger={(picking) => (
                          <PickerTrigger
                            role="combobox"
                            aria-label={words.ends}
                            aria-expanded={picking}
                            text={words.endings[shownDraft.ending]}
                            display={
                              <span className="inline-grid">
                                {endings.map(({ value }) => (
                                  <span key={value} className={cn("col-start-1 row-start-1", value !== shownDraft.ending && "invisible")}>
                                    {words.endingsShort[value]}
                                  </span>
                                ))}
                              </span>
                            }
                            placeholder=""
                            className="relative w-auto shrink-0"
                          />
                        )}
                      />
                      {shownDraft.ending === "on" && (
                        <div className="min-w-0 flex-1">
                          <label htmlFor={ids.ends} className="sr-only">
                            {words.endDay}
                          </label>
                          <DateControl
                            id={ids.ends}
                            name={`${name}-ends`}
                            field={endsField}
                            value={shownDraft.until}
                            invalid={false}
                            required
                            inPlace
                            min={day}
                            onChange={(until) => typeof until === "string" && edit({ until })}
                          />
                        </div>
                      )}
                      {shownDraft.ending === "after" && (
                        <>
                          <label htmlFor={ids.times} className="sr-only">
                            {words.timesLabel}
                          </label>
                          <Stepper
                            id={ids.times}
                            name={`${name}-times`}
                            value={shownDraft.times}
                            max={timesMax}
                            fewer={words.step.fewer(words.times)}
                            more={words.step.more(words.times)}
                            describedBy={ids.timesUnit}
                            onChange={(times) => edit({ times })}
                          />
                          <span id={ids.timesUnit} className="truncate text-body @max-2xs:sr-only">
                            {plural(shownDraft.times, words.times)}
                          </span>
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>
              {note && <p className="text-caption text-faint">{note}</p>}
            </div>
          </div>
        </fieldset>
      )}
    </div>
  );
}
