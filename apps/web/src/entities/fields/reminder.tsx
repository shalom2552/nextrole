import { copy, type DayTime, doneRuleOf, type Reminder, readReminder, reminderOf, rescheduled, whenDay } from "@nextrole/shared";
import { useRef } from "react";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { useHeightSlide } from "../../components/height-motion";
import { useNestedLayer } from "../../components/nested-layer";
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
  const nested = useNestedLayer();
  const today = useToday();
  const now = useMinuteClock();
  const done = doneRuleOf(field);
  const said = reminderState(value, done?.is({ ...values, [field.key]: value }) ?? false, today, now, done?.keepsDay);
  const state = said?.tone === "overdue" || (said?.tone === "done" && !done?.keepsDay) ? said : null;
  const dateId = `${id}-date`;
  const kept = saved === undefined ? reminder : readReminder(saved);
  const save = (next: Reminder | null) => (onCommit ?? onChange)(next);
  const on = useRef(false);
  on.current = reminder !== null;
  const offSwitch = useRef<HTMLButtonElement>(null);
  const card = useHeightSlide<HTMLDivElement>(reminder !== null);
  const fromWhen = (when: DayTime | null) => when && rescheduled(kept, when, kept !== null && whenDay(when) === whenDay(kept));

  const hint = state ? (
    <span data-slot="reminder-state" className={cn("min-w-0 truncate text-field-label", whenTones[state.tone])}>
      {state.text}
    </span>
  ) : undefined;

  const toggle = (
    <Switch
      ref={offSwitch}
      id={id}
      checked={reminder !== null}
      aria-label={field.label}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      onCheckedChange={(checked) => void save(checked ? reminderOf({ at: placed(today, null), timed: false }, "never") : null)}
    />
  );

  const fields = reminder && (
    <div
      data-slot="reminder-fields"
      className="grid grid-cols-[var(--spacing-property-label)_minmax(0,1fr)] items-center gap-x-property-gap [&>[data-slot=day-time]>*]:col-start-2 [&>[data-slot=day-time]>*]:min-h-property"
    >
      <label htmlFor={dateId} className="col-start-1 row-start-1 text-field-label text-faint">
        {words.date}
      </label>
      <span aria-hidden className="col-start-1 row-start-2 text-field-label text-faint">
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
      <div className="col-span-full">
        <RepeatFields id={`${id}-repeat`} name={name} reminder={reminder} property instant={draft} offSwitch={offSwitch} onSave={(next) => on.current && save(next)} />
      </div>
    </div>
  );

  if (nested) {
    return (
      <div ref={card} className="flex min-w-0 flex-col gap-buttons">
        <div className="flex min-w-0 items-center justify-between gap-buttons">
          <label htmlFor={id} className="flex min-w-0 flex-1 cursor-pointer items-baseline gap-card-hint text-field-label text-faint">
            <span className="truncate">{field.label}</span>
            {hint}
          </label>
          {toggle}
        </div>
        {fields}
      </div>
    );
  }

  return (
    <TitledCard ref={card} title={field.label} icon={reminderIcon} controlId={id} hint={hint} control={toggle}>
      {fields}
    </TitledCard>
  );
};
