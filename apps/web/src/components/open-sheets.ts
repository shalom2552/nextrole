import { useLayoutEffect, useSyncExternalStore } from "react";
import { SharedValue } from "@/lib/shared-value";

const sheets = new SharedValue(0);
const bottomBars = new SharedValue(0);
bottomBars.subscribe(() => document.documentElement.toggleAttribute("data-bottom-bar-shown", bottomBars.get() > 0));

function useMarkShown(of: SharedValue<number>, shown: boolean) {
  useLayoutEffect(() => {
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

export function useMarkBottomBarShown() {
  useMarkShown(bottomBars, true);
}

export function useBottomBarShown(): boolean {
  return useAnyShown(bottomBars);
}
