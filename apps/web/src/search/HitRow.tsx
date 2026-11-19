import { type EntityRecord, type EntityType, type RecordSubtitle, recordIdentity } from "@nextrole/shared";
import { CommandItem } from "@/components/ui/command";
import { cn } from "@/lib/utils";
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
  const { title, subtitle } = recordIdentity(type, record);
  // On a phone a subtitle goes under the name, in a row as tall as every two-line row there.
  const twoLines = subtitle !== null || mixed;
  return (
    <CommandItem value={value} data-checked={checked} onSelect={onSelect} className={cn(className, twoLines && "max-md:min-h-linked-row-min")}>
      <Icon className="size-icon opacity-menu-icon" aria-hidden />
      {/* On a phone the name wraps, so the subtitle goes under it rather than squeezing it to more lines. */}
      <span className="flex min-w-0 flex-1 items-center gap-icon-label max-md:flex-col max-md:items-start max-md:gap-0">
        <PickerItemName name={title} />
        <span className="min-w-0 max-w-full flex-1 truncate text-muted-foreground max-md:text-caption">
          <Subtitle type={type} subtitle={subtitle} mixed={mixed} />
        </span>
      </span>
    </CommandItem>
  );
}

function Subtitle({ type, subtitle, mixed }: { type: EntityType; subtitle: RecordSubtitle | null; mixed: boolean }) {
  const Cell = subtitle && listPart(subtitle.field)?.Cell;
  if (!subtitle || !Cell) return mixed ? type.labels.title.one : null;
  return <Cell field={subtitle.field} value={subtitle.value} plain />;
}
