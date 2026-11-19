import { useEffect, useSyncExternalStore } from "react";

// How many of a thing that moves the toasts are showing.
class Shown {
  private count = 0;
  private readonly listeners = new Set<() => void>();
  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  readonly any = () => this.count > 0;
  change(by: number) {
    this.count += by;
    for (const listener of this.listeners) listener();
  }
}

const sheets = new Shown();
const bulkBars = new Shown();

function useMarkShown(of: Shown, shown: boolean) {
  useEffect(() => {
    if (!shown) return;
    of.change(1);
    return () => of.change(-1);
  }, [of, shown]);
}

// Keyed on `open`, not on mounting: a closing sheet stays mounted through its animation, and a toast shown as it closes belongs at the bottom.
export function useMarkSheetOpen(open: boolean) {
  useMarkShown(sheets, open);
}

export function useSheetOpen(): boolean {
  return useSyncExternalStore(sheets.subscribe, sheets.any);
}

// A list's bulk action bar sits where toasts do, so while it shows they sit above it.
export function useMarkBulkBarShown(shown: boolean) {
  useMarkShown(bulkBars, shown);
}

export function useBulkBarShown(): boolean {
  return useSyncExternalStore(bulkBars.subscribe, bulkBars.any);
}
