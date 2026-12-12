import { type BlockTimes, blockValues, type EntityValues, type Reminder, reminderOf } from "@nextrole/shared";
import { newId } from "../lib/new-id";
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

const valueKeys = ["color", "application", "contact", "notes"] as const;

export const startDraft = (times: BlockTimes): NewBlockDraft => ({
  block: { key: newId(), ...times, name: "", color: null, application: null, contact: null, notes: null, rule: null },
  sent: null,
  created: null,
  error: null,
});

export const ruleOf = (block: NewBlock): Reminder => ({ ...(block.rule ?? reminderOf({ at: block.start, timed: true }, "never")), at: block.start });

const repeats = (block: NewBlock) => block.rule !== null && block.rule.repeat !== "never";

export const holdsInput = (block: NewBlock) => block.name.trim() !== "" || block.application !== null || block.contact !== null || block.notes !== null || repeats(block);

export function createValues(block: NewBlock): EntityValues {
  return {
    name: block.name,
    ...Object.fromEntries(valueKeys.flatMap((key) => (key === "color" || block[key] !== null ? [[key, block[key]]] : []))),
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
