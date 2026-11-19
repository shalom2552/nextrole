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
  return {
    // A list that failed leaves the name as its title alone, rather than holding the page.
    settled: lists.every((list) => !list.isPending),
    withSubtitleText: (type, record) => {
      const subtitle = type.subtitleField === undefined ? null : recordIdentity(type, record).subtitle;
      if (subtitle?.field.kind !== "singleOption") return record;
      const options = lists[subtitleLists.findIndex((list) => list.slug === subtitle.field.list)]?.data;
      return { ...record, subtitleText: options?.find((option) => option.id === subtitle.value)?.name ?? null };
    },
  };
}

// Undefined until the lists an option subtitle's name comes from have loaded, so a tab title or a dialog never reads
// "Acme" and then "Acme · Engineer", and a mention never stores the short one.
export function useRecordIdentity(): ((type: EntityType, record: Named) => RecordIdentity) | undefined {
  const { withSubtitleText, settled } = useWithSubtitleText();
  return settled ? (type, record) => recordIdentity(type, withSubtitleText(type, record)) : undefined;
}

// For a record just picked or created, shown until the record's own read names it.
export function useRelatedRecord(): (type: EntityType, record: Named & Pick<EntityRecord, "id">) => RelatedRecord {
  const { withSubtitleText } = useWithSubtitleText();
  return (type, record) => relatedRecord(type, { ...withSubtitleText(type, record), id: record.id });
}
