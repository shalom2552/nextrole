import { type Settings, type SettingsPatch, settingDefinitions } from "@jobtracker/shared";
import { eq } from "drizzle-orm";
import type { Db } from "../db/database.js";
import { settings } from "../db/schema.js";
import { type JournalTx, withoutJournal } from "../journal/journal.js";

export interface SettingsStore {
  get: () => Promise<Settings>;
  update: (tx: JournalTx, patch: SettingsPatch) => Promise<Settings>;
}

function toSettings(row: typeof settings.$inferSelect): Settings {
  return Object.fromEntries(Object.keys(settingDefinitions).map((key) => [key, row[key as keyof typeof row]])) as Settings;
}

export function createSettingsStore(db: Db): SettingsStore {
  async function ensureRow() {
    const [existing] = await db.select().from(settings);
    if (existing) return existing;
    await withoutJournal(db, (tx) => tx.insert(settings).values({}).onConflictDoNothing());
    const [created] = await db.select().from(settings);
    if (!created) throw new Error("the settings row could not be created");
    return created;
  }

  return {
    async get() {
      return toSettings(await ensureRow());
    },
    async update(tx, patch) {
      const row = await ensureRow();
      if (Object.keys(patch).length === 0) return toSettings(row);
      const [updated] = await tx.update(settings).set(patch).where(eq(settings.id, row.id)).returning();
      if (!updated) throw new Error("the settings row could not be updated");
      return toSettings(updated);
    },
  };
}
