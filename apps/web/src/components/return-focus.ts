import { type RefObject, useCallback, useLayoutEffect, useMemo, useRef } from "react";

// Radix dialogs hand focus back to their own Trigger on close. Ours open from state (a menu item, a row, a picker's
// item, a route), so the dialog learns its opener from the press or key that opened it instead. It is read then, not
// as the dialog opens: by that render the menu or popover holding the item has closed, and a popover trigger drops the
// `aria-controls` that leads back to it. A press is read from the press itself, since Safari does not focus a button
// on click and Radix never focuses a menu trigger opened by pointer. A click wins over the pointer press before it: its
// target is what was activated, by mouse, touch, Enter, Space or a screen reader alike.
const control =
  "button, a[href], input, textarea, select, [contenteditable], [tabindex], [role='menuitem'], [role='menuitemcheckbox'], [role='menuitemradio'], [role='option'], [role='combobox'], [role='tab']";

let latest: HTMLElement[] = [];
// The text field focus was in as that press or key came: a pointer press reads it before the press moves focus, so the
// click that follows keeps it.
let fieldAtPress: HTMLElement | null = null;
let afterPointerDown = false;
// Whether a press or key came since a dialog last opened, so `latest` is what opens the next one.
let fresh = false;
let listening = false;

// Our open dialogs by their content element, each with its opener, so a dialog opened from inside one that is closing
// with it (a picker's phone sheet) can follow that one back too.
const openers = new WeakMap<HTMLElement, RefObject<HTMLElement[]>>();

function note(event: Event) {
  const target = event.target instanceof Element ? event.target : null;
  latest = openerChain(event.type === "keydown" ? target : (target?.closest(control) ?? null));
  if (event.type !== "click" || !afterPointerDown) fieldAtPress = textField(document.activeElement);
  afterPointerDown = event.type === "pointerdown";
  fresh = true;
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

function textField(element: Element | null): HTMLElement | null {
  return element instanceof HTMLElement && takesText(element) ? element : null;
}

// Puts the caret at the end, where the user goes on typing. Inputs that keep no selection (email, number) just take focus.
function focusAtEnd(field: HTMLElement): boolean {
  field.focus({ preventScroll: true });
  if (document.activeElement !== field && !field.contains(document.activeElement)) return false;
  if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
    if (field.selectionStart !== null) field.setSelectionRange(field.value.length, field.value.length);
  } else {
    document.getSelection()?.selectAllChildren(field);
    document.getSelection()?.collapseToEnd();
  }
  return true;
}

// The press or key that opens what comes next (a dialog, a pushed view), with the controls that outlast it.
export function pressedOpener(): HTMLElement[] {
  return [...latest];
}

// Focuses the first candidate still on the page that takes focus and holds no text; false if none did.
export function focusFirst(candidates: readonly (Element | null | undefined)[]): boolean {
  for (const candidate of candidates) {
    if (!(candidate instanceof HTMLElement) || candidate === document.body || !candidate.isConnected || takesText(candidate)) continue;
    candidate.focus({ preventScroll: true });
    if (document.activeElement === candidate) return true;
  }
  return false;
}

export function useReturnFocus(open: boolean) {
  const opener = useRef<HTMLElement[]>([]);
  // Where focus was as the dialog opened: the next best place when the opener is gone by the close (a Save button that
  // left as its save landed, the app having put focus on what the dialog is about).
  const atOpen = useRef<HTMLElement | null>(null);
  const field = useRef<HTMLElement | null>(null);
  const opened = useRef(false);
  const contentNode = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!listening) {
      document.addEventListener("pointerdown", note, true);
      document.addEventListener("click", note, true);
      document.addEventListener("keydown", note, true);
      listening = true;
    }
    if (!open) return;
    opened.current = true;
    const active = document.activeElement;
    atOpen.current = active instanceof HTMLElement ? active : null;
    // Safari keeps focus in the field when a link is tapped, and a route opens with no press at all.
    field.current = textField(active) ?? (fresh ? fieldAtPress : null);
    if (fresh) {
      fresh = false;
      opener.current = latest;
      return;
    }
    // Opened by no press or key the page saw (a route): what has focus is the best guess, unless it takes text.
    opener.current = active instanceof HTMLElement && active !== document.body && !takesText(active) ? openerChain(active) : [];
  }, [open]);

  // Once per opening: the first of the opener's chain still on the page that takes focus, else where focus was as it
  // opened, else the page's main panel.
  // `toField` first tries the text field focus was in as the dialog opened, caret at the end (Keep editing).
  // Focus the app has already put somewhere outside the dialog as it closed (the row after a deleted one) stays.
  const restore = useCallback((toField = false) => {
    if (!opened.current) return;
    opened.current = false;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body && active.isConnected && !contentNode.current?.contains(active)) return;
    if (toField && field.current?.isConnected && focusAtEnd(field.current)) return;
    focusFirst([...opener.current, atOpen.current, document.querySelector("main")]);
  }, []);

  const content = useCallback((node: HTMLElement | null) => {
    if (node) {
      openers.set(node, opener);
      contentNode.current = node;
    }
  }, []);

  // `ref` goes on the dialog's content, `onCloseAutoFocus` on a Radix content. Radix's own close focuses only its
  // Trigger, which these dialogs do not have, so it would leave focus on the page; it is always replaced.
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
