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
  // A record with no subtitle shows its type's name, only where the menu mixes types: the icon already says it.
  mixed?: boolean;
  className: string;
  onSelect: () => void;
}

export function HitRow({ value, type, record, checked, mixed = true, className, onSelect }: HitRowProps) {
  const Icon = entityIcon(type);
  const title = entityTitle(type, record);
  return (
    <CommandItem value={value} data-checked={checked} onSelect={onSelect} className={className}>
      <Icon className="size-icon opacity-menu-icon" aria-hidden />
      {/* On a phone the name wraps, so the subtitle goes under it rather than squeezing it to more lines. */}
      <span className="flex min-w-0 flex-1 items-center gap-icon-label max-md:flex-col max-md:items-start max-md:gap-0">
        <PickerItemName name={title} />
        <span className="min-w-0 max-w-full flex-1 truncate text-muted-foreground max-md:text-caption">
          <Subtitle type={type} record={record} mixed={mixed} />
        </span>
      </span>
    </CommandItem>
  );
}

function Subtitle({ type, record, mixed }: { type: EntityType; record: EntityRecord; mixed: boolean }) {
  const subtitle = recordSubtitle(type, record.values);
  const Cell = subtitle && listPart(subtitle.field)?.Cell;
  if (!subtitle || !Cell) return mixed ? type.labels.singular : null;
  return <Cell field={subtitle.field} value={subtitle.value} plain />;
}
