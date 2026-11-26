import {
  type EntityRecord,
  type EntityType,
  isBuiltInList,
  type ListContext,
  type ListField,
  linkedRecordsOf,
  listFieldsOf,
  type Option,
  type OptionListRef,
  optionListDefinition,
  type ResolvedEntityType,
  userListDefinition,
} from "@nextrole/shared";
import { useMemo, useState } from "react";
import { allLoaded, type LoadingQuery } from "../api/query-client";
import { useResolvedType } from "../custom-fields/api";
import { useEntityList } from "../entities/api";
import { useOptionLists } from "../option-lists/api";

export interface ListData {
  type: ResolvedEntityType;
  fields: readonly ListField[];
  records: readonly EntityRecord[];
  context: ListContext;
}

const noOptions: readonly Option[] = [];

function listRefsOf(type: ResolvedEntityType): OptionListRef[] {
  const refs = type.fields.flatMap((field) => (field.kind === "singleOption" || field.kind === "multiOption" ? [field.list] : []));
  return [...new Set(refs)];
}

function useListOptions(refs: readonly OptionListRef[], lists: readonly (readonly Option[] | undefined)[]): ListContext["options"] {
  const build = () => {
    const byRef = new Map(refs.map((ref, index) => [ref, lists[index] ?? noOptions]));
    return { refs, lists, options: (list: OptionListRef) => byRef.get(list) ?? noOptions };
  };
  const [built, setBuilt] = useState(build);
  if (built.refs === refs && built.lists.length === lists.length && built.lists.every((list, index) => list === lists[index])) return built.options;
  const next = build();
  setBuilt(next);
  return next.options;
}

const noRecords: readonly EntityRecord[] = [];

export type ListShape = Pick<ListData, "type" | "fields">;

export function useListData(builtIn: EntityType): LoadingQuery<ListData> & { shape: ListShape | undefined } {
  const { type, fields: definitions } = useResolvedType(builtIn);
  const records = useEntityList(builtIn);
  const refs = useMemo(() => listRefsOf(type), [type]);
  const listDefinitions = useMemo(
    () => refs.map((ref) => (isBuiltInList(ref) ? optionListDefinition(ref) : userListDefinition({ id: ref, title: "", colored: false }))),
    [refs],
  );
  const lists = useOptionLists(listDefinitions);
  const options = useListOptions(
    refs,
    lists.map((list) => list.data),
  );
  const context = useMemo(() => ({ options, linked: linkedRecordsOf(records.data ?? noRecords) }), [options, records.data]);
  const fields = useMemo(() => listFieldsOf(type), [type]);
  const loaded = allLoaded<unknown>([records, definitions, ...lists]);
  const ready = loaded.data !== undefined;
  const data = useMemo(
    () => (ready && records.data ? { type, fields, records: records.data, context } : undefined),
    [ready, type, fields, records.data, context],
  );
  const shape = useMemo(() => (definitions.data !== undefined ? { type, fields } : undefined), [definitions.data, type, fields]);
  return { ...loaded, data, shape };
}
