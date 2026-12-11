import { expect, test } from "vitest";
import { type ChangeKind, changeToast, undoToasts } from "./change-toasts.js";
import { copy } from "./copy/index.js";
import { blockType } from "./entities/blocks.js";
import { noteType } from "./entities/notes.js";
import { taskType } from "./entities/tasks.js";
import { doneNoun } from "./fields/done.js";

const { terms } = copy;

test("a plain edit and a save of what is on screen show no toast; a gesture, a tick, a bulk write and a change whose old state leaves the screen show one with Undo", () => {
  const quiet = (Object.keys(undoToasts) as ChangeKind[]).filter((kind) => !undoToasts[kind]);
  expect(quiet).toEqual(["edited", "saved"]);
  expect(changeToast({ kind: "edited" })).toBeNull();
  expect(changeToast({ kind: "saved" })).toBeNull();
  for (const kind of ["moved", "resized", "added", "reordered", "done", "reopened", "archived", "restored", "deleted", "changed"] as const) {
    expect(changeToast({ kind, thing: terms.block })).not.toBeNull();
  }
});

test("the words are the thing, then what happened, in sentence case, with no name, value or time", () => {
  expect(changeToast({ kind: "moved", thing: blockType.labels })).toBe("Block moved");
  expect(changeToast({ kind: "resized", thing: blockType.labels })).toBe("Block resized");
  expect(changeToast({ kind: "added", thing: blockType.labels })).toBe("Block added");
  expect(changeToast({ kind: "done", thing: doneNoun(taskType) })).toBe("Task done");
  expect(changeToast({ kind: "reopened", thing: doneNoun(taskType) })).toBe("Task reopened");
  expect(changeToast({ kind: "done", thing: doneNoun(noteType) })).toBe("Reminder done");
  expect(changeToast({ kind: "pinned", thing: noteType.labels })).toBe("Note pinned");
  expect(changeToast({ kind: "moved", thing: terms.application })).toBe("Application moved");
  expect(changeToast({ kind: "archived", thing: terms.contact })).toBe("Contact archived");
  expect(changeToast({ kind: "removed", thing: terms.link })).toBe("Link removed");
});

test("a reorder names the whole set, and a bulk write counts what it wrote", () => {
  expect(changeToast({ kind: "reordered", thing: terms.widget })).toBe("Widgets reordered");
  expect(changeToast({ kind: "reordered", thing: terms.stage })).toBe("Stages reordered");
  expect(changeToast({ kind: "done", thing: terms.task, n: 3 })).toBe("3 tasks done");
  expect(changeToast({ kind: "deleted", thing: terms.contact, n: 1 })).toBe("1 contact deleted");
  expect(changeToast({ kind: "changed", thing: terms.application, n: 12 })).toBe("12 applications changed");
});
