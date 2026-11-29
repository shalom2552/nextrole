import { type EntityRecord, entityTitle, type NoteChoices, noteType, type SourceNames } from "@nextrole/shared";
import { keepPreviousData, type UseQueryResult, useQueries, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { apiRequest } from "../api/client";
import { entitiesKey } from "../api/keys";
import { recordQuery } from "../entities/api";
import { searchPauseMs, useDebounced } from "../hooks/use-debounced";

export const noteChoicesPath = "/api/notes/choices";

export function useNoteChoices(search: string) {
  const term = useDebounced(search.trim(), searchPauseMs);
  const query = useQuery({
    queryKey: [...entitiesKey, noteType.slug, "choices", term],
    queryFn: () => apiRequest<NoteChoices>(`${noteChoicesPath}?${new URLSearchParams({ search: term })}`),
    placeholderData: keepPreviousData,
  });
  return { ...query, current: term === search.trim() && query.data !== undefined && !query.isPlaceholderData };
}

const titlesOf = (results: UseQueryResult<EntityRecord>[]): string => JSON.stringify(results.flatMap(({ data }) => (data ? [[data.id, entityTitle(noteType, data)]] : [])));

export function useNoteTitles(ids: readonly string[]): SourceNames {
  const titles = useQueries({ queries: ids.map((id) => recordQuery(noteType, id)), combine: titlesOf });
  return useMemo(() => new Map(JSON.parse(titles) as [string, string][]), [titles]);
}
