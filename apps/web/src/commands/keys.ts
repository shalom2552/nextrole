import { copy } from "@nextrole/shared";
import { isComposingKey, isTextEntry, layerOpen } from "@/lib/key-target";

export interface Chord {
  key: string;
  mod?: true;
  shift?: true;
}

export const menuChord: Chord = { key: "k", mod: true };

export const ownChords = {
  undo: { key: "z", mod: true },
  redo: { key: "z", mod: true, shift: true },
  sidebar: { key: "b", mod: true },
  searchList: { key: "/" },
} as const satisfies Record<string, Chord>;

export const singleKey = (key: string | undefined): Chord | undefined => (key === undefined ? undefined : { key });

export const onMac = (): boolean => /Mac|iPhone|iPad|iPod/.test(navigator.platform);

export function chordParts(chord: Chord, mac: boolean): string[] {
  const words = copy.app.commands.keys;
  const key = chord.key.toUpperCase();
  if (mac) return [...(chord.shift ? [words.macShift] : []), ...(chord.mod ? [words.command] : []), key];
  return [...(chord.mod ? [words.ctrl] : []), ...(chord.shift ? [words.shift] : []), key];
}

export function matchesChord(event: KeyboardEvent, chord: Chord): boolean {
  if (event.altKey || event.key.toLowerCase() !== chord.key) return false;
  if (!chord.mod) return !event.ctrlKey && !event.metaKey;
  return (event.ctrlKey || event.metaKey) && event.shiftKey === Boolean(chord.shift);
}

export function singleKeyAllowed(event: KeyboardEvent): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.defaultPrevented || isComposingKey(event)) return false;
  return !isTextEntry(event.target) && !(event.target instanceof HTMLSelectElement) && !layerOpen();
}
