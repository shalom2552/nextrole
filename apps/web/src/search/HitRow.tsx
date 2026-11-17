import { type EntityRecord, type EntityType, entityTitle, recordSubtitle } from "@nextrole/shared";
import { CommandItem } from "@/components/ui/command";
import { PickerItemName } from "../components/picker/PickerMenu";
import { listPart } from "../entities/fields/list-parts";
import { entityIcon } from "../entities/look";
import type { RecordHit } from "./api";

export const hitValue = (hit: RecordHit) => `${hit.type}:${hit.record.id}`;

interface HitRowProps {
  value: string;
  type: EntityType;
  record: EntityRecord;
  checked?: boolean;
  className: string;
  onSelect: () => void;
}

export function HitRow({ value, type, record, checked, className, onSelect }: HitRowProps) {
  const Icon = entityIcon(type);
  const title = entityTitle(type, record);
  return (
    <CommandItem value={value} data-checked={checked} onSelect={onSelect} className={className}>
      <Icon className="size-icon opacity-menu-icon" aria-hidden />
      <PickerItemName name={title} />
      <span className="min-w-0 flex-1 truncate text-muted-foreground">
        <Subtitle type={type} record={record} />
      </span>
    </CommandItem>
  );
}

function Subtitle({ type, record }: { type: EntityType; record: EntityRecord }) {
  const subtitle = recordSubtitle(type, record.values);
  const Cell = subtitle && listPart(subtitle.field)?.Cell;
  if (!subtitle || !Cell) return type.labels.singular;
  return <Cell field={subtitle.field} value={subtitle.value} plain />;
}
