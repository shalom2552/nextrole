import { useEffect, useSyncExternalStore } from "react";

let openSheets = 0;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function change(by: number) {
  openSheets += by;
  for (const listener of listeners) listener();
}

// Keyed on `open`, not on mounting: a closing sheet stays mounted through its animation, and a toast shown as it closes belongs at the bottom.
export function useMarkSheetOpen(open: boolean) {
  useEffect(() => {
    if (!open) return;
    change(1);
    return () => change(-1);
  }, [open]);
}

export function useSheetOpen(): boolean {
  return useSyncExternalStore(subscribe, () => openSheets > 0);
}
