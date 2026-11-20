import { bulkLimit } from "@nextrole/shared";
import { useCallback, useEffect, useMemo, useState } from "react";

export interface Selection {
  // In the order shown.
  ids: readonly string[];
  has: (id: string) => boolean;
  // Picking stops at the most one action takes: a row past that stays unpicked, and Select all picks the first rows
  // up to it and reads as checked once that many are picked.
  toggle: (id: string) => void;
  all: boolean | "some";
  setAll: (on: boolean) => void;
  clear: () => void;
}

const none: ReadonlySet<string> = new Set();
const noRows: readonly string[] = [];

// The rows picked on a list, by id, in `shown` order. A row that stops showing (a search, a filter, an undo, a delete
// elsewhere) leaves the selection for good, so an action never touches a record the user cannot see. A view switch
// clears it; leaving the page drops it with the list.
export function useSelection(shown: readonly string[] | undefined, view: string | null): Selection {
  const [picked, setPicked] = useState(none);
  const [pickedIn, setPickedIn] = useState(view);
  if (pickedIn !== view) {
    setPickedIn(view);
    setPicked(none);
  }
  const order = shown ?? noRows;
  const ids = useMemo(() => order.filter((id) => picked.has(id)), [order, picked]);
  // Dropped from the state too, so a row a filter hid stays unpicked once the filter goes.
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

  return { ids, has, toggle, all: ids.length === 0 ? false : ids.length >= Math.min(order.length, bulkLimit) || "some", setAll, clear };
}
