import { useEffect, useSyncExternalStore } from "react";
import { SharedValue } from "@/lib/shared-value";

const sheets = new SharedValue(0);
const bulkBars = new SharedValue(0);

function useMarkShown(of: SharedValue<number>, shown: boolean) {
  useEffect(() => {
    if (!shown) return;
    of.set(of.get() + 1);
    return () => of.set(of.get() - 1);
  }, [of, shown]);
}

const useAnyShown = (of: SharedValue<number>): boolean => useSyncExternalStore(of.subscribe, () => of.get() > 0);

export function useMarkSheetOpen(open: boolean) {
  useMarkShown(sheets, open);
}

export function useSheetOpen(): boolean {
  return useAnyShown(sheets);
}

export function useMarkBulkBarShown(shown: boolean) {
  useMarkShown(bulkBars, shown);
}

export function useBulkBarShown(): boolean {
  return useAnyShown(bulkBars);
}
