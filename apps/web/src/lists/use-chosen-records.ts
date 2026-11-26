import { type EntityRecord, type EntityType, entityTypeOf, type FilterChoice, type ListFilter, type RecordIdentity, withChosen } from "@nextrole/shared";
import { useMemo } from "react";
import { isGone } from "../api/query-client";
import { useEntities } from "../entities/api";
import type { ListData } from "./use-list-data";

interface UnlinkedChoice {
  field: string;
  type: EntityType;
  id: string;
}

const chosenKey = (field: string, id: string) => `${field}\n${id}`;

function unlinkedChoices(data: ListData | undefined, filters: readonly ListFilter[]): UnlinkedChoice[] {
  if (!data) return [];
  const unlinked = new Map<string, UnlinkedChoice>();
  for (const filter of filters) {
    if (filter.type !== "options") continue;
    const field = data.fields.find((candidate) => candidate.key === filter.field)?.field;
    const type = field?.kind === "relation" ? entityTypeOf(field.target) : undefined;
    if (!field || !type) continue;
    const linked = new Set(data.context.linked(field.key).map((choice) => choice.id));
    for (const id of filter.ids) if (!linked.has(id)) unlinked.set(chosenKey(field.key, id), { field: field.key, type, id });
  }
  return [...unlinked.values()];
}

export type Identify = (type: EntityType, record: EntityRecord) => RecordIdentity;

export function useChosenRecords(data: ListData | undefined, filters: readonly ListFilter[], identify: Identify | undefined): ListData | undefined {
  const found = unlinkedChoices(data, filters);
  const foundKey = found.map(({ field, id }) => chosenKey(field, id)).join("\n");
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on the fields and ids, not on the array.
  const unlinked = useMemo(() => found, [foundKey]);
  const reads = useEntities(unlinked);
  const readStates = reads.map((read) => `${read.status}:${read.dataUpdatedAt}`).join("\n");
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on each read's state, since `useQueries` returns a new array every render.
  return useMemo(() => {
    if (!data || unlinked.length === 0) return data;
    const chosen = new Map<string, { kept: FilterChoice[]; pending: string[] }>();
    unlinked.forEach(({ field, type, id }, index) => {
      const entry = chosen.get(field) ?? { kept: [], pending: [] };
      chosen.set(field, entry);
      const { data: record, error } = reads[index] ?? {};
      if (isGone(error)) return;
      if (record && identify) entry.kept.push({ id, name: identify(type, record).oneLine });
      else entry.pending.push(id);
    });
    return { ...data, context: withChosen(data.context, chosen) };
  }, [data, unlinked, readStates, identify]);
}
