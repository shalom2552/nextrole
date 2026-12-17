import { allViewKey, builtInViews, starterViews } from "@nextrole/shared";
import { type JournalDb, type JournalTx, withoutJournal } from "../journal/journal.js";
import { savedViews } from "./table.js";

export async function writeBuiltInViews(tx: JournalTx): Promise<void> {
  const rows = builtInViews.map(({ entityType, key, name, state }) => ({ entityType, key, name, state }));
  const added = await tx
    .insert(savedViews)
    .values(rows)
    .onConflictDoNothing({ target: [savedViews.entityType, savedViews.key] })
    .returning({ entityType: savedViews.entityType, key: savedViews.key });
  const newTypes = new Set(added.filter(({ key }) => key === allViewKey).map(({ entityType }) => entityType));
  const starters = starterViews.filter(({ entityType }) => newTypes.has(entityType)).map(({ entityType, name, state }, at) => ({ entityType, key: null, name, state, position: at + 1 }));
  if (starters.length > 0) await tx.insert(savedViews).values(starters).onConflictDoNothing();
}

export async function installBuiltInViews(db: JournalDb): Promise<void> {
  await withoutJournal(db, writeBuiltInViews);
}
