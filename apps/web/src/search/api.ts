import type { EntityRecord, EntityType } from "@jobtracker/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";

export interface RecordHit {
  type: string;
  record: EntityRecord;
}

interface RecordSearch {
  q: string;
  types: readonly EntityType[];
}

const debounceMs = 150;

// The key starts with the entities key, so any entity write refreshes open searches too.
export function useRecordSearch({ q, types }: RecordSearch) {
  const term = useDebounced(q.trim(), debounceMs);
  const slugs = types.map((type) => type.slug).join(",");
  const query = useQuery({
    queryKey: ["entities", "search", slugs, term],
    queryFn: () => apiRequest<RecordHit[]>(`/api/search?${new URLSearchParams({ q: term, types: slugs })}`),
    placeholderData: keepPreviousData,
  });
  // False while the hits are still for an earlier q, so nothing is judged on stale hits.
  const current = term === q.trim() && !query.isPlaceholderData;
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
