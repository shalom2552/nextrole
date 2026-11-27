import { clockSkewMs, type EntityRecord, followUpAt, followUpField } from "@nextrole/shared";
import { type QueryKey, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";
import { apiRequest } from "../api/client";

const longestTimer = 2_147_483_647;
const settle = 1000;

function nextDue(records: readonly EntityRecord[]): number | null {
  const now = Date.now();
  let next: number | null = null;
  for (const record of records) {
    const at = followUpAt(record.values[followUpField.key]);
    const time = at === null ? Number.NaN : Date.parse(at);
    if (time > now && (next === null || time < next)) next = time;
  }
  return next;
}

export function useRefetchWhenDue(records: readonly EntityRecord[] | undefined, refetch: () => unknown) {
  const next = useMemo(() => (records ? nextDue(records) : null), [records]);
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

export function useQueryRefetchedAtNext<Data extends { next: string | null }>(queryKey: QueryKey, path: string) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey, queryFn: () => apiRequest<Data>(path) });
  const next = query.data?.next;
  useRefetchAt(typeof next === "string" ? Date.parse(next) : null, () => queryClient.invalidateQueries({ queryKey }, { cancelRefetch: false }));
  return query;
}
