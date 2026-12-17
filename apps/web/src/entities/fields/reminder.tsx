import { copy, type DayTime, doneRuleOf, type Reminder, readReminder, reminderOf, rescheduled, whenDay } from "@nextrole/shared";
import { useEffect, useRef } from "react";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { useHeightSlide } from "../../components/height-motion";
import { TitledCard } from "../../components/TitledCard";
import { whenTones } from "../../components/when-tone";
import { useBelow } from "../../hooks/use-below";
import { useMinuteClock } from "../../hooks/use-minute-clock";
import { useToday } from "../../hooks/use-today";
import { reminderState } from "../../notes/note-cards";
import { reminderIcon } from "../../notifications/look";
import { DayTimeBoxes, type FieldControl, placed } from "./controls";
import { RepeatFields } from "./RepeatFields";

const words = copy.records.notes;

export const ReminderControl: FieldControl<"reminder"> = ({ id, name, field, value, saved, invalid, describedBy, values, draft, onChange, onCommit }) => {
  const reminder = readReminder(value);
  const phone = useBelow("md");
  const today = useToday();
  const now = useMinuteClock();
  const done = doneRuleOf(field);
  const said = reminderState(value, done?.is({ ...values, [field.key]: value }) ?? false, today, now, done?.keepsDay);
  const state = said?.tone === "overdue" || (said?.tone === "done" && !done?.keepsDay) ? said : null;
  const dateId = `${id}-date`;
  const kept = saved === undefined ? reminder : readReminder(saved);
  const save = (next: Reminder | null) => (onCommit ?? onChange)(next);
  const off = useRef(false);
  const reminderOn = useRef(reminder !== null);
  reminderOn.current = reminder !== null;
  const resetTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(resetTimer.current), []);
  const card = useHeightSlide<HTMLDivElement>(reminder !== null);
  const fromWhen = (when: DayTime | null) => when && rescheduled(kept, when, kept !== null && whenDay(when) === whenDay(kept));

  function pressSwitch() {
    if (!reminderOn.current) return;
    off.current = true;
    const clear = () => {
      window.clearTimeout(resetTimer.current);
      resetTimer.current = window.setTimeout(() => {
        if (reminderOn.current) off.current = false;
      });
    };
    window.addEventListener("pointerup", clear, { once: true });
    window.addEventListener("pointercancel", clear, { once: true });
  }

  return (
    <TitledCard
      ref={card}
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
          onPointerDownCapture={pressSwitch}
          onCheckedChange={(on) => {
            off.current = !on;
            void save(on ? reminderOf({ at: placed(today, null), timed: false }, "never") : null);
          }}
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
          <div className="col-span-full mt-label">
            <RepeatFields id={`${id}-repeat`} name={name} reminder={reminder} instant={draft} onSave={(next) => !off.current && save(next)} />
          </div>
        </div>
      )}
    </TitledCard>
  );
};
