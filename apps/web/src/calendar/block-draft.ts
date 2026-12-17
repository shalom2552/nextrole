import { type BlockTimes, blockType, blockValues, type EntityValues, type OccurrenceScope, type RecordRef, type Reminder, type RichTextDoc, sameRule, seriesShapeOf } from "@nextrole/shared";
import { sameFieldValue } from "../entities/fields/kinds";
import { linksField, notesField } from "./block-fields";

export interface BlockValues {
  color: string | null;
  links: readonly RecordRef[];
  notes: RichTextDoc | null;
  remind: number | null;
}

export interface BlockEdits {
  name?: string;
  color?: string | null;
  times?: BlockTimes;
  rule?: Reminder;
  links?: readonly RecordRef[];
  notes?: RichTextDoc | null;
  remind?: number | null;
}

export interface SavedBlock {
  name: string;
  color: string | null;
  times: BlockTimes;
  rule: Reminder;
  ruleTimes: BlockTimes;
  links: readonly RecordRef[];
  notes: RichTextDoc | null;
  remind: number | null;
}

const { whole } = seriesShapeOf(blockType).keys;

const sameTimes = (a: BlockTimes, b: BlockTimes) => Date.parse(a.start) === Date.parse(b.start) && Date.parse(a.end) === Date.parse(b.end);

export function pendingEdits(saved: Omit<SavedBlock, "ruleTimes">, edits: BlockEdits): BlockEdits {
  const name = edits.name?.trim();
  return {
    ...(name && name !== saved.name && { name }),
    ...(edits.color !== undefined && edits.color !== saved.color && { color: edits.color }),
    ...(edits.times && !sameTimes(edits.times, saved.times) && { times: edits.times }),
    ...(edits.rule && !sameRule(edits.rule, saved.rule) && { rule: edits.rule }),
    ...(edits.links !== undefined && !sameFieldValue(linksField, edits.links, saved.links) && { links: edits.links }),
    ...(edits.notes !== undefined && !sameFieldValue(notesField, edits.notes, saved.notes) && { notes: edits.notes }),
    ...(edits.remind !== undefined && edits.remind !== saved.remind && { remind: edits.remind }),
  };
}

export const hasScopedEdits = (edits: BlockEdits) => Object.keys(edits).some((key) => !whole.includes(key));

export const wholeEdits = (edits: BlockEdits): EntityValues => Object.fromEntries(Object.entries(edits).filter(([key]) => whole.includes(key)));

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
    ...(scope !== "day" && wholeEdits(edits)),
  };
}
