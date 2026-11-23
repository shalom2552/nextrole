import { appliedAt, type StageHistoryEntry, stagesList } from "@nextrole/shared";
import { eq, inArray } from "drizzle-orm";
import { inBatches } from "../db/batches.js";
import type { ComputedReader } from "../entities/registration.js";
import { stages } from "../option-lists/parts.js";
import { optionOf } from "../option-lists/table.js";
import type { stageHistoryTable } from "./table.js";

export function applied(history: ReturnType<typeof stageHistoryTable>): ComputedReader {
  return async (db, ids) => {
    const rows = await inBatches(ids, 1, (batch) =>
      db.select({ entry: history, stage: stages }).from(history).innerJoin(stages, eq(stages.id, history.stageId)).where(inArray(history.applicationId, batch)),
    );
    const options = rows.map((row) => optionOf(stagesList, row.stage));
    const byApplication = new Map<string, StageHistoryEntry[]>();
    for (const { entry: row } of rows) {
      const entry = { id: row.id, stageId: row.stageId, enteredAt: row.enteredAt.toISOString() };
      const entries = byApplication.get(row.applicationId);
      if (entries) entries.push(entry);
      else byApplication.set(row.applicationId, [entry]);
    }
    return new Map([...byApplication].map(([id, entries]) => [id, appliedAt(entries, options)]));
  };
}
