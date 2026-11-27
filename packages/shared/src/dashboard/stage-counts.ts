import { applicationStageField } from "../entities/applications.js";
import type { EntityValues } from "../fields/entity-values.js";
import type { WaitingState } from "../fixed-lists.js";

export interface StageCount {
  applications: number;
  needing: number;
}

export interface StageCounts {
  counts: Readonly<Record<string, StageCount>>;
  next: string | null;
}

export const needingStates: ReadonlySet<WaitingState> = new Set<WaitingState>(["followUpDue", "waitingOnMe"]);

export function stageOf(values: EntityValues): string | null {
  const stage = values[applicationStageField.key];
  return typeof stage === "string" ? stage : null;
}

export function countByStage(records: Iterable<{ stage: string | null; waiting: WaitingState | null }>): Record<string, StageCount> {
  const counts: Record<string, StageCount> = {};
  for (const { stage, waiting } of records) {
    if (stage === null) continue;
    const { applications, needing } = counts[stage] ?? { applications: 0, needing: 0 };
    counts[stage] = { applications: applications + 1, needing: needing + (waiting !== null && needingStates.has(waiting) ? 1 : 0) };
  }
  return counts;
}
