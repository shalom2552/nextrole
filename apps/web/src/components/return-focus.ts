import { type RefObject, useCallback, useLayoutEffect, useMemo, useRef } from "react";

const control =
  "button, a[href], input, textarea, select, [contenteditable], [tabindex], [role='menuitem'], [role='menuitemcheckbox'], [role='menuitemradio'], [role='option'], [role='combobox'], [role='tab']";

let latest: HTMLElement[] = [];
let fieldAtPress: HTMLElement | null = null;
let afterPointerDown = false;
let fresh = false;
let listening = false;

const openers = new WeakMap<HTMLElement, RefObject<HTMLElement[]>>();

function note(event: Event) {
  const target = event.target instanceof Element ? event.target : null;
  latest = openerChain(event.type === "keydown" ? target : (target?.closest(control) ?? null));
  if (event.type !== "click" || !afterPointerDown) fieldAtPress = textField(document.activeElement);
  afterPointerDown = event.type === "pointerdown";
  fresh = true;
}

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

function takesText(element: HTMLElement): boolean {
  if (element.isContentEditable || element instanceof HTMLTextAreaElement) return true;
  if (element instanceof HTMLInputElement) return !["button", "checkbox", "radio", "submit", "reset", "range", "color", "file", "image"].includes(element.type);
  return false;
}

function textField(element: Element | null): HTMLElement | null {
  return element instanceof HTMLElement && takesText(element) ? element : null;
}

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

export function pressedOpener(): HTMLElement[] {
  return [...latest];
}

export function focusLost(element: EventTarget | null): boolean {
  return element === null || element === document.body || element === document.querySelector("main");
}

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
    field.current = textField(active) ?? (fresh ? fieldAtPress : null);
    if (fresh) {
      fresh = false;
      opener.current = latest;
      return;
    }
    opener.current = active instanceof HTMLElement && active !== document.body && !takesText(active) ? openerChain(active) : [];
  }, [open]);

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
