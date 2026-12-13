import { type BlockTimes, blockValues, type EntityValues, type Reminder, reminderOf } from "@nextrole/shared";
import { newId } from "../lib/new-id";
import type { SharedValue } from "../lib/shared-value";
import type { BlockValues } from "./block-draft";

export interface NewBlock extends BlockTimes, BlockValues {
  key: string;
  name: string;
  rule: Reminder | null;
}

export interface NewBlockDraft {
  block: NewBlock;
  sent: NewBlock | null;
  created: string | null;
  error: string | null;
}

export type NewBlockDrafts = ReadonlyMap<string, NewBlockDraft>;

const valueKeys = ["color", "links", "notes"] as const;

export const startDraft = (times: BlockTimes): NewBlockDraft => ({
  block: { key: newId(), ...times, name: "", color: null, links: [], notes: null, rule: null },
  sent: null,
  created: null,
  error: null,
});

export const ruleOf = (block: NewBlock): Reminder => ({ ...(block.rule ?? reminderOf({ at: block.start, timed: true }, "never")), at: block.start });

const repeats = (block: NewBlock) => block.rule !== null && block.rule.repeat !== "never";

export const holdsInput = (block: NewBlock) => block.name.trim() !== "" || block.links.length > 0 || block.notes !== null || repeats(block);

const filled = (value: unknown) => value !== null && !(Array.isArray(value) && value.length === 0);

export function createValues(block: NewBlock): EntityValues {
  return {
    name: block.name,
    ...Object.fromEntries(valueKeys.flatMap((key) => (key === "color" || filled(block[key]) ? [[key, block[key]]] : []))),
    ...blockValues(block, block.rule),
  };
}

export function editsSince(sent: NewBlock, now: NewBlock): EntityValues | null {
  const name = now.name.trim();
  const edits: EntityValues = {
    ...(name !== "" && name !== sent.name && { name }),
    ...Object.fromEntries(valueKeys.flatMap((key) => (now[key] !== sent[key] ? [[key, now[key]]] : []))),
    ...((now.start !== sent.start || now.end !== sent.end || now.rule !== sent.rule) && blockValues(now, now.rule)),
  };
  return Object.keys(edits).length > 0 ? edits : null;
}

const sending = (draft: NewBlockDraft) => draft.sent !== null && draft.created === null;

export const anySending = (drafts: NewBlockDrafts) => [...drafts.values()].some(sending);

export const withDraft = (drafts: NewBlockDrafts, draft: NewBlockDraft): NewBlockDrafts => new Map(drafts).set(draft.block.key, draft);

export function withoutDraft(drafts: NewBlockDrafts, key: string): NewBlockDrafts {
  const next = new Map(drafts);
  next.delete(key);
  return next;
}

export const startedBeside = (drafts: NewBlockDrafts, started: NewBlockDraft): NewBlockDrafts => withDraft(new Map([...drafts].filter(([, each]) => sending(each))), started);

export const failedDraft = (drafts: NewBlockDrafts, shown: string | null): NewBlock | null =>
  [...drafts.values()].find((each) => each.error !== null && each.sent === null && each.block.key !== shown)?.block ?? null;

export function whenSent(drafts: SharedValue<NewBlockDrafts>): Promise<boolean> {
  return new Promise((resolve) => {
    const settled = () => {
      const now = [...drafts.get().values()];
      if (now.some(sending)) return false;
      resolve(!now.some((each) => each.error !== null));
      return true;
    };
    if (settled()) return;
    const stop = drafts.subscribe(() => {
      if (settled()) stop();
    });
  });
}
