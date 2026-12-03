const nonTextInputs = new Set(["checkbox", "radio", "button", "submit", "reset", "range", "color", "file", "image"]);

export function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement) return true;
  return target instanceof HTMLInputElement && !nonTextInputs.has(target.type);
}

export const isComposingKey = (event: KeyboardEvent): boolean => event.isComposing || event.keyCode === 229;

export const openLayer =
  "[role=dialog], [role=alertdialog], [role=menu], [role=listbox], [data-slot=widget-overlay], [data-slot=side-panel][data-state=open]";

export const layerOpen = (): boolean => document.querySelector(openLayer) !== null;
