import { copy, type DayTime, dayOf, formatWeekdayOf, type Reminder, readReminder, repeatedAs, repeats, type Repeat, rescheduled } from "@nextrole/shared";
import { useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PickerSurface, usePickerSheet } from "../../components/picker/PickerSurface";
import { PickerTrigger } from "../../components/picker/PickerTrigger";
import { SegmentedControl, SegmentedToggles, segmentedFill } from "../../components/SegmentedControl";
import { whenTones } from "../../components/when-tone";
import { useMinuteClock } from "../../hooks/use-minute-clock";
import { useToday } from "../../hooks/use-today";
import { MarkDoneButton } from "../../notes/MarkDoneButton";
import { type ReminderLines, reminderLines } from "../../notes/note-cards";
import { markableNote } from "../../notes/use-mark-done";
import { reminderIcon } from "../../notifications/look";
import { DayTimeBoxes, type FieldControl } from "./controls";

const words = copy.records.notes;

const allDays = [0, 1, 2, 3, 4, 5, 6];

const dayOptions = allDays.map((day) => ({ value: String(day), label: formatWeekdayOf(day, "long"), short: formatWeekdayOf(day, "narrow") }));

const ReminderIcon = reminderIcon;

function shownDays(reminder: Reminder | null): string[] {
  if (reminder?.repeat !== "weekly") return [];
  return (reminder.days.length > 0 ? reminder.days : [new Date(reminder.at).getDay()]).map(String);
}

const localDayOf = (at: string) => dayOf(new Date(at));

function second({ status, repeat, tone }: ReminderLines) {
  if (!status && !repeat) return undefined;
  const text = [status, repeat].filter(Boolean).join(copy.common.separator);
  const display = status && repeat ? (
    <>
      {status}
      <span className="max-sm:sr-only">
        {copy.common.separator}
        {repeat}
      </span>
    </>
  ) : undefined;
  return { text, display, className: whenTones[tone] };
}

function showDatePicker(id: string) {
  const box = document.getElementById(id);
  if (!(box instanceof HTMLInputElement)) return;
  try {
    box.showPicker();
  } catch {
    box.focus();
  }
}

export const ReminderControl: FieldControl<"reminder"> = ({ id, name, field, value, saved, invalid, describedBy, recordId, values, onChange, onCommit }) => {
  const reminder = readReminder(value);
  const [open, setOpen] = useState(false);
  const { sheet } = usePickerSheet();
  const today = useToday();
  const now = useMinuteClock();
  const lines = reminderLines({ ...values, [field.key]: value }, today, now);
  const note = recordId && values ? markableNote({ id: recordId, values: { ...values, [field.key]: saved } }) : null;
  const dateId = `${id}-date`;
  const weekly = reminder?.repeat === "weekly";
  const kept = saved === undefined ? reminder : readReminder(saved);
  const save = (next: Reminder | null) => void (onCommit ?? onChange)(next);
  const fromWhen = (when: DayTime | null) => when && rescheduled(kept, when, kept !== null && localDayOf(when.at) === localDayOf(kept.at));

  function openChange(next: boolean) {
    if (next && sheet && reminder === null) {
      flushSync(() => setOpen(true));
      showDatePicker(dateId);
      return;
    }
    setOpen(next);
    if (!next) void onCommit?.(value);
  }

  function remove() {
    save(null);
    setOpen(false);
  }

  return (
    <div data-slot="reminder" className="flex min-w-0 items-center gap-buttons">
      <PickerSurface
        open={open}
        onOpenChange={openChange}
        title={field.label}
        slot="reminder-editor"
        hold
        form
        footer={(inSheet) => (
          <Button variant="outline" className={cn(inSheet && "w-full")} disabled={reminder === null} onClick={remove}>
            {words.removeReminder}
          </Button>
        )}
        trigger={
          <PickerTrigger
            role="combobox"
            id={id}
            aria-label={field.label}
            aria-describedby={describedBy}
            aria-expanded={open}
            aria-invalid={invalid || undefined}
            data-tone={lines?.tone}
            text={lines?.first}
            placeholder={copy.records.page.addFact(field.label)}
            leading={<ReminderIcon aria-hidden data-slot="reminder-icon" className="size-icon shrink-0" />}
            detail={lines ? second(lines) : undefined}
          />
        }
      >
        {() => (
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
              alwaysTime
              picksSave={sheet}
              onChange={(when) => onChange(fromWhen(when))}
              onCommit={async (when) => (onCommit ? onCommit(fromWhen(when)) : true)}
            />
            <span aria-hidden className="col-span-full mt-label text-field-label text-faint">
              {words.repeat}
            </span>
            <div className="col-span-full flex min-w-0 flex-col gap-buttons">
              <SegmentedControl
                label={words.repeat}
                className={segmentedFill}
                options={repeats.values}
                value={reminder?.repeat ?? "never"}
                disabled={reminder === null}
                onChange={(repeat: Repeat) => reminder && save(repeatedAs(reminder, repeat))}
              />
              <div data-slot="reminder-days" inert={!weekly || undefined} aria-hidden={!weekly || undefined} className={cn(!weekly && "invisible")}>
                <SegmentedToggles
                  label={words.days}
                  className={segmentedFill}
                  options={dayOptions}
                  value={shownDays(reminder)}
                  onChange={(days) => {
                    if (reminder && days.length > 0) save(repeatedAs(reminder, "weekly", days.map(Number)));
                  }}
                />
              </div>
            </div>
          </div>
        )}
      </PickerSurface>
      {note && <MarkDoneButton note={note} place="reminder" />}
    </div>
  );
};
