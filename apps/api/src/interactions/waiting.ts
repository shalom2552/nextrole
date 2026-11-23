import { applicationStageField, followUpAt, followUpField, waitingState } from "@nextrole/shared";
import type { ComputedReader, SharedRead } from "../entities/registration.js";
import type { StageHistories } from "../stage-history/applied.js";
import type { Thread } from "./last-contact.js";

export function waiting(thread: Thread, histories?: SharedRead<StageHistories>): ComputedReader {
  return async ({ records, now, settings, shared }) => {
    const threads = await shared(thread);
    const history = histories && (await shared(histories));
    const { quietDays } = await settings();
    return new Map(
      records.map((record) => {
        const at = followUpAt(record.values[followUpField.key]);
        const state = waitingState({
          now,
          quietDays,
          last: null,
          planned: false,
          ...threads.get(record.id),
          followUp: at ? { at } : null,
          ...(history && { stage: { stageId: record.values[applicationStageField.key], entries: history.entries.get(record.id) ?? [], stages: history.stages } }),
        });
        return [record.id, state];
      }),
    );
  };
}
