export const focusLost = () => document.activeElement === null || document.activeElement === document.body || document.activeElement.closest("[inert]") !== null;

export const focusLostOrOnToast = () => focusLost() || document.activeElement?.closest("[data-sonner-toaster]") != null;

export function focusPastToast(element: HTMLElement) {
  element.focus();
  if (document.activeElement !== element) element.focus();
}
