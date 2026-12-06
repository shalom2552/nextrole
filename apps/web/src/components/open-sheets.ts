import { useLayoutEffect, useSyncExternalStore } from "react";
import { SharedValue } from "@/lib/shared-value";

function markedOnRoot(attribute: string): SharedValue<number> {
  const count = new SharedValue(0);
  count.subscribe(() => document.documentElement.toggleAttribute(attribute, count.get() > 0));
  return count;
}

const sheets = new SharedValue(0);
const bottomBars = markedOnRoot("data-bottom-bar-shown");
const formBars = markedOnRoot("data-form-bar-shown");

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

export function useMarkFormBarShown() {
  useMarkShown(formBars, true);
}

export function useBottomBarShown(): boolean {
  return useAnyShown(bottomBars);
}
