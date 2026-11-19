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

// The lists a type's second line picks from (an Application's Role), whose names end one-line names.
const subtitleLists: readonly OptionListDefinition[] = [
  ...new Set(
    entityTypes.flatMap((type) => {
      const field = type.fields.find((candidate) => candidate.key === type.subtitleField);
      return field?.kind === "singleOption" && isBuiltInList(field.list) ? [field.list] : [];
    }),
  ),
].map(optionListDefinition);

type Named = Pick<EntityRecord, "values" | "related"> & KnownNames;

// A one-line name ends with an option subtitle's name from its list; until the list loads it is the title alone.
function useKnownNames(): (type: EntityType, record: Named) => Named {
  const lists = useOptionLists(subtitleLists);
  return (type, record) => {
    const subtitle = type.subtitleField === undefined ? null : recordIdentity(type, record).subtitle;
    if (subtitle?.field.kind !== "singleOption") return record;
    const options = lists[subtitleLists.findIndex((list) => list.slug === subtitle.field.list)]?.data;
    return { ...record, subtitleText: options?.find((option) => option.id === subtitle.value)?.name ?? null };
  };
}

export function useRecordIdentity(): (type: EntityType, record: Named) => RecordIdentity {
  const named = useKnownNames();
  return (type, record) => recordIdentity(type, named(type, record));
}

export function useRelatedRecord(): (type: EntityType, record: Named & Pick<EntityRecord, "id">) => RelatedRecord {
  const named = useKnownNames();
  return (type, record) => relatedRecord(type, { ...named(type, record), id: record.id });
}
