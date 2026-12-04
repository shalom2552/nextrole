import type { EntityType, RecordHit } from "@nextrole/shared";
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { apiRequest } from "../api/client";
import { entitiesKey } from "../api/keys";
import { useSettledSearch } from "../hooks/use-debounced";

interface RecordSearch {
  q: string;
  types: readonly EntityType[];
  needsTerm?: boolean;
}

const pageSize = 20;

export function useRecordSearch({ q, types, needsTerm = false }: RecordSearch) {
  const { term, isCurrent } = useSettledSearch(q);
  const slugs = types.map((type) => type.slug).join(",");
  const query = useInfiniteQuery({
    queryKey: [...entitiesKey, "search", slugs, term],
    queryFn: ({ pageParam }) =>
      apiRequest<RecordHit[]>(`/api/search?${new URLSearchParams({ q: term, types: slugs, limit: String(pageSize), offset: String(pageParam) })}`),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length < pageSize ? undefined : pages.length * pageSize),
    placeholderData: keepPreviousData,
    enabled: !needsTerm || term !== "",
  });
  const data = useMemo(() => {
    if (!query.data) return undefined;
    const seen = new Set<string>();
    return query.data.pages.flat().filter((hit) => !seen.has(hit.record.id) && seen.add(hit.record.id));
  }, [query.data]);
  return { ...query, data, current: isCurrent(query) };
}
