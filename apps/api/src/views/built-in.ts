import { builtInViews } from "@nextrole/shared";
import { type JournalDb, withoutJournal } from "../journal/journal.js";
import { savedViews } from "./table.js";

export async function installBuiltInViews(db: JournalDb): Promise<void> {
  await withoutJournal(db, (tx) => tx.insert(savedViews).values([...builtInViews]).onConflictDoNothing({ target: [savedViews.entityType, savedViews.key] }));
}
