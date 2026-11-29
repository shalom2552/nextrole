import { copy, type EntityRecord } from "@nextrole/shared";
import { cn } from "@/lib/utils";
import { formatInstant, formatInstantDay, formatShortInstant } from "../entities/fields/day";
import { useToday } from "../hooks/use-today";

const words = copy.records.notes;

export const editedText = (record: Pick<EntityRecord, "updatedAt">, today: string) => words.edited(formatShortInstant(record.updatedAt, today));

export function EditedLine({ record, className }: { record: Pick<EntityRecord, "updatedAt" | "createdAt">; className?: string }) {
  const exact = [words.edited(formatInstant(record.updatedAt)), words.created(formatInstantDay(record.createdAt))].join(copy.common.separator);
  return (
    <p data-slot="note-edited" title={exact} className={cn("text-caption text-faint", className)}>
      <span aria-hidden>{editedText(record, useToday())}</span>
      <span className="sr-only">{exact}</span>
    </p>
  );
}
