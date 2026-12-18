import { copy, type Noun } from "./copy/index.js";

const { toast } = copy.changes;

type Worded = keyof typeof toast.verbs;

type Quiet = "edited" | "saved";

export type ChangeKind = Worded | Quiet;

export const undoToasts: Readonly<Record<ChangeKind, boolean>> = {
  edited: false,
  saved: false,
  added: true,
  changed: true,
  moved: true,
  resized: true,
  reordered: true,
  madeDefault: true,
  done: true,
  reopened: true,
  pushed: true,
  pinned: true,
  unpinned: true,
  duplicated: true,
  archived: true,
  restored: true,
  deleted: true,
  removed: true,
  hidden: true,
};

export type Said =
  | { kind: Quiet }
  | {
      kind: Worded;
      thing: Noun;
      n?: number;
      note?: string;
    };

const isQuiet = (said: Said): said is { kind: Quiet } => !undoToasts[said.kind];

export function changeToast(said: Said): string | null {
  if (isQuiet(said)) return null;
  const { kind, thing, n } = said;
  const verb = toast.verbs[kind];
  if (n !== undefined && n !== 1) return toast.counted(n, thing, verb);
  return kind === "reordered" ? toast.all(thing, verb) : toast.one(thing, verb);
}
