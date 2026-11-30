import { type EntityRecord, type EntityType, type RecordHit, type RecordSubtitle, recordIdentity } from "@nextrole/shared";
import { PickerChoiceItem, PickerItemName, pickerTwoLines } from "../components/picker/PickerMenu";
import { listPart } from "../entities/fields/list-parts";
import { entityIcon } from "../entities/look";

export const hitValue = (hit: RecordHit) => `${hit.type}:${hit.record.id}`;

interface HitRowProps {
  value: string;
  type: EntityType;
  record: EntityRecord;
  checked?: boolean;
  mixed?: boolean;
  touch: boolean;
  onSelect: () => void;
}

export function HitRow({ value, type, record, checked, mixed = true, touch, onSelect }: HitRowProps) {
  const Icon = entityIcon(type);
  const { title, subtitle } = recordIdentity(type, record);
  const twoLines = subtitle !== null || mixed;
  return (
    <PickerChoiceItem value={value} checked={checked} touch={touch} className={twoLines ? pickerTwoLines : undefined} lead={<Icon className="size-icon opacity-menu-icon" aria-hidden />} onSelect={onSelect}>
      <span className="flex min-w-0 flex-1 items-center gap-icon-label max-md:flex-col max-md:items-start max-md:gap-0">
        <PickerItemName name={title} />
        <span className="min-w-0 max-w-full flex-1 truncate text-muted-foreground max-md:text-caption">
          <Subtitle type={type} subtitle={subtitle} values={record.values} mixed={mixed} />
        </span>
      </span>
    </PickerChoiceItem>
  );
}

function Subtitle({ type, subtitle, values, mixed }: { type: EntityType; subtitle: RecordSubtitle | null; values: EntityRecord["values"]; mixed: boolean }) {
  const Cell = subtitle && listPart(subtitle.field)?.Cell;
  if (!subtitle || !Cell) return mixed ? type.labels.title.one : null;
  return <Cell field={subtitle.field} value={subtitle.value} values={values} plain />;
}
