import { applicationStageField, type EntityRecord, followUpField, readDayTime, type ThreadOutlook, type WaitingFacts, waitingState } from "@nextrole/shared";
import type { ComputedReader, SharedRead } from "../entities/registration.js";
import type { StageHistories } from "../stage-history/applied.js";
import type { Thread } from "./last-contact.js";

interface WaitingReads {
  now: Date;
  quietDays: number;
  threads: ReadonlyMap<string, ThreadOutlook>;
  history?: StageHistories | undefined;
}

export function waitingFacts(record: Pick<EntityRecord, "id" | "values">, { now, quietDays, threads, history }: WaitingReads): WaitingFacts {
  const at = readDayTime(record.values[followUpField.key])?.at;
  return {
    now,
    quietDays,
    last: null,
    planned: false,
    ...threads.get(record.id),
    followUp: at ? { at } : null,
    ...(history && { stage: { stageId: record.values[applicationStageField.key], entries: history.entries.get(record.id) ?? [], stages: history.stages } }),
  };
}

export function waiting(thread: Thread, histories?: SharedRead<StageHistories>): ComputedReader {
  return async ({ records, now, settings, shared }) => {
    const reads = { now, quietDays: (await settings()).quietDays, threads: await shared(thread), history: histories && (await shared(histories)) };
    return new Map(records.map((record) => [record.id, waitingState(waitingFacts(record, reads))]));
  };
}
