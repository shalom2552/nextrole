import { article, capitalized, count, quote } from "./format.js";
import { type Noun, terms } from "./terms.js";

const hows = { added: "added", deleted: "deleted", changed: "changed", edited: "edited", reordered: "reordered" } as const;
const moves = { undo: "undo", redo: "redo" } as const;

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
  changed: (what: string, of: string) => `${what} of ${quote(of)} changed`,
  partOf: (what: string, of: string, how: "added" | "deleted") => `${what} of ${quote(of)} ${hows[how]}`,
  nowIs: (what: string, of: string, to: string) => `${what} of ${quote(of)} is now ${quote(to)}`,
  set: (what: string, of: string, to: string) => `${quote(of)}: ${what} ${to}`,
  changedWhole: (what: string, how: "changed" | "edited" | "reordered") => `${what} ${hows[how]}`,
  addedTo: (name: string, list: string) => `${quote(name)} added to ${list}`,
  isNow: (field: string, kind: string) => `${terms.fieldType.title.one} of ${quote(field)} is now ${kind}`,
  linked: (from: string, to: string) => `${quote(from)} added to ${quote(to)}`,
  unlinked: (from: string, to: string) => `${quote(from)} removed from ${quote(to)}`,
  linkChanged: (what: Noun, from: string, to: string) => `${capitalized(what.sentence.one)} of ${quote(from)} at ${quote(to)} changed`,
  typeFields: (type: Noun) => `${capitalized(type.sentence.one)} ${terms.field.sentence.many}`,

  settingValue: { on: "on", off: "off", none: "none" },

  undo: {
    undoneToast: (label: string) => `Undone: ${label}`,
    redoneToast: (label: string) => `Redone: ${label}`,
    refusedToast: (move: keyof typeof moves, label: string, reason: string) => `Can’t ${moves[move]}: ${label}. ${reason}`,
    alreadyUndoneToast: (label: string) => `Already undone: ${label}`,
    goneError: "That change is too old or doesn’t exist.",
    nothingToUndoError: "Nothing to undo.",
    nothingToRedoError: "Nothing to redo.",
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
