import { bulkLimit } from "@nextrole/shared";
import { useCallback, useEffect, useMemo, useState } from "react";

export interface Selection {
  ids: readonly string[];
  has: (id: string) => boolean;
  toggle: (id: string) => void;
  all: boolean | "some";
  setAll: (on: boolean) => void;
  clear: () => void;
}

const none: ReadonlySet<string> = new Set();
const noRows: readonly string[] = [];

export function useSelection(shown: readonly string[] | undefined, view: string | null): Selection {
  const [picked, setPicked] = useState(none);
  const [pickedIn, setPickedIn] = useState(view);
  if (pickedIn !== view) {
    setPickedIn(view);
    setPicked(none);
  }
  const order = shown ?? noRows;
  const ids = useMemo(() => order.filter((id) => picked.has(id)), [order, picked]);
  useEffect(() => {
    if (ids.length !== picked.size) setPicked(new Set(ids));
  }, [ids, picked]);

  const toggle = useCallback((id: string) => {
    setPicked((before) => {
      const after = new Set(before);
      if (after.delete(id)) return after;
      return before.size < bulkLimit ? after.add(id) : before;
    });
  }, []);
  const setAll = useCallback((on: boolean) => setPicked(on ? new Set(order.slice(0, bulkLimit)) : none), [order]);
  const clear = useCallback(() => setPicked(none), []);
  const has = useMemo(() => {
    const shownPicked = new Set(ids);
    return (id: string) => shownPicked.has(id);
  }, [ids]);

  const all = ids.length === 0 ? false : ids.length >= Math.min(order.length, bulkLimit) || "some";
  return useMemo(() => ({ ids, has, toggle, all, setAll, clear }), [ids, has, toggle, all, setAll, clear]);
}
