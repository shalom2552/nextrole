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
    // A short page is the last; a full one may be too, and then the next comes back empty.
    getNextPageParam: (last, pages) => (last.length < pageSize ? undefined : pages.length * pageSize),
    placeholderData: keepPreviousData,
  });
  // A record added or deleted between two pages shifts the next, so one may repeat a hit.
  const data = useMemo(() => {
    if (!query.data) return undefined;
    const seen = new Set<string>();
    return query.data.pages.flat().filter((hit) => !seen.has(hit.record.id) && seen.add(hit.record.id));
  }, [query.data]);
  // True only once hits for this very q arrived: not while typing, loading, showing an earlier q's hits or after a
  // failure, so nothing (no "No matches", no Create) is judged on hits that are not there. Hits a later refetch failed
  // to refresh still count.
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
