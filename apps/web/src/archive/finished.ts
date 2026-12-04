import { applicationStageField, type EntityRecord, isClosedStage, type Option, isArchived } from "@nextrole/shared";

export function finishedApplications(records: readonly EntityRecord[], stages: readonly Option[]): EntityRecord[] {
  const closed = new Set(stages.filter(isClosedStage).map((stage) => stage.id));
  return records.filter((record) => !isArchived(record) && closed.has(record.values[applicationStageField.key] as string));
}
