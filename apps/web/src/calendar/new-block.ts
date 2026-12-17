import { type BlockTimes, blockValues, type EntityValues, type Reminder, reminderOf } from "@nextrole/shared";
import { newId } from "../lib/new-id";
import type { SharedValue } from "../lib/shared-value";
import type { BlockValues } from "./block-draft";

export interface NewBlock extends BlockTimes, BlockValues {
  key: string;
  name: string;
  rule: Reminder | null;
}

export interface DraftBlock extends BlockTimes {
  key: string;
  name: string;
}

export interface NewBlockDraft<Block extends DraftBlock = NewBlock> {
  block: Block;
  sent: Block | null;
  created: string | null;
  error: string | null;
}

export type NewBlockDrafts<Block extends DraftBlock = NewBlock> = ReadonlyMap<string, NewBlockDraft<Block>>;

const valueKeys = ["color", "links", "notes", "remind"] as const;

export const draftOf = <Block extends DraftBlock>(block: Block): NewBlockDraft<Block> => ({ block, sent: null, created: null, error: null });

export const startDraft = (times: BlockTimes): NewBlockDraft => draftOf({ key: newId(), ...times, name: "", color: null, links: [], notes: null, remind: null, rule: null });

export const ruleOf = (block: NewBlock): Reminder => ({ ...(block.rule ?? reminderOf({ at: block.start, timed: true }, "never")), at: block.start });

const repeats = (block: NewBlock) => block.rule !== null && block.rule.repeat !== "never";

export const holdsInput = (block: NewBlock) => block.name.trim() !== "" || block.links.length > 0 || block.notes !== null || block.remind !== null || repeats(block);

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

const sending = <Block extends DraftBlock>(draft: NewBlockDraft<Block>) => draft.sent !== null && draft.created === null;

export const anySending = <Block extends DraftBlock>(drafts: NewBlockDrafts<Block>) => [...drafts.values()].some(sending);

export const withDraft = <Block extends DraftBlock>(drafts: NewBlockDrafts<Block>, draft: NewBlockDraft<Block>): NewBlockDrafts<Block> => new Map(drafts).set(draft.block.key, draft);

export function withoutDraft<Block extends DraftBlock>(drafts: NewBlockDrafts<Block>, key: string): NewBlockDrafts<Block> {
  const next = new Map(drafts);
  next.delete(key);
  return next;
}

export const startedBeside = <Block extends DraftBlock>(drafts: NewBlockDrafts<Block>, started: NewBlockDraft<Block>): NewBlockDrafts<Block> =>
  withDraft(new Map([...drafts].filter(([, each]) => sending(each))), started);

export const failedDraft = <Block extends DraftBlock>(drafts: NewBlockDrafts<Block>, shown: string | null): Block | null =>
  [...drafts.values()].find((each) => each.error !== null && each.sent === null && each.block.key !== shown)?.block ?? null;

export function whenSent<Block extends DraftBlock>(drafts: SharedValue<NewBlockDrafts<Block>>): Promise<boolean> {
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
