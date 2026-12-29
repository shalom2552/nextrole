import { copy, leadLabel, leadMax, type LeadUnit, leadUnitOf, leadUnits } from "@nextrole/shared";
import { CardField } from "./CardField";
import { ChoicePicker } from "./ChoiceField";
import { PickerTrigger } from "./picker/PickerTrigger";
import { SegmentedControl, segmentedFill } from "./SegmentedControl";
import { Stepper } from "./Stepper";

const words = copy.common.lead;

type Mode = "off" | "atStart" | "before";

interface Draft {
  mode: Mode;
  count: number;
  unit: LeadUnit;
}

const firstBefore = { count: 15, unit: "minutes" } as const;

const modes: { value: Mode; label: string }[] = [
  { value: "atStart", label: words.atStart },
  { value: "before", label: words.beforeStart },
];

const modesWithOff: typeof modes = [{ value: "off", label: words.off }, ...modes];

const unitChoices = (Object.keys(leadUnits) as LeadUnit[]).map((value) => ({ value, label: words.units[value] }));

const maxOf = (unit: LeadUnit) => leadMax / leadUnits[unit];

function draftOf(lead: number | null): Draft {
  if (lead === null) return { mode: "off", ...firstBefore };
  if (lead === 0) return { mode: "atStart", ...firstBefore };
  const unit = leadUnitOf(lead);
  return { mode: "before", count: lead / leadUnits[unit], unit };
}

function leadOf({ mode, count, unit }: Draft): number | null {
  if (mode === "off") return null;
  return mode === "atStart" ? 0 : count * leadUnits[unit];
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
  const { mode, count, unit } = draft;
  const countId = `${id}-count`;
  const beforeId = `${id}-before`;
  return (
    <>
      <div data-picker-start="">
        <SegmentedControl label={label} className={segmentedFill} options={canBeOff ? modesWithOff : modes} value={mode} onChange={(next: Mode) => onEdit({ mode: next })} />
      </div>
      <div className="@container flex min-h-control min-w-0 items-center justify-center gap-icon-label">
        {mode === "before" ? (
          <>
            <label htmlFor={countId} className="sr-only">
              {words.count}
            </label>
            <Stepper
              id={countId}
              name={`${name}-count`}
              value={count}
              max={maxOf(unit)}
              fewer={words.fewer(unit)}
              more={words.more(unit)}
              describedBy={beforeId}
              onChange={(next) => onEdit({ count: next })}
            />
            <span id={beforeId} className="sr-only">
              {words.unitBefore(count, unit)}
            </span>
            <ChoicePicker
              label={words.unit}
              value={unit}
              choices={unitChoices}
              onPick={(next) => next && onEdit({ unit: next, count: Math.min(count, maxOf(next)) })}
              trigger={(open) => (
                <PickerTrigger
                  role="combobox"
                  id={`${id}-unit`}
                  aria-label={words.unit}
                  aria-expanded={open}
                  text={words.unitOf(count, unit)}
                  placeholder={words.unit}
                  className="w-input-unit-choice"
                />
              )}
            />
          </>
        ) : (
          <p className="text-field-label text-faint">{mode === "off" ? words.offHint : words.atStartHint}</p>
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
