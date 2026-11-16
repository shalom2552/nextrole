import { type RefObject, useCallback, useLayoutEffect, useMemo, useRef } from "react";

// Radix dialogs hand focus back to their own Trigger on close. Ours open from state (a menu item, a row, a picker's
// item, a route), so the dialog learns its opener from the press or key that opened it instead. It is read then, not
// as the dialog opens: by that render the menu or popover holding the item has closed, and a popover trigger drops the
// `aria-controls` that leads back to it. A pointer press is read from the press itself, since Safari does not focus a
// button on click and Radix never focuses a menu trigger opened by pointer.
const control =
  "button, a[href], input, textarea, select, [contenteditable], [tabindex], [role='menuitem'], [role='menuitemcheckbox'], [role='menuitemradio'], [role='option'], [role='combobox'], [role='tab']";

let latest: HTMLElement[] = [];
let listening = false;

// Our open dialogs by their content element, each with its opener, so a dialog opened from inside one that is closing
// with it (a picker's phone sheet) can follow that one back too.
const openers = new WeakMap<HTMLElement, RefObject<HTMLElement[]>>();

function note(event: Event) {
  const target = event.target instanceof Element ? event.target : null;
  latest = openerChain(event.type === "keydown" ? target : (target?.closest(control) ?? null));
}

// The element acted on, then the controls that outlast it: a menu's or popover's trigger, then the open dialog holding
// it and that dialog's own opener.
function openerChain(start: Element | null): HTMLElement[] {
  const chain: HTMLElement[] = [];
  let at = start;
  while (at instanceof HTMLElement && !chain.includes(at)) {
    chain.push(at);
    at = layerTrigger(at);
  }
  const last = chain.at(-1);
  const holder = findHolder(last);
  if (holder && holder !== last) chain.push(holder);
  if (holder) chain.push(...(openers.get(holder)?.current ?? []));
  return chain;
}

function layerTrigger(element: Element): Element | null {
  const menu = element.closest("[role='menu']");
  if (menu) {
    const label = menu.getAttribute("aria-labelledby");
    if (label) return document.getElementById(label);
    return menu.closest("[data-slot='context-menu-content']") ? document.querySelector("[data-slot='context-menu-trigger'][data-state='open']") : null;
  }
  const id = element.closest("[data-radix-popper-content-wrapper]")?.firstElementChild?.id;
  return id ? ([...document.querySelectorAll("[aria-controls]")].find((trigger) => trigger.getAttribute("aria-controls") === id) ?? null) : null;
}

function findHolder(element: HTMLElement | undefined): HTMLElement | null {
  for (let at = element ?? null; at; at = at.parentElement) {
    if (openers.has(at)) return at;
  }
  return null;
}

// Focusing a text field raises a phone's keyboard, and on desktop puts the caret in a field the user left.
function takesText(element: HTMLElement): boolean {
  if (element.isContentEditable || element instanceof HTMLTextAreaElement) return true;
  if (element instanceof HTMLInputElement) return !["button", "checkbox", "radio", "submit", "reset", "range", "color", "file", "image"].includes(element.type);
  return false;
}

export function useReturnFocus(open: boolean) {
  const opener = useRef<HTMLElement[]>([]);
  useLayoutEffect(() => {
    if (!listening) {
      document.addEventListener("pointerdown", note, true);
      document.addEventListener("keydown", note, true);
      listening = true;
    }
    if (!open) return;
    // A focused control other than the one pressed wins: a screen reader activates a control with no press or key the
    // page sees. Safari leaves focus on a panel holding the pressed button, or on the page; a field keeps it while a
    // button beside it is pressed.
    const active = document.activeElement;
    const focusedControl = active instanceof HTMLElement && active !== document.body && !takesText(active);
    const pressedInside = latest[0] !== undefined && active?.contains(latest[0]);
    opener.current = focusedControl && !pressedInside ? openerChain(active) : latest;
  }, [open]);

  // The first of the opener's chain still on the page that takes focus, else the page's main panel.
  const restore = useCallback(() => {
    const candidates = [...opener.current, document.querySelector("main")];
    for (const candidate of candidates) {
      if (!(candidate instanceof HTMLElement) || !candidate.isConnected || takesText(candidate)) continue;
      candidate.focus({ preventScroll: true });
      if (document.activeElement === candidate) return;
    }
  }, []);

  const content = useCallback((node: HTMLElement | null) => {
    if (node) openers.set(node, opener);
  }, []);

  // `ref` goes on the dialog's content, `onCloseAutoFocus` on a Radix content. Radix's own fallback would focus what had
  // focus as the dialog opened, a text field too, so it is always replaced.
  return useMemo(
    () => ({
      restore,
      ref: content,
      onCloseAutoFocus: (event: Event) => {
        event.preventDefault();
        restore();
      },
    }),
    [restore, content],
  );
}
