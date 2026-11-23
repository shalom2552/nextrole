import { records } from "./copy/records.js";
import { terms } from "./copy/terms.js";
import { applicationStageField } from "./entities/applications.js";
import type { FieldDefinition } from "./entity-types.js";
import { type EntityRecord, type EntityWriteMode, parseFields } from "./fields/entity-values.js";
import { type FieldsResult, failFields, isRecord } from "./parse.js";

export interface StageHistoryEntry {
  id: string;
  stageId: string;
  enteredAt: string;
}

export type StageHistoryDraft = Omit<StageHistoryEntry, "id">;
export type StageHistoryPatch = Partial<StageHistoryDraft>;

export interface StageHistoryWritten {
  entries: StageHistoryEntry[];
  record: EntityRecord;
}

export const stageHistoryLabels = { stageId: terms.stage.title.one, enteredAt: records.stageHistory.date } as const;

const fields: readonly FieldDefinition[] = [
  { key: "stageId", label: stageHistoryLabels.stageId, kind: "singleOption", list: applicationStageField.list, required: true },
  { key: "enteredAt", label: stageHistoryLabels.enteredAt, kind: "date", time: true, required: true },
];

export function parseStageHistoryEntry(input: unknown, mode: "create", now: Date): FieldsResult<StageHistoryDraft>;
export function parseStageHistoryEntry(input: unknown, mode: "update", now: Date): FieldsResult<StageHistoryPatch>;
export function parseStageHistoryEntry(input: unknown, mode: EntityWriteMode, now: Date): FieldsResult<StageHistoryPatch> {
  if (!isRecord(input)) return { ok: false, message: records.stageHistory.notObjectError, errors: {} };
  const { value, errors } = parseFields(fields, input, mode, (field) => field.required === true);
  if (typeof value.enteredAt === "string" && Date.parse(value.enteredAt) > now.getTime()) {
    errors.enteredAt = records.stageHistory.futureError(stageHistoryLabels.enteredAt);
  }
  return Object.keys(errors).length > 0 ? failFields(errors) : { ok: true, value: value as StageHistoryPatch };
}

const oldestFirst = (a: StageHistoryEntry, b: StageHistoryEntry) => Date.parse(a.enteredAt) - Date.parse(b.enteredAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function appliedEntry(entries: readonly StageHistoryEntry[], isOpen: (stageId: string) => boolean): StageHistoryEntry | null {
  const ordered = entries.toSorted(oldestFirst);
  return ordered[ordered.findLastIndex((entry) => isOpen(entry.stageId)) + 1] ?? null;
}

export function appliedAt(entries: readonly StageHistoryEntry[], isOpen: (stageId: string) => boolean): string | null {
  return appliedEntry(entries, isOpen)?.enteredAt ?? null;
}

export function movedToDay(enteredAt: string, day: string, now: Date): string {
  const at = new Date(enteredAt);
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  const moved = new Date(year, month - 1, date, at.getHours(), at.getMinutes(), at.getSeconds(), at.getMilliseconds());
  return (moved > now ? now : moved).toISOString();
}

export interface OutOfOrder {
  must: "after" | "before";
  neighbor: StageHistoryEntry;
}

export function outOfOrder(entries: readonly StageHistoryEntry[], id: string, enteredAt: string): OutOfOrder | null {
  const ordered = entries.toSorted(oldestFirst);
  const index = ordered.findIndex((entry) => entry.id === id);
  const at = Date.parse(enteredAt);
  const before = ordered[index - 1];
  const after = ordered[index + 1];
  if (before && at <= Date.parse(before.enteredAt)) return { must: "after", neighbor: before };
  if (after && at >= Date.parse(after.enteredAt)) return { must: "before", neighbor: after };
  return null;
}
