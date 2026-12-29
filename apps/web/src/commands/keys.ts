import { sidebarChord } from "@/components/ui/sidebar";
import type { Chord } from "@/lib/chord";
import { isComposingKey, isTextEntry, layerOpen } from "@/lib/key-target";

export const menuChord: Chord = { key: "k", mod: true };

export const menuKeys = {
  up: { key: "arrowup" },
  down: { key: "arrowdown" },
  ctrlUp: { key: "k", ctrl: true },
  ctrlDown: { key: "j", ctrl: true },
  run: { key: "enter" },
  close: { key: "escape" },
} as const satisfies Record<string, Chord>;

export const ownChords = {
  undo: { key: "z", mod: true },
  redo: { key: "z", mod: true, shift: true },
  sidebar: sidebarChord,
  searchList: { key: "/" },
  saveText: { key: "enter", mod: true },
  cancelEdit: { key: "escape" },
  clearSelection: { key: "escape" },
  stopEditing: { key: "escape" },
} as const satisfies Record<string, Chord>;

export const singleKey = (key: string | undefined): Chord | undefined => (key === undefined ? undefined : { key });

export function singleKeyAllowed(event: KeyboardEvent): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.defaultPrevented || isComposingKey(event)) return false;
  return !isTextEntry(event.target) && !(event.target instanceof HTMLSelectElement) && !layerOpen();
}
