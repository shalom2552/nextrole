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
import { type KeyboardEvent, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { matchesChord } from "@/lib/chord";
import { cn } from "@/lib/utils";
import { browserTimeZone } from "../../api/client";
import { ownChords } from "../../commands/keys";
import { FoldWell } from "../../components/FoldWell";
import { PickerSurface } from "../../components/picker/PickerSurface";
import { PickerTrigger } from "../../components/picker/PickerTrigger";
import { RecordProperty } from "../../components/RecordLayout";
import { pressedOn } from "../../components/ResponsiveDialog";
import { SegmentedControl, SegmentedToggles, segmentedFill } from "../../components/SegmentedControl";
import { Stepper } from "../../components/Stepper";
import { useUnsavedDraft } from "../../components/UnsavedChangesGuard";
import { useBelow } from "../../hooks/use-below";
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
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const phone = useBelow("md");
  const weekStart = useWeekStart();
  const day = whenDay(reminder);
  const shownDraft = draft ?? draftOf(reminder);
  const shown = draft ? ruleOf(reminder, draft, weekStart) : reminder;
  const ids = { well: `${id}-well`, every: `${id}-every`, unit: `${id}-unit`, ends: `${id}-ends`, times: `${id}-times`, timesUnit: `${id}-times-unit` };

  const pending = useRef<Reminder | null>(null);
  const sent = useRef<Draft | null>(null);
  pending.current = draft && draft !== sent.current && !instant && !sameAsSaved(shown, reminder) ? shown : null;
  const openedRule = useRef<Reminder | null>(null);
  const save = useRef(onSave);
  save.current = onSave;

  function commit() {
    const next = pending.current;
    pending.current = null;
    openedRule.current = null;
    if (next) void send(next);
    else if (draft !== sent.current) setDraft(null);
  }

  async function send(next: Reminder) {
    sent.current = draft;
    try {
      await save.current(next);
    } finally {
      setDraft((now) => (now === draft ? null : now));
    }
  }

  function revert() {
    const back = openedRule.current;
    openedRule.current = null;
    pending.current = null;
    setDraft(null);
    if (instant && back && !sameAsSaved(reminder, back)) save.current(back);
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
    if (!phone || !open) return;
    const forget = () => {
      pressedInside.current = false;
    };
    const pressed = (event: PointerEvent) => {
      if (!pressedInside.current && !pressedOn(event, offSwitch?.current)) leave.current();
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
  }, [phone, open, offSwitch]);

  function blurred() {
    if (!phone || !open) return;
    window.clearTimeout(leaving.current);
    leaving.current = window.setTimeout(() => {
      const inside = [root, offSwitch].some((part) => part?.current?.contains(document.activeElement));
      if (!document.hasFocus() || pressedInside.current || inside) return;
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
    else openedRule.current = reminder;
    setOpen(!open);
  }

  function surfaceChange(next: boolean) {
    if (next) {
      openedRule.current = reminder;
      setOpen(true);
      return;
    }
    commit();
    setOpen(false);
  }

  function cancel(event: KeyboardEvent<HTMLElement>) {
    if (!open || !matchesChord(event.nativeEvent, ownChords.cancelEdit) || !(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    revert();
    setOpen(false);
    document.getElementById(id)?.focus();
  }

  const summary = repeatLabel(shown);
  const trigger = (
    <PickerTrigger
      id={id}
      text={shown.repeat === "never" ? undefined : summary}
      placeholder={summary}
      {...(phone && {
        "aria-expanded": open,
        "aria-controls": open ? ids.well : undefined,
        className: cn("**:data-[slot=picker-chevron]:transition-transform **:data-[slot=picker-chevron]:duration-(--duration-surface)", open && "**:data-[slot=picker-chevron]:rotate-180"),
        onClick: toggle,
      })}
    />
  );

  const controls = (
    <>
      <div data-picker-start="">
        <SegmentedControl label={words.repeat} className={segmentedFill} options={repeats.values} value={shownDraft.repeat} onChange={(repeat: Repeat) => edit({ repeat })} />
      </div>
      <div
        data-slot="repeat-rule"
        className="@container grid grid-cols-[minmax(var(--spacing-repeat-label),auto)_minmax(0,1fr)] grid-rows-[repeat(3,var(--spacing-control))] auto-rows-[var(--spacing-control)] items-center gap-x-icon-label gap-y-well"
      >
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
                  options={weekdayOptions(weekStart)}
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
            <SegmentedControl label={words.ends} className={segmentedFill} options={endings} value={shownDraft.ending} onChange={(ending: Ending) => edit({ ending })} />
            {shownDraft.ending === "on" && (
              <div className="col-start-2 min-w-0 **:data-[slot=input]:w-full">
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
              <div className="col-start-2 flex min-w-0 items-center gap-icon-label">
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
              </div>
            )}
          </>
        )}
      </div>
    </>
  );

  const control = phone ? (
    trigger
  ) : (
    <PickerSurface
      open={open}
      onOpenChange={surfaceChange}
      title={words.repeat}
      slot="repeat-popover"
      keepOpenOn={offSwitch}
      onEscape={revert}
      className="w-[clamp(var(--spacing-relation-picker),var(--radix-popover-trigger-width),var(--spacing-picker-menu-max))] p-well"
      trigger={trigger}
    >
      {() => (
        <fieldset id={ids.well} aria-label={words.repeat} data-fill-row="" data-field-look="" className="m-0 flex min-w-0 flex-col gap-well border-0 p-0">
          {controls}
        </fieldset>
      )}
    </PickerSurface>
  );

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only hears Escape, focus and presses from the controls inside.
    <div
      ref={root}
      data-slot="repeat-fields"
      data-editing={open || undefined}
      className="flex min-w-0 flex-col"
      onKeyDown={phone ? cancel : undefined}
      onBlur={blurred}
      onFocus={() => window.clearTimeout(leaving.current)}
      onPointerDownCapture={() => {
        pressedInside.current = true;
      }}
    >
      {property ? (
        <RecordProperty label={words.repeat} htmlFor={id}>
          <div data-slot="inline-field">{control}</div>
        </RecordProperty>
      ) : (
        <>
          <label htmlFor={id} className="mb-label text-field-label text-faint">
            {words.repeat}
          </label>
          {control}
        </>
      )}
      <FoldWell open={phone && open} id={ids.well} label={words.repeat} scrollOnOpen fieldLook className="mt-label flex flex-col gap-well rounded-panel bg-panel-tint p-well">
        {controls}
      </FoldWell>
    </div>
  );
}
