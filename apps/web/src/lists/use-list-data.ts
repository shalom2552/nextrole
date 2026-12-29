import {
  type EntityRecord,
  type EntityType,
  type ListContext,
  type ListField,
  linkedRecordsOf,
  listDefinitionOf,
  listFieldsOf,
  type Option,
  type OptionListRef,
  optionListRefsOf,
  type ResolvedEntityType,
} from "@nextrole/shared";
import { useMemo } from "react";
import { allLoaded, type LoadingQuery } from "../api/query-client";
import { useResolvedType } from "../custom-fields/api";
import { useArchivedList, useEntityList } from "../entities/api";
import { useSameItems } from "../hooks/use-same-items";
import { useOptionLists } from "../option-lists/api";

export interface ListData {
  type: ResolvedEntityType;
  fields: readonly ListField[];
  records: readonly EntityRecord[];
  context: ListContext;
}

const noOptions: readonly Option[] = [];

export function useListOptions(refs: readonly OptionListRef[], lists: readonly (readonly Option[] | undefined)[]): ListContext["options"] {
  const loaded = useSameItems(lists);
  return useMemo(() => {
    const byRef = new Map(refs.map((ref, index) => [ref, loaded[index] ?? noOptions]));
    return (list: OptionListRef) => byRef.get(list) ?? noOptions;
  }, [refs, loaded]);
}

export function useTypeOptions(type: ResolvedEntityType) {
  const refs = useMemo(() => optionListRefsOf(type), [type]);
  const listDefinitions = useMemo(() => refs.map(listDefinitionOf), [refs]);
  const lists = useOptionLists(listDefinitions);
  const options = useListOptions(
    refs,
    lists.map((list) => list.data),
  );
  return { options, lists };
}

const noRecords: readonly EntityRecord[] = [];

type ListShape = Pick<ListData, "type" | "fields">;

export function useListData(builtIn: EntityType, showArchived = false): LoadingQuery<ListData> & { shape: ListShape | undefined } {
  const { type, fields: definitions } = useResolvedType(builtIn);
  const live = useEntityList(builtIn, !showArchived);
  const archived = useArchivedList(builtIn, showArchived, !showArchived);
  const liveRecords = live.data;
  const archivedRecords = showArchived ? archived.data : undefined;
  const archivedFailed = showArchived && archivedRecords === undefined && archived.error !== null;
  const records = useMemo(() => (archivedFailed ? undefined : liveRecords && archivedRecords ? [...liveRecords, ...archivedRecords] : liveRecords), [archivedFailed, liveRecords, archivedRecords]);
  const { options, lists } = useTypeOptions(type);
  const context = useMemo(() => ({ options, linked: linkedRecordsOf(records ?? noRecords) }), [options, records]);
  const fields = useMemo(() => listFieldsOf(type), [type]);
  const loaded = allLoaded<unknown>([live, ...(archivedFailed ? [archived] : []), definitions, ...lists]);
  const ready = loaded.data !== undefined;
  const data = useMemo(() => (ready && records ? { type, fields, records, context } : undefined), [ready, type, fields, records, context]);
  const shape = useMemo(() => (definitions.data !== undefined ? { type, fields } : undefined), [definitions.data, type, fields]);
  return { ...loaded, data, shape };
}
