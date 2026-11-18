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

export const stageHistoryTitle = "Stage history";
export const stageHistoryEntryName = "Stage history entry";
export const stageHistoryLabels = { stageId: "Stage", enteredAt: "Date" } as const;

const fields: readonly FieldDefinition[] = [
  { key: "stageId", label: stageHistoryLabels.stageId, kind: "singleOption", list: applicationStageField.list, required: true },
  { key: "enteredAt", label: stageHistoryLabels.enteredAt, kind: "date", time: true, required: true },
];

export function parseStageHistoryEntry(input: unknown, mode: "create", now: Date): FieldsResult<StageHistoryDraft>;
export function parseStageHistoryEntry(input: unknown, mode: "update", now: Date): FieldsResult<StageHistoryPatch>;
export function parseStageHistoryEntry(input: unknown, mode: EntityWriteMode, now: Date): FieldsResult<StageHistoryPatch> {
  if (!isRecord(input)) return { ok: false, message: "An entry must be an object.", errors: {} };
  const { value, errors } = parseFields(fields, input, mode, (field) => field.required === true);
  if (typeof value.enteredAt === "string" && Date.parse(value.enteredAt) > now.getTime()) {
    errors.enteredAt = `${stageHistoryLabels.enteredAt} can't be in the future.`;
  }
  return Object.keys(errors).length > 0 ? failFields(errors) : { ok: true, value: value as StageHistoryPatch };
}
