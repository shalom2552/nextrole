import { type EntityRecord, interactionName, interactionType, type Option, richTextFirstLine } from "@nextrole/shared";
import type { ComponentProps, Ref } from "react";
import { formatInstant } from "../entities/fields/day";
import { LinkedRecordRow } from "../links/LinkedRecordRow";
import { interactionIcon } from "./look";

function mediumListOf(): string {
  const field = interactionType.fields.find((candidate) => candidate.key === "medium");
  if (field?.kind !== "singleOption") throw new Error("no interaction medium list");
  return field.list;
}

export const mediumList = mediumListOf();

interface InteractionRowProps {
  record: EntityRecord;
  leaveOut?: string;
  options: readonly Option[] | undefined;
  phone: boolean;
  date?: string;
  ref?: Ref<HTMLLIElement>;
  item?: ComponentProps<typeof LinkedRecordRow>["item"];
}

export function InteractionRow({ record, leaveOut, options, phone, date = formatInstant(String(record.values.occurredAt)), ref, item }: InteractionRowProps) {
  const { values } = record;
  const medium = options?.find((option) => option.id === values.medium)?.name;
  return (
    <LinkedRecordRow
      type={interactionType}
      id={record.id}
      title={interactionName(record, leaveOut)}
      subtitle={phone ? date : richTextFirstLine(values.notes) || undefined}
      note={medium}
      twoLines
      icon={interactionIcon(values.kind, values.direction)}
      trailing={phone ? undefined : <span className="truncate text-caption text-muted-foreground">{date}</span>}
      inCard
      ref={ref}
      item={item}
    />
  );
}
