import {
  type EntityRecord,
  type EntityType,
  entityTypes,
  isBuiltInList,
  type KnownNames,
  type OptionListDefinition,
  optionListDefinition,
  type RecordIdentity,
  type RelatedRecord,
  recordIdentity,
  relatedRecord,
} from "@nextrole/shared";
import { useCallback, useMemo } from "react";
import { useSameItems } from "../hooks/use-same-items";
import { useOptionLists } from "../option-lists/api";

const subtitleLists: readonly OptionListDefinition[] = [
  ...new Set(
    entityTypes.flatMap((type) => {
      const field = type.fields.find((candidate) => candidate.key === type.subtitleField);
      return field?.kind === "singleOption" && isBuiltInList(field.list) ? [field.list] : [];
    }),
  ),
].map(optionListDefinition);

type Named = Pick<EntityRecord, "values" | "related"> & KnownNames;
type WithSubtitleText = (type: EntityType, record: Named) => Named;

function useWithSubtitleText(): { withSubtitleText: WithSubtitleText; settled: boolean } {
  const lists = useOptionLists(subtitleLists);
  const options = useSameItems(lists.map((list) => list.data));
  const withSubtitleText = useCallback<WithSubtitleText>(
    (type, record) => {
      const subtitle = type.subtitleField === undefined ? null : recordIdentity(type, record).subtitle;
      if (subtitle?.field.kind !== "singleOption") return record;
      const names = options[subtitleLists.findIndex((list) => list.slug === subtitle.field.list)];
      return { ...record, subtitleText: names?.find((option) => option.id === subtitle.value)?.name ?? null };
    },
    [options],
  );
  return { settled: lists.every((list) => !list.isPending), withSubtitleText };
}

export function useRecordIdentity(): ((type: EntityType, record: Named) => RecordIdentity) | undefined {
  const { withSubtitleText, settled } = useWithSubtitleText();
  return useMemo(() => (settled ? (type: EntityType, record: Named) => recordIdentity(type, withSubtitleText(type, record)) : undefined), [settled, withSubtitleText]);
}

export function useRelatedRecord(): (type: EntityType, record: Named & Pick<EntityRecord, "id">) => RelatedRecord {
  const { withSubtitleText } = useWithSubtitleText();
  return useCallback((type, record) => relatedRecord(type, { ...withSubtitleText(type, record), id: record.id }), [withSubtitleText]);
}
