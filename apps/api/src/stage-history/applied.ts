import { appliedAt, type StageHistoryEntry, type StageOption, stagesList } from "@nextrole/shared";
import { eq, inArray } from "drizzle-orm";
import { inBatches } from "../db/batches.js";
import type { ComputedReader, SharedRead } from "../entities/registration.js";
import { stages } from "../option-lists/parts.js";
import { optionOf } from "../option-lists/table.js";
import type { stageHistoryTable } from "./table.js";

export interface StageHistories {
  entries: ReadonlyMap<string, StageHistoryEntry[]>;
  stages: StageOption[];
}

export function stageHistories(history: ReturnType<typeof stageHistoryTable>): SharedRead<StageHistories> {
  return async (db, ids) => {
    const rows = await inBatches(ids, 1, (batch) =>
      db.select({ entry: history, stage: stages }).from(history).innerJoin(stages, eq(stages.id, history.stageId)).where(inArray(history.applicationId, batch)),
    );
    const entries = new Map<string, StageHistoryEntry[]>();
    for (const { entry: row } of rows) {
      const entry = { id: row.id, stageId: row.stageId, enteredAt: row.enteredAt.toISOString() };
      const found = entries.get(row.applicationId);
      if (found) found.push(entry);
      else entries.set(row.applicationId, [entry]);
    }
    const named = new Map(rows.map((row) => [row.stage.id, row.stage]));
    return { entries, stages: [...named.values()].map((stage) => optionOf(stagesList, stage)) };
  };
}

export function applied(histories: SharedRead<StageHistories>): ComputedReader {
  return async ({ records, shared }) => {
    const { entries, stages: options } = await shared(histories);
    return new Map(records.map((record) => [record.id, appliedAt(entries.get(record.id) ?? [], options)]));
  };
}
