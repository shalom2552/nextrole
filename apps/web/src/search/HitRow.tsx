import { type EntityRecord, type EntityType, type RecordHit, recordIdentity, isArchived } from "@nextrole/shared";
import { ArchivedMark } from "../components/ArchivedMark";
import { PickerChoiceItem, PickerItemLines, PickerLead, pickerTwoLines } from "../components/picker/PickerMenu";
import { entityIcon } from "../entities/look";
import { SubtitleCell } from "../entities/SubtitleCell";

export const hitValue = (hit: RecordHit) => `${hit.type}:${hit.record.id}`;

interface HitRowProps {
  value: string;
  type: EntityType;
  record: EntityRecord;
  checked?: boolean;
  mixed?: boolean;
  old?: boolean;
  touch: boolean;
  onSelect: () => void;
}

export function HitRow({ value, type, record, checked, mixed = true, old = false, touch, onSelect }: HitRowProps) {
  const Icon = entityIcon(type);
  const { title, subtitle } = recordIdentity(type, record);
  const twoLines = subtitle !== null || mixed;
  return (
    <PickerChoiceItem value={value} checked={checked} disabled={old} touch={touch} className={twoLines ? pickerTwoLines : undefined} lead={<PickerLead><Icon className="size-icon opacity-menu-icon" /></PickerLead>} onSelect={onSelect}>
      <PickerItemLines name={title} detail={<SubtitleCell subtitle={subtitle} values={record.values} fallback={mixed ? type.labels.title.one : null} />} />
      {isArchived(record) && <ArchivedMark />}
    </PickerChoiceItem>
  );
}
