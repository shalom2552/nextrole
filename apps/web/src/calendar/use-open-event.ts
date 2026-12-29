import type { ExternalCalendarEvent } from "@nextrole/shared";
import { useCallback, useMemo, useState } from "react";
import { eventOn } from "./layout";

export function useOpenEvent(events: readonly ExternalCalendarEvent[], days: readonly string[], timeZone: string) {
  const [id, setId] = useState<string | null>(null);
  const event = useMemo(() => (id === null ? null : (events.find((one) => one.id === id && eventOn(one, days, timeZone)) ?? null)), [id, events, days, timeZone]);
  if (id !== null && event === null) setId(null);
  const open = useCallback((opened: ExternalCalendarEvent) => setId(opened.id), []);
  const close = useCallback(() => setId(null), []);
  return { event, open, close };
}
