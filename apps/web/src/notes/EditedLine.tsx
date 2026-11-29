import { copy, type EntityRecord } from "@nextrole/shared";
import { cn } from "@/lib/utils";
import { formatInstant, formatInstantDay, formatShortInstant } from "../entities/fields/day";
import { useToday } from "../hooks/use-today";

const words = copy.records.notes;

type Stamped = Pick<EntityRecord, "updatedAt" | "createdAt">;

const neverEdited = (record: Stamped) => record.updatedAt === record.createdAt;

export const editedText = (record: Stamped, today: string) =>
  neverEdited(record) ? words.created(formatShortInstant(record.createdAt, today)) : words.edited(formatShortInstant(record.updatedAt, today));

export function EditedLine({ record, className }: { record: Stamped; className?: string }) {
  const exact = neverEdited(record)
    ? words.created(formatInstant(record.createdAt))
    : [words.edited(formatInstant(record.updatedAt)), words.created(formatInstantDay(record.createdAt))].join(copy.common.separator);
  return (
    <p data-slot="note-edited" title={exact} className={cn("text-caption text-faint", className)}>
      <span aria-hidden>{editedText(record, useToday())}</span>
      <span className="sr-only">{exact}</span>
    </p>
  );
}
