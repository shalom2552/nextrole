import { useCallback, useLayoutEffect, useMemo, useRef } from "react";

// Radix dialogs hand focus back to their own Trigger on close. Ours open from state (a menu item, a row, a page
// action) with no Trigger, so focus fell to the page. This keeps what had focus as the dialog opened and returns to it.
// A layout effect runs before the dialog's focus scope moves focus inside.
export function useReturnFocus(open: boolean) {
  const opener = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (open && document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
      opener.current = openerOf(document.activeElement);
    }
  }, [open]);

  const restore = useCallback((): boolean => {
    const target = opener.current;
    opener.current = null;
    if (!target?.isConnected) return false;
    target.focus({ preventScroll: true });
    return true;
  }, []);

  // For a Radix content's `onCloseAutoFocus`: keeps Radix's own handling when the opener is gone.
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

// A menu item is gone once its menu closes; the button that opened the menu, which labels it, stays.
function openerOf(element: HTMLElement): HTMLElement {
  const menu = element.closest("[role='menu']");
  const trigger = menu && document.getElementById(menu.getAttribute("aria-labelledby") ?? "");
  return trigger ?? element;
}
