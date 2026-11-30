import { appliedAt, type StageHistoryEntry, type StageOption, stagesList } from "@nextrole/shared";
import { inArray } from "drizzle-orm";
import { inBatches } from "../db/batches.js";
import type { ComputedReader, SharedRead } from "../entities/registration.js";
import { stages } from "../option-lists/parts.js";
import { optionOf } from "../option-lists/table.js";
import type { stageHistoryTable } from "./table.js";

export interface StageHistories {
  entries: ReadonlyMap<string, StageHistoryEntry[]>;
  stages: StageOption[];
}

type EntryRow = Pick<ReturnType<typeof stageHistoryTable>["$inferSelect"], "id" | "stageId" | "enteredAt">;

export const toEntry = ({ id, stageId, enteredAt }: EntryRow): StageHistoryEntry => ({ id, stageId, enteredAt: enteredAt.toISOString() });

export function stageHistories(history: ReturnType<typeof stageHistoryTable>): SharedRead<StageHistories> {
  return async (db, ids) => {
    const rows = await inBatches(ids, 1, (batch) =>
      db
        .select({ id: history.id, applicationId: history.applicationId, stageId: history.stageId, enteredAt: history.enteredAt })
        .from(history)
        .where(inArray(history.applicationId, batch)),
    );
    const entries = new Map<string, StageHistoryEntry[]>();
    for (const row of rows) {
      const entry = toEntry(row);
      const found = entries.get(row.applicationId);
      if (found) found.push(entry);
      else entries.set(row.applicationId, [entry]);
    }
    const held = [...new Set(rows.map((row) => row.stageId))];
    const named = held.length === 0 ? [] : await db.select().from(stages).where(inArray(stages.id, held));
    return { entries, stages: named.map((stage) => optionOf(stagesList, stage)) };
  };
}

export function applied(histories: SharedRead<StageHistories>): ComputedReader {
  return async ({ records, shared }) => {
    const { entries, stages: options } = await shared(histories);
    return new Map(records.map((record) => [record.id, appliedAt(entries.get(record.id) ?? [], options)]));
  };
}
