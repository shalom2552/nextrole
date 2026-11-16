import { useCallback, useLayoutEffect, useMemo, useRef } from "react";

// Recently focused elements, newest first. A dialog opened from a menu, or from a picker's popover or sheet, opens as
// that layer closes, so what has focus then is about to go; the element focused before it (the button that opened the
// layer) is where focus belongs once the dialog closes.
const history: HTMLElement[] = [];
const kept = 8;
let listening = false;

function remember(event: FocusEvent) {
  if (!(event.target instanceof HTMLElement)) return;
  const at = history.indexOf(event.target);
  if (at >= 0) history.splice(at, 1);
  history.unshift(event.target);
  history.length = Math.min(history.length, kept);
}

// Radix dialogs hand focus back to their own Trigger on close. Ours open from state (a menu item, a row, a page
// action) with no Trigger, so focus fell to the page. This keeps what had focus as the dialog opened, and what had it
// before, and returns to the newest of them still on the page. A layout effect runs before the dialog's focus scope
// moves focus inside.
export function useReturnFocus(open: boolean) {
  const openers = useRef<HTMLElement[]>([]);
  useLayoutEffect(() => {
    if (!listening) {
      document.addEventListener("focusin", remember, true);
      listening = true;
    }
    if (open) openers.current = [...history];
  }, [open]);

  const restore = useCallback((): boolean => {
    const target = openers.current.find((element) => element.isConnected && element !== document.body);
    openers.current = [];
    if (!target) return false;
    target.focus({ preventScroll: true });
    return true;
  }, []);

  // For a Radix content's `onCloseAutoFocus`: keeps Radix's own handling when no opener is left.
  return useMemo(
    () => ({
      restore,
      onCloseAutoFocus: (event: Event) => {
        if (restore()) event.preventDefault();
      },
    }),
    [restore],
  );
}
