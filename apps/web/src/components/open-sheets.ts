import { SharedValue, useAnyCounted, useCountWhile } from "@/lib/shared-value";

function markedOnRoot(attribute: string): SharedValue<number> {
  const count = new SharedValue(0);
  count.subscribe(() => document.documentElement.toggleAttribute(attribute, count.get() > 0));
  return count;
}

const bottomBars = markedOnRoot("data-bottom-bar-shown");
const formBars = markedOnRoot("data-form-bar-shown");
const sheets = new SharedValue(0);

export function useMarkBottomBarShown(shown: boolean) {
  useCountWhile(bottomBars, shown);
}

export function useMarkFormBarShown() {
  useCountWhile(formBars, true);
}

export function useBottomBarShown(): boolean {
  return useAnyCounted(bottomBars);
}

export function useMarkSheetOpen(open: boolean) {
  useCountWhile(sheets, open);
}

export const sheetOpen = (): boolean => sheets.get() > 0;

export const bottomBarShown = (): boolean => bottomBars.get() > 0;
