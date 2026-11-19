import { article, capitalized, count, quote } from "./format.js";
import { type Noun, terms } from "./terms.js";

const hows = { added: "added", deleted: "deleted", changed: "changed", edited: "edited", reordered: "reordered" } as const;
const moves = { undo: "undo", redo: "redo" } as const;

// Every change's label, which is also its toast and what Undo's toast names. The thing comes first, then what happened
// to it ("Field “Founded” deleted", "Type of “Founded” is now Text"); text the user gave is in curly quotes, the app's own
// words are not. A `what` or `list` arrives named already: quoted when the user typed it, an app word in title form.
export const changes = {
  added: (thing: Noun, name: string) => `${capitalized(thing.sentence.one)} ${quote(name)} added`,
  edited: (thing: Noun, name: string) => `${capitalized(thing.sentence.one)} ${quote(name)} edited`,
  deleted: (thing: Noun, name: string) => `${capitalized(thing.sentence.one)} ${quote(name)} deleted`,
  duplicated: (thing: Noun, name: string) => `${capitalized(thing.sentence.one)} ${quote(name)} duplicated`,
  deletedCount: (n: number, things: Noun) => `${count(n, things.sentence)} deleted`,
  editedCount: (n: number, things: Noun) => `${count(n, things.sentence)} edited`,
  changedCount: (what: string, n: number, things: Noun, to: string | null) =>
    `${what} of ${count(n, things.sentence)} ${to === null ? "cleared" : `is now ${quote(to)}`}`,
  renamed: (was: string, now: string) => `${quote(was)} renamed to ${quote(now)}`,
  // A value of something named: "Kind of “Acme” changed", "“Founded” of “Acme” changed", "Color of “Red” changed".
  changed: (what: string, of: string) => `${what} of ${quote(of)} changed`,
  // A part of something named, added or gone: "Stage history entry of “Acme” deleted".
  partOf: (what: string, of: string, how: "added" | "deleted") => `${what} of ${quote(of)} ${hows[how]}`,
  // A value of something named, with its new value: "Stage of “Acme · Engineer” is now “Screening”".
  nowIs: (what: string, of: string, to: string) => `${what} of ${quote(of)} is now ${quote(to)}`,
  // A setting of something named, with its new value: "“Referrer”: Links To Organizations", "“Tags”: Allow Multiple off".
  set: (what: string, of: string, to: string) => `${quote(of)}: ${what} ${to}`,
  // Something with no one name: "Accent Color changed", "Organization fields reordered", "“Sizes” reordered".
  changedWhole: (what: string, how: "changed" | "edited" | "reordered") => `${what} ${hows[how]}`,
  addedTo: (name: string, list: string) => `${quote(name)} added to ${list}`,
  // A field's new type: "Type of “Priority” is now List".
  isNow: (field: string, kind: string) => `${terms.fieldType.title.one} of ${quote(field)} is now ${kind}`,
  linked: (from: string, to: string) => `${quote(from)} added to ${quote(to)}`,
  unlinked: (from: string, to: string) => `${quote(from)} removed from ${quote(to)}`,
  linkChanged: (what: Noun, from: string, to: string) => `${capitalized(what.sentence.one)} of ${quote(from)} at ${quote(to)} changed`,
  // The whole of a record type's fields, as a reorder names them: "Organization fields".
  typeFields: (type: Noun) => `${capitalized(type.sentence.one)} ${terms.field.sentence.many}`,

  // A field setting's new value, as `set` gives it.
  settingValue: { on: "on", off: "off", none: "none" },

  // What Undo and Redo show about a change: done, or refused and why. The label leads, so its quotes never nest.
  undo: {
    undoneToast: (label: string) => `Undone: ${label}`,
    redoneToast: (label: string) => `Redone: ${label}`,
    refusedToast: (move: keyof typeof moves, label: string, reason: string) => `Can’t ${moves[move]}: ${label}. ${reason}`,
    alreadyUndoneToast: (label: string) => `Already undone: ${label}`,
    // Not kept past its time, or never made.
    goneError: "That change is too old or doesn’t exist.",
    nothingToUndoError: "Nothing to undo.",
    nothingToRedoError: "Nothing to redo.",
    // Why an undo or redo is refused, as the reason in refusedToast.
    reasons: {
      laterChanges: "Later changes depend on it.",
      stillPointedAt: `Other ${terms.record.sentence.many} still point at it.`,
      wouldDuplicate: `It would duplicate ${article(terms.record.sentence.one)} ${terms.record.sentence.one} that exists now.`,
      changedShape: `The ${terms.field.sentence.many} of these ${terms.record.sentence.many} have changed since.`,
      notKept: "What it changed is no longer kept.",
      changedAgain: "Something it changed was changed again since.",
      pointedAtGone: "Something it points at was deleted since.",
    },
  },
} as const;
