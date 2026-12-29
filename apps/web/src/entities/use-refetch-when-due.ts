import { clockSkewMs, type EntityRecord, soonestFollowUp } from "@nextrole/shared";
import { type QueryKey, type UseQueryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";
import { apiRequest } from "../api/client";

const longestTimer = 2_147_483_647;
const settle = 1000;

export function useRefetchWhenDue(records: readonly EntityRecord[] | undefined, refetch: () => unknown) {
  const next = useMemo(() => (records ? soonestFollowUp(records, Date.now()) : null), [records]);
  useRefetchAt(next, refetch);
}

export function useRefetchAt(next: number | null, refetch: () => unknown) {
  const latest = useRef(refetch);
  latest.current = refetch;
  useEffect(() => {
    if (next === null) return;
    const wait = next - Date.now();
    const waits = wait + settle > longestTimer ? [longestTimer] : [wait + settle, Math.min(wait + clockSkewMs, longestTimer)];
    const timers = waits.map((ms) => setTimeout(() => latest.current(), ms));
    return () => {
      for (const timer of timers) clearTimeout(timer);
    };
  }, [next]);
}

type TimedReadOptions<Data> = Pick<UseQueryOptions<Data, Error, Data, QueryKey>, "enabled" | "placeholderData" | "select"> & { kept?: (answer: Data, before: Data | undefined) => Data };

export function useQueryRefetchedAtNext<Data extends { next: string | null }>(queryKey: QueryKey, path: string, { kept, ...options }: TimedReadOptions<Data> = {}) {
  const queryClient = useQueryClient();
  const query = useQuery({
    ...options,
    queryKey,
    queryFn: async () => {
      const answer = await apiRequest<Data>(path);
      return kept ? kept(answer, queryClient.getQueryData<Data>(queryKey)) : answer;
    },
  });
  const next = query.data?.next;
  useRefetchAt(typeof next === "string" ? Date.parse(next) : null, () => queryClient.invalidateQueries({ queryKey }, { cancelRefetch: false }));
  return query;
}
