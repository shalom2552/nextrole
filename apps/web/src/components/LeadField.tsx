import { copy, leadLabel, leadMax, type LeadUnit, leadUnitOf, leadUnits } from "@nextrole/shared";
import { CardField } from "./CardField";
import { SegmentedControl, segmentedFill } from "./SegmentedControl";
import { Stepper } from "./Stepper";

const words = copy.common.lead;

type Choice = "off" | "atStart" | LeadUnit;

interface Draft {
  choice: Choice;
  count: number;
}

const firstCount = 15;

const choices: { value: Choice; label: string }[] = [
  { value: "atStart", label: words.atStart },
  { value: "minutes", label: words.units.minutes },
  { value: "hours", label: words.units.hours },
  { value: "days", label: words.units.days },
];

const choicesWithOff: typeof choices = [{ value: "off", label: words.off }, ...choices];

const maxOf = (unit: LeadUnit) => leadMax / leadUnits[unit];

function draftOf(lead: number | null): Draft {
  if (lead === null) return { choice: "off", count: firstCount };
  if (lead === 0) return { choice: "atStart", count: firstCount };
  const unit = leadUnitOf(lead);
  return { choice: unit, count: lead / leadUnits[unit] };
}

function leadOf({ choice, count }: Draft): number | null {
  if (choice === "off") return null;
  return choice === "atStart" ? 0 : count * leadUnits[choice];
}

interface LeadControlsProps {
  id: string;
  name: string;
  label: string;
  draft: Draft;
  canBeOff: boolean;
  onEdit: (patch: Partial<Draft>) => void;
}

function LeadControls({ id, name, label, draft, canBeOff, onEdit }: LeadControlsProps) {
  const { choice, count } = draft;
  const unitId = `${id}-unit`;
  const countId = `${id}-count`;
  return (
    <>
      <div data-picker-start="">
        <SegmentedControl
          label={label}
          className={segmentedFill}
          options={canBeOff ? choicesWithOff : choices}
          value={choice}
          onChange={(next: Choice) => onEdit({ choice: next, ...(next !== "off" && next !== "atStart" && { count: Math.min(count, maxOf(next)) }) })}
        />
      </div>
      <div className="@container flex min-h-control min-w-0 items-center justify-center gap-icon-label">
        {choice === "off" || choice === "atStart" ? (
          <p className="text-field-label text-faint">{choice === "off" ? words.offHint : words.atStartHint}</p>
        ) : (
          <>
            <label htmlFor={countId} className="sr-only">
              {words.count}
            </label>
            <Stepper
              id={countId}
              name={`${name}-count`}
              value={count}
              max={maxOf(choice)}
              fewer={words.fewer(choice)}
              more={words.more(choice)}
              describedBy={unitId}
              onChange={(next) => onEdit({ count: next })}
            />
            <span id={unitId} className="truncate text-body">
              {words.unitBefore(count, choice)}
            </span>
          </>
        )}
      </div>
    </>
  );
}

interface LeadFieldProps {
  id: string;
  name: string;
  label: string;
  value: number | null;
  canBeOff?: boolean;
  layout?: "property" | "bare";
  instant?: boolean;
  foldsOnPhone?: boolean;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
  onSave: (lead: number | null) => unknown;
}

export function LeadField({ name, canBeOff = false, invalid, describedBy, className, ...field }: LeadFieldProps) {
  return (
    <CardField<number | null, Draft>
      {...field}
      slot="lead"
      draftOf={draftOf}
      valueFrom={leadOf}
      same={Object.is}
      trigger={(lead) => ({
        text: lead === null ? undefined : leadLabel(lead),
        placeholder: words.off,
        name: words.named(field.label, lead === null ? words.off : leadLabel(lead)),
        invalid,
        describedBy,
        className,
      })}
    >
      {(draft, edit) => <LeadControls id={field.id} name={name} label={field.label} draft={draft} canBeOff={canBeOff} onEdit={edit} />}
    </CardField>
  );
}
