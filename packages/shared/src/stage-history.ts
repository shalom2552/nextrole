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
