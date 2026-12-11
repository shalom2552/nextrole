import { copy, type DayTime, doneRuleOf, formatWeekdayOf, type Reminder, readReminder, reminderOf, repeatedAs, repeats, type Repeat, rescheduled, weekdayOf, whenDay } from "@nextrole/shared";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { SegmentedControl, SegmentedToggles, segmentedFill } from "../../components/SegmentedControl";
import { TitledCard } from "../../components/TitledCard";
import { whenTones } from "../../components/when-tone";
import { useBelow } from "../../hooks/use-below";
import { useMinuteClock } from "../../hooks/use-minute-clock";
import { useToday } from "../../hooks/use-today";
import { reminderState } from "../../notes/note-cards";
import { reminderIcon } from "../../notifications/look";
import { DayTimeBoxes, type FieldControl, placed } from "./controls";

const words = copy.records.notes;

const allDays = [0, 1, 2, 3, 4, 5, 6];

const dayOptions = allDays.map((day) => ({ value: String(day), label: formatWeekdayOf(day, "long"), short: formatWeekdayOf(day, "narrow") }));

function shownDays(reminder: Reminder): string[] {
  return (reminder.days.length > 0 ? reminder.days : [weekdayOf(whenDay(reminder))]).map(String);
}

export const ReminderControl: FieldControl<"reminder"> = ({ id, name, field, value, saved, invalid, describedBy, values, onChange, onCommit }) => {
  const reminder = readReminder(value);
  const phone = useBelow("md");
  const today = useToday();
  const now = useMinuteClock();
  const done = doneRuleOf(field);
  const said = reminderState(value, done?.is({ ...values, [field.key]: value }) ?? false, today, now, done?.keepsDay);
  const state = said?.tone === "overdue" || (said?.tone === "done" && !done?.keepsDay) ? said : null;
  const dateId = `${id}-date`;
  const weekly = reminder?.repeat === "weekly";
  const kept = saved === undefined ? reminder : readReminder(saved);
  const save = (next: Reminder | null) => void (onCommit ?? onChange)(next);
  const fromWhen = (when: DayTime | null) => when && rescheduled(kept, when, kept !== null && whenDay(when) === whenDay(kept));

  return (
    <TitledCard
      title={field.label}
      icon={reminderIcon}
      hint={
        state ? (
          <span data-slot="reminder-state" className={cn("min-w-0 truncate text-field-label", whenTones[state.tone])}>
            {state.text}
          </span>
        ) : undefined
      }
      control={
        <Switch
          id={id}
          checked={reminder !== null}
          aria-label={field.label}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onCheckedChange={(on) => save(on ? reminderOf({ at: placed(today, null), timed: false }, "never") : null)}
        />
      }
    >
      {reminder && (
        <div data-slot="reminder-fields" className="grid grid-cols-2 gap-x-buttons gap-y-label">
          <label htmlFor={dateId} className="text-field-label text-faint">
            {words.date}
          </label>
          <span aria-hidden className="text-field-label text-faint">
            {words.time}
          </span>
          <DayTimeBoxes
            id={dateId}
            name={name}
            field={field}
            value={reminder}
            invalid={invalid}
            describedBy={describedBy}
            required
            inPlace
            picksSave={phone}
            onChange={(when) => onChange(fromWhen(when))}
            onCommit={async (when) => (onCommit ? onCommit(fromWhen(when)) : true)}
          />
          {!field.once && (
            <>
              <span aria-hidden className="col-span-full mt-label text-field-label text-faint">
                {words.repeat}
              </span>
              <div className="col-span-full flex min-w-0 flex-col gap-buttons">
                <SegmentedControl label={words.repeat} className={segmentedFill} options={repeats.values} value={reminder.repeat} onChange={(repeat: Repeat) => save(repeatedAs(reminder, repeat))} />
                {weekly && (
                  <SegmentedToggles
                    label={words.days}
                    options={dayOptions}
                    value={shownDays(reminder)}
                    onChange={(days) => {
                      if (days.length > 0) save(repeatedAs(reminder, "weekly", days.map(Number)));
                    }}
                  />
                )}
              </div>
            </>
          )}
        </div>
      )}
    </TitledCard>
  );
};
