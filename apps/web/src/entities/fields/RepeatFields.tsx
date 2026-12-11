import { copy, formatWeekdayOf, type Reminder, reminderOf, repeatedAs, repeats, type Repeat, weekdayOf, whenDay } from "@nextrole/shared";
import { SegmentedControl, SegmentedToggles, segmentedFill } from "../../components/SegmentedControl";
import { DateControl } from "./controls";

const words = copy.records.notes;

const allDays = [0, 1, 2, 3, 4, 5, 6];

const dayOptions = allDays.map((day) => ({ value: String(day), label: formatWeekdayOf(day, "long"), short: formatWeekdayOf(day, "narrow") }));

const endsField = { key: "until", label: words.ends, kind: "date" } as const;

function shownDays(reminder: Reminder): string[] {
  return (reminder.days.length > 0 ? reminder.days : [weekdayOf(whenDay(reminder))]).map(String);
}

const endingOn = (reminder: Reminder, until: unknown) => reminderOf(reminder, reminder.repeat, reminder.days, reminder.anchor, typeof until === "string" ? until : null);

interface RepeatFieldsProps {
  id: string;
  name: string;
  reminder: Reminder;
  picksSave?: boolean;
  onChange: (next: Reminder) => void;
  onCommit: (next: Reminder) => unknown;
}

export function RepeatFields({ id, name, reminder, picksSave = false, onChange, onCommit }: RepeatFieldsProps) {
  const endsId = `${id}-ends`;
  return (
    <div data-slot="repeat-fields" className="flex min-w-0 flex-col gap-buttons">
      <SegmentedControl
        id={id}
        label={words.repeat}
        className={segmentedFill}
        options={repeats.values}
        value={reminder.repeat}
        onChange={(repeat: Repeat) => void onCommit(repeatedAs(reminder, repeat))}
      />
      {reminder.repeat === "weekly" && (
        <SegmentedToggles
          label={words.days}
          options={dayOptions}
          value={shownDays(reminder)}
          onChange={(days) => {
            if (days.length > 0) void onCommit(repeatedAs(reminder, "weekly", days.map(Number)));
          }}
        />
      )}
      {reminder.repeat !== "never" && (
        <div className="flex min-w-0 flex-col gap-label">
          <label htmlFor={endsId} className="text-field-label text-faint">
            {words.ends}
          </label>
          <DateControl
            id={endsId}
            name={`${name}-ends`}
            field={endsField}
            value={reminder.until ?? null}
            invalid={false}
            placeholder={words.endsNever}
            inPlace
            min={whenDay(reminder)}
            picksSave={picksSave}
            onChange={(until) => onChange(endingOn(reminder, until))}
            onCommit={async (until) => (await onCommit(endingOn(reminder, until))) !== false}
          />
        </div>
      )}
    </div>
  );
}
