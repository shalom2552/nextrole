import { type EntityRecord, followUpAt, followUpField } from "@nextrole/shared";
import { useEffect, useMemo, useRef } from "react";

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
  const latest = useRef(refetch);
  latest.current = refetch;
  const next = useMemo(() => (records ? nextDue(records) : null), [records]);
  useEffect(() => {
    if (next === null) return;
    const timer = setTimeout(() => latest.current(), Math.min(next - Date.now() + settle, longestTimer));
    return () => clearTimeout(timer);
  }, [next]);
}
