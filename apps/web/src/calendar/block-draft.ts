import { type BlockTimes, blockValues, type EntityValues, type OccurrenceScope, type Reminder, type RichTextDoc, sameRule } from "@nextrole/shared";

export interface BlockValues {
  color: string | null;
  application: string | null;
  contact: string | null;
  notes: RichTextDoc | null;
}

export interface BlockEdits {
  name?: string;
  color?: string | null;
  times?: BlockTimes;
  rule?: Reminder;
}

export interface SavedBlock {
  name: string;
  color: string | null;
  times: BlockTimes;
  rule: Reminder;
  ruleTimes: BlockTimes;
}

const sameTimes = (a: BlockTimes, b: BlockTimes) => Date.parse(a.start) === Date.parse(b.start) && Date.parse(a.end) === Date.parse(b.end);

export function pendingEdits(saved: Omit<SavedBlock, "ruleTimes">, edits: BlockEdits): BlockEdits {
  const name = edits.name?.trim();
  return {
    ...(name && name !== saved.name && { name }),
    ...(edits.color !== undefined && edits.color !== saved.color && { color: edits.color }),
    ...(edits.times && !sameTimes(edits.times, saved.times) && { times: edits.times }),
    ...(edits.rule && !sameRule(edits.rule, saved.rule) && { rule: edits.rule }),
  };
}

export function scopesFor(occurrence: string, today: string, edits: BlockEdits = {}): readonly OccurrenceScope[] {
  const past = occurrence < today;
  if (edits.rule !== undefined) return past ? ["all"] : ["after", "all"];
  return past ? ["day", "all"] : ["day", "after", "all"];
}

export function editValues(saved: SavedBlock, edits: BlockEdits, scope: OccurrenceScope): EntityValues {
  const times = edits.times ?? (edits.rule ? saved.ruleTimes : null);
  const rule = edits.rule ?? (scope === "day" ? null : saved.rule);
  return {
    ...(edits.name !== undefined && { name: edits.name }),
    ...(edits.color !== undefined && { color: edits.color }),
    ...(times && blockValues(times, rule)),
  };
}
