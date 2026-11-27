import type { WaitingState } from "../fixed-lists.js";

export interface StageCount {
  held: number;
  needing: number;
}

export interface StageCounts {
  counts: Readonly<Record<string, StageCount>>;
  next: string | null;
}

const needsYou: ReadonlySet<unknown> = new Set<WaitingState>(["waitingOnMe", "followUpDue"]);

export function countByStage(applications: Iterable<{ stage: unknown; waiting: unknown }>): Record<string, StageCount> {
  const counts: Record<string, StageCount> = {};
  for (const { stage, waiting } of applications) {
    if (typeof stage !== "string") continue;
    const { held, needing } = counts[stage] ?? { held: 0, needing: 0 };
    counts[stage] = { held: held + 1, needing: needing + (needsYou.has(waiting) ? 1 : 0) };
  }
  return counts;
}
