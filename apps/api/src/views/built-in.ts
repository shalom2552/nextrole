import { builtInViews } from "@nextrole/shared";
import { type JournalDb, type JournalTx, withoutJournal } from "../journal/journal.js";
import { savedViews } from "./table.js";

export async function writeBuiltInViews(tx: JournalTx): Promise<void> {
  await tx.insert(savedViews).values([...builtInViews]).onConflictDoNothing({ target: [savedViews.entityType, savedViews.key] });
}

export async function installBuiltInViews(db: JournalDb): Promise<void> {
  await withoutJournal(db, writeBuiltInViews);
}
