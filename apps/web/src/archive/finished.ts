import { applicationStageField, type EntityRecord, isClosedStage, type Option } from "@nextrole/shared";

export function finishedApplications(records: readonly EntityRecord[], stages: readonly Option[]): EntityRecord[] {
  const closed = new Set(stages.filter(isClosedStage).map((stage) => stage.id));
  return records.filter((record) => record.archivedAt === null && closed.has(record.values[applicationStageField.key] as string));
}

export function batchesOf<T>(items: readonly T[], size: number): T[][] {
  const batches: T[][] = [];
  for (let start = 0; start < items.length; start += size) batches.push(items.slice(start, start + size));
  return batches;
}
