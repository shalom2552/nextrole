import { records } from "./copy/records.js";
import { terms } from "./copy/terms.js";
import { applicationStageField } from "./entities/applications.js";
import type { FieldDefinition } from "./entity-types.js";
import { type EntityRecord, type EntityWriteMode, parseFields } from "./fields/entity-values.js";
import { dayOf, localDay } from "./lists/filters.js";
import type { Option } from "./option-lists/definition.js";
import { isOpenStage } from "./option-lists/registry.js";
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

const clockSkewMs = 60_000;

export function parseStageHistoryEntry(input: unknown, mode: "create", now: Date): FieldsResult<StageHistoryDraft>;
export function parseStageHistoryEntry(input: unknown, mode: "update", now: Date): FieldsResult<StageHistoryPatch>;
export function parseStageHistoryEntry(input: unknown, mode: EntityWriteMode, now: Date): FieldsResult<StageHistoryPatch> {
  if (!isRecord(input)) return { ok: false, message: records.stageHistory.notObjectError, errors: {} };
  const { value, errors } = parseFields(fields, input, mode, (field) => field.required === true);
  const ahead = typeof value.enteredAt === "string" ? Date.parse(value.enteredAt) - now.getTime() : 0;
  if (ahead > clockSkewMs) errors.enteredAt = records.stageHistory.futureError(stageHistoryLabels.enteredAt);
  else if (ahead > 0) value.enteredAt = now.toISOString();
  return Object.keys(errors).length > 0 ? failFields(errors) : { ok: true, value: value as StageHistoryPatch };
}

const oldestFirst = (a: StageHistoryEntry, b: StageHistoryEntry) => Date.parse(a.enteredAt) - Date.parse(b.enteredAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export type StageOption = Pick<Option, "id" | "extras">;

export function currentEntry(entries: readonly StageHistoryEntry[]): StageHistoryEntry | null {
  return entries.toSorted(oldestFirst).at(-1) ?? null;
}

export function appliedEntry(entries: readonly StageHistoryEntry[], stages: readonly StageOption[]): StageHistoryEntry | null {
  const open = new Set(stages.filter(isOpenStage).map((stage) => stage.id));
  const ordered = entries.toSorted(oldestFirst);
  return ordered[ordered.findLastIndex((entry) => open.has(entry.stageId)) + 1] ?? null;
}

export function appliedAt(entries: readonly StageHistoryEntry[], stages: readonly StageOption[]): string | null {
  return appliedEntry(entries, stages)?.enteredAt ?? null;
}

export function movedToDay(enteredAt: string, day: string, now: Date): string {
  const at = new Date(enteredAt);
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  const moved = new Date(year, month - 1, date, at.getHours(), at.getMinutes(), at.getSeconds(), at.getMilliseconds());
  return (moved > now && day === dayOf(now) ? now : moved).toISOString();
}

export interface OutOfOrder {
  must: "after" | "before";
  neighbor: StageHistoryEntry;
}

function outOfOrder(entries: readonly StageHistoryEntry[], id: string, enteredAt: string): OutOfOrder | null {
  const ordered = entries.toSorted(oldestFirst);
  const index = ordered.findIndex((entry) => entry.id === id);
  const at = Date.parse(enteredAt);
  const before = ordered[index - 1];
  const after = ordered[index + 1];
  if (before && at <= Date.parse(before.enteredAt)) return { must: "after", neighbor: before };
  if (after && at >= Date.parse(after.enteredAt)) return { must: "before", neighbor: after };
  return null;
}

export function placedAt(entries: readonly StageHistoryEntry[], id: string, enteredAt: string): string | OutOfOrder {
  const wrong = outOfOrder(entries, id, enteredAt);
  if (!wrong || localDay(wrong.neighbor.enteredAt) !== localDay(enteredAt)) return wrong ?? enteredAt;
  const beside = new Date(Date.parse(wrong.neighbor.enteredAt) + (wrong.must === "after" ? 1 : -1)).toISOString();
  return outOfOrder(entries, id, beside) ?? beside;
}
