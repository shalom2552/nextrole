export const focusLost = (element: EventTarget | null = document.activeElement) =>
  !(element instanceof Element) || element === document.body || element === document.querySelector("main") || element.closest("[inert]") !== null;

export const focusLostOrOnToast = () => focusLost() || document.activeElement?.closest("[data-sonner-toaster]") != null;

export function focusPastToast(element: HTMLElement) {
  element.focus();
  if (document.activeElement !== element) element.focus();
}
