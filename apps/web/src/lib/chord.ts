import { copy } from "@nextrole/shared";

export interface Chord {
  key: string;
  mod?: true;
  ctrl?: true;
  shift?: true;
}

export const onMac = (): boolean => /Mac|iPhone|iPad|iPod/.test(navigator.platform);

const keyNames: Record<string, string> = {
  arrowup: copy.app.commands.keys.up,
  arrowdown: copy.app.commands.keys.down,
  enter: copy.app.commands.keys.enter,
  escape: copy.app.commands.keys.escape,
};

export function ariaKeys(chord: Chord, mac: boolean): string {
  return [...(chord.mod ? [mac ? "Meta" : "Control"] : []), ...(chord.ctrl ? ["Control"] : []), ...(chord.shift ? ["Shift"] : []), chord.key.toUpperCase()].join("+");
}

export function chordParts(chord: Chord, mac: boolean): string[] {
  const words = copy.app.commands.keys;
  const key = keyNames[chord.key] ?? chord.key.toUpperCase();
  if (mac) return [...(chord.ctrl ? [words.macCtrl] : []), ...(chord.shift ? [words.macShift] : []), ...(chord.mod ? [words.command] : []), key];
  return [...(chord.mod || chord.ctrl ? [words.ctrl] : []), ...(chord.shift ? [words.shift] : []), key];
}

const latinLetter = /^[a-z]$/;
const anyLetter = /^\p{L}$/u;
const letterKey = /^Key([A-Z])$/;

function pressedKey(event: KeyboardEvent): string {
  const key = event.key.toLowerCase();
  if (latinLetter.test(key) || !anyLetter.test(key)) return key;
  return letterKey.exec(event.code)?.[1]?.toLowerCase() ?? key;
}

export function matchesChord(event: KeyboardEvent, chord: Chord): boolean {
  if (event.altKey || pressedKey(event) !== chord.key) return false;
  const shiftMatches = event.shiftKey === Boolean(chord.shift);
  if (chord.ctrl) return event.ctrlKey && !event.metaKey && shiftMatches;
  if (chord.mod) return (event.ctrlKey || event.metaKey) && shiftMatches;
  return !event.ctrlKey && !event.metaKey && (shiftMatches || !latinLetter.test(chord.key));
}
