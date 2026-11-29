import { useEffect, useState } from "react";

const searchPauseMs = 150;

export function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

interface SearchAnswer {
  data: unknown;
  isPlaceholderData: boolean;
}

export function useSettledSearch(search: string) {
  const term = useDebounced(search.trim(), searchPauseMs);
  return { term, isCurrent: (query: SearchAnswer) => term === search.trim() && query.data !== undefined && !query.isPlaceholderData };
}
