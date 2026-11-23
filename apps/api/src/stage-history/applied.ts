import { appliedAt, openStageCategory, type StageHistoryEntry, type stagesList } from "@nextrole/shared";
import { eq, inArray, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { inBatches } from "../db/batches.js";
import type { ComputedReader } from "../entities/registration.js";
import { stages } from "../option-lists/parts.js";
import type { stageHistoryTable } from "./table.js";

const { category } = stages as unknown as Record<keyof typeof stagesList.extras, PgColumn>;

export function applied(history: ReturnType<typeof stageHistoryTable>): ComputedReader {
  return async (db, ids) => {
    const rows = await inBatches(ids, 1, (batch) =>
      db
        .select({ applicationId: history.applicationId, id: history.id, stageId: history.stageId, enteredAt: history.enteredAt, category: sql<string>`${category}` })
        .from(history)
        .innerJoin(stages, eq(stages.id, history.stageId))
        .where(inArray(history.applicationId, batch)),
    );
    const open = new Set(rows.flatMap((row) => (row.category === openStageCategory ? [row.stageId] : [])));
    const byApplication = new Map<string, StageHistoryEntry[]>();
    for (const { applicationId, id, stageId, enteredAt } of rows) {
      const entry = { id, stageId, enteredAt: enteredAt.toISOString() };
      const entries = byApplication.get(applicationId);
      if (entries) entries.push(entry);
      else byApplication.set(applicationId, [entry]);
    }
    return new Map([...byApplication].map(([id, entries]) => [id, appliedAt(entries, (stageId) => open.has(stageId))]));
  };
}
