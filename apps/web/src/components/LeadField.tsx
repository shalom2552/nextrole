import { copy, leadLabel, leadMax, type LeadUnit, leadUnitOf, leadUnits } from "@nextrole/shared";
import type { ReactNode, RefObject } from "react";
import { CardField } from "./CardField";
import { SegmentedControl, segmentedFill } from "./SegmentedControl";
import { Stepper } from "./Stepper";

const words = copy.common.lead;

type Choice = "atStart" | LeadUnit;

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

const maxOf = (unit: LeadUnit) => leadMax / leadUnits[unit];

function draftOf(lead: number): Draft {
  if (lead === 0) return { choice: "atStart", count: firstCount };
  const unit = leadUnitOf(lead);
  return { choice: unit, count: lead / leadUnits[unit] };
}

const leadOf = ({ choice, count }: Draft) => (choice === "atStart" ? 0 : count * leadUnits[choice]);

interface LeadControlsProps {
  id: string;
  name: string;
  label: string;
  draft: Draft;
  onEdit: (patch: Partial<Draft>) => void;
}

function LeadControls({ id, name, label, draft, onEdit }: LeadControlsProps) {
  const { choice, count } = draft;
  const unitId = `${id}-unit`;
  const countId = `${id}-count`;
  return (
    <>
      <div data-picker-start="">
        <SegmentedControl
          label={label}
          className={segmentedFill}
          options={choices}
          value={choice}
          onChange={(next: Choice) => onEdit({ choice: next, ...(next !== "atStart" && { count: Math.min(count, maxOf(next)) }) })}
        />
      </div>
      <div className="@container flex min-h-control min-w-0 items-center justify-center gap-icon-label">
        {choice === "atStart" ? (
          <p className="text-field-label text-faint">{words.atStartHint}</p>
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
  value: number;
  layout?: "property" | "bare";
  labels?: string;
  beside?: ReactNode;
  off?: boolean;
  instant?: boolean;
  foldsOnPhone?: boolean;
  offSwitch?: RefObject<HTMLElement | null>;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
  onSave: (lead: number) => unknown;
}

export function LeadField({ name, invalid, describedBy, className, ...field }: LeadFieldProps) {
  return (
    <CardField<number, Draft>
      {...field}
      slot="lead"
      draftOf={draftOf}
      valueFrom={leadOf}
      same={Object.is}
      trigger={(lead) => ({ text: leadLabel(lead), placeholder: field.label, name: words.named(field.label, leadLabel(lead)), invalid, describedBy, className })}
    >
      {(draft, edit) => <LeadControls id={field.id} name={name} label={field.label} draft={draft} onEdit={edit} />}
    </CardField>
  );
}
