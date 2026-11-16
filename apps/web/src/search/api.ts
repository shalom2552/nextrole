import type { EntityRecord, EntityType } from "@jobtracker/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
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

export function useRecordSearch({ q, types }: RecordSearch) {
  const term = useDebounced(q.trim(), debounceMs);
  const slugs = types.map((type) => type.slug).join(",");
  const query = useQuery({
    queryKey: [...entitiesKey, "search", slugs, term],
    queryFn: () => apiRequest<RecordHit[]>(`/api/search?${new URLSearchParams({ q: term, types: slugs })}`),
    placeholderData: keepPreviousData,
  });
  // True only once hits for this very q arrived: not while typing, loading, showing an earlier q's hits or after a
  // failure, so nothing (no "No matches", no Create) is judged on hits that are not there. Hits a later refetch failed
  // to refresh still count.
  const current = term === q.trim() && query.data !== undefined && !query.isPlaceholderData;
  return { ...query, current };
}

function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
