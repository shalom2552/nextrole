import { type EntityRecord, type EntityType, type RecordHit, type RecordSubtitle, recordIdentity } from "@nextrole/shared";
import { ArchivedMark } from "../components/ArchivedMark";
import { PickerChoiceItem, PickerItemLines, pickerTwoLines } from "../components/picker/PickerMenu";
import { listPart } from "../entities/fields/list-parts";
import { entityIcon } from "../entities/look";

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
    <PickerChoiceItem value={value} checked={checked} disabled={old} touch={touch} className={twoLines ? pickerTwoLines : undefined} lead={<Icon className="size-icon opacity-menu-icon" aria-hidden />} onSelect={onSelect}>
      <PickerItemLines name={title} detail={<Subtitle type={type} subtitle={subtitle} values={record.values} mixed={mixed} />} />
      {record.archivedAt !== null && <ArchivedMark />}
    </PickerChoiceItem>
  );
}

function Subtitle({ type, subtitle, values, mixed }: { type: EntityType; subtitle: RecordSubtitle | null; values: EntityRecord["values"]; mixed: boolean }) {
  const Cell = subtitle && listPart(subtitle.field)?.Cell;
  if (!subtitle || !Cell) return mixed ? type.labels.title.one : null;
  return <Cell field={subtitle.field} value={subtitle.value} values={values} plain />;
}
