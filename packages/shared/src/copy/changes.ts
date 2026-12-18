import { article, capitalized, count, list, quote } from "./format.js";
import { type Noun, terms } from "./terms.js";

const hows = { added: "added", deleted: "deleted", changed: "changed", edited: "edited", reordered: "reordered" } as const;
const moves = { undo: "undo", redo: "redo" } as const;
const followUpHows = { done: "done", set: "set" } as const;
const others = { one: "other", many: "others" };

export const changes = {
  added: (thing: Noun, name: string) => `${capitalized(thing.sentence.one)} ${quote(name)} added`,
  edited: (thing: Noun, name: string) => `${capitalized(thing.sentence.one)} ${quote(name)} edited`,
  deleted: (thing: Noun, name: string) => `${capitalized(thing.sentence.one)} ${quote(name)} deleted`,
  archived: (thing: Noun, name: string) => `${capitalized(thing.sentence.one)} ${quote(name)} archived`,
  restored: (thing: Noun, name: string) => `${capitalized(thing.sentence.one)} ${quote(name)} restored`,
  moved: (thing: Noun, name: string) => `${capitalized(thing.sentence.one)} ${quote(name)} moved`,
  onDay: (thing: Noun, name: string, day: string, how: "changed" | "deleted") => `${capitalized(thing.sentence.one)} ${quote(name)} on ${day} ${hows[how]}`,
  fromDay: (thing: Noun, name: string, day: string, how: "changed" | "deleted") => `${capitalized(thing.sentence.one)} ${quote(name)} ${hows[how]} from ${day} on`,
  allOf: (thing: Noun, name: string, how: "changed" | "deleted") => `All ${thing.sentence.many} ${quote(name)} ${hows[how]}`,
  duplicated: (thing: Noun, name: string) => `${capitalized(thing.sentence.one)} ${quote(name)} duplicated`,
  deletedCount: (n: number, things: Noun) => `${count(n, things.sentence)} deleted`,
  archivedCount: (n: number, things: Noun) => `${count(n, things.sentence)} archived`,
  restoredCount: (n: number, things: Noun) => `${count(n, things.sentence)} restored`,
  editedCount: (n: number, things: Noun) => `${count(n, things.sentence)} edited`,
  changedCount: (what: string, n: number, things: Noun, to: string | null) => `${what} of ${count(n, things.sentence)} ${to === null ? "cleared" : `is now ${quote(to)}`}`,
  renamed: (was: string, now: string) => `${quote(was)} renamed to ${quote(now)}`,
  changed: (what: string, of: string) => `${what} of ${quote(of)} changed`,
  partOf: (what: string, of: string, how: "added" | "deleted") => `${what} of ${quote(of)} ${hows[how]}`,
  removed: (what: string, of: string) => `${what} of ${quote(of)} removed`,
  nowIs: (what: string, of: string, to: string) => `${what} of ${quote(of)} is now ${quote(to)}`,
  set: (what: string, of: string, to: string) => `${quote(of)}: ${what} ${to}`,
  changedWhole: (what: string, how: "changed" | "edited" | "reordered") => `${what} ${hows[how]}`,
  addedTo: (name: string, list: string) => `${quote(name)} added to ${list}`,
  isNow: (field: string, kind: string) => `${terms.fieldType.title.one} of ${quote(field)} is now ${kind}`,
  linked: (from: string, to: string) => `${quote(from)} added to ${quote(to)}`,
  unlinked: (from: string, to: string) => `${quote(from)} removed from ${quote(to)}`,
  linkChanged: (what: Noun, from: string, to: string) => `${capitalized(what.sentence.one)} of ${quote(from)} at ${quote(to)} changed`,
  followUpWith: (names: readonly string[], rest: number, how: keyof typeof followUpHows) =>
    `${capitalized(terms.followUp.sentence.one)} with ${list([...names.map(quote), ...(rest > 0 ? [count(rest, others)] : [])], "and")} ${followUpHows[how]}`,
  typeViews: (type: Noun) => `${capitalized(type.sentence.one)} ${terms.view.sentence.many}`,
  typeFields: (type: Noun) => `${capitalized(type.sentence.one)} ${terms.field.sentence.many}`,

  settingValue: { on: "on", off: "off", none: "none" },

  toast: {
    verbs: {
      added: "added",
      changed: "changed",
      moved: "moved",
      resized: "resized",
      reordered: "reordered",
      madeDefault: "made default",
      done: "done",
      reopened: "reopened",
      pushed: "pushed",
      pinned: "pinned",
      unpinned: "unpinned",
      duplicated: "duplicated",
      archived: "archived",
      restored: "restored",
      deleted: "deleted",
      removed: "removed",
      hidden: "hidden",
    },
    one: (thing: Noun, verb: string) => `${capitalized(thing.sentence.one)} ${verb}`,
    all: (things: Noun, verb: string) => `${capitalized(things.sentence.many)} ${verb}`,
    counted: (n: number, things: Noun, verb: string) => `${count(n, things.title)} ${verb}`,
  },

  undo: {
    undone: "Undone",
    redone: "Redone",
    undoneSaid: (said: string) => `Undone: ${said}`,
    redoneSaid: (said: string) => `Redone: ${said}`,
    refusedToast: (move: keyof typeof moves, reason: string) => `Can’t ${moves[move]} this change. ${reason}`,
    alreadyUndoneToast: (label: string) => `Already undone: ${label}`,
    goneError: "That change is too old or doesn’t exist.",
    nothingToUndoError: "Nothing to undo.",
    nothingToRedoError: "Nothing to redo.",
    reasons: {
      laterChanges: "Later changes depend on it.",
      stillPointedAt: `Other ${terms.record.sentence.many} still point at it.`,
      wouldDuplicate: `It would duplicate ${article(terms.record.sentence.one)} ${terms.record.sentence.one}.`,
      changedShape: `${capitalized(terms.field.sentence.many)} have changed since.`,
      notKept: "What it changed is no longer kept.",
      changedAgain: "What it changed was changed again.",
      pointedAtGone: "What it points at was deleted.",
    },
  },
} as const;
