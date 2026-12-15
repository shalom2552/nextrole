import {
  type BlockTimes,
  blockType,
  blockValues,
  type EntityValues,
  type FieldDefinition,
  type OccurrenceScope,
  parseFieldValue,
  type RecordRef,
  type Reminder,
  type RichTextDoc,
  sameRule,
} from "@nextrole/shared";

export interface BlockValues {
  color: string | null;
  links: readonly RecordRef[];
  notes: RichTextDoc | null;
}

export interface BlockEdits {
  name?: string;
  color?: string | null;
  times?: BlockTimes;
  rule?: Reminder;
  links?: readonly RecordRef[];
  notes?: RichTextDoc | null;
}

export interface SavedBlock {
  name: string;
  color: string | null;
  times: BlockTimes;
  rule: Reminder;
  ruleTimes: BlockTimes;
  links: readonly RecordRef[];
  notes: RichTextDoc | null;
}

const linksField = blockType.fields.find((field) => field.key === "links") as FieldDefinition;
const notesField = blockType.fields.find((field) => field.key === "notes") as FieldDefinition;

function normalized(field: FieldDefinition, value: unknown): unknown {
  const result = parseFieldValue(field, value);
  return result.ok ? result.value : value;
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const sameValue = (field: FieldDefinition, a: unknown, b: unknown) => sameJson(a, b) || sameJson(normalized(field, a), normalized(field, b));
const sameTimes = (a: BlockTimes, b: BlockTimes) => Date.parse(a.start) === Date.parse(b.start) && Date.parse(a.end) === Date.parse(b.end);

export function pendingEdits(saved: Omit<SavedBlock, "ruleTimes">, edits: BlockEdits): BlockEdits {
  const name = edits.name?.trim();
  return {
    ...(name && name !== saved.name && { name }),
    ...(edits.color !== undefined && edits.color !== saved.color && { color: edits.color }),
    ...(edits.times && !sameTimes(edits.times, saved.times) && { times: edits.times }),
    ...(edits.rule && !sameRule(edits.rule, saved.rule) && { rule: edits.rule }),
    ...(edits.links !== undefined && !sameValue(linksField, edits.links, saved.links) && { links: edits.links }),
    ...(edits.notes !== undefined && !sameValue(notesField, edits.notes, saved.notes) && { notes: edits.notes }),
  };
}

export const hasScopedEdits = (edits: BlockEdits) => edits.name !== undefined || edits.color !== undefined || edits.times !== undefined || edits.rule !== undefined;

export function wholeEdits(edits: BlockEdits): EntityValues {
  return {
    ...(edits.links !== undefined && { links: edits.links }),
    ...(edits.notes !== undefined && { notes: edits.notes }),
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
    ...(scope !== "day" && wholeEdits(edits)),
  };
}
