import type { EntityRecord, EntityType } from "@nextrole/shared";
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../api/client";
import { entitiesKey } from "../api/keys";

export interface RecordHit {
  type: string;
  record: EntityRecord;
}

interface RecordSearch {
  q: string;
  types: readonly EntityType[];
}

const debounceMs = 150;
const pageSize = 20;

export function useRecordSearch({ q, types }: RecordSearch) {
  const term = useDebounced(q.trim(), debounceMs);
  const slugs = types.map((type) => type.slug).join(",");
  const query = useInfiniteQuery({
    queryKey: [...entitiesKey, "search", slugs, term],
    queryFn: ({ pageParam }) =>
      apiRequest<RecordHit[]>(`/api/search?${new URLSearchParams({ q: term, types: slugs, limit: String(pageSize), offset: String(pageParam) })}`),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length < pageSize ? undefined : pages.length * pageSize),
    placeholderData: keepPreviousData,
  });
  const data = useMemo(() => {
    if (!query.data) return undefined;
    const seen = new Set<string>();
    return query.data.pages.flat().filter((hit) => !seen.has(hit.record.id) && seen.add(hit.record.id));
  }, [query.data]);
  const current = term === q.trim() && query.data !== undefined && !query.isPlaceholderData;
  return { ...query, data, current };
}

function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
