import { type Settings, type SettingsPatch, settingDefaults, settingDefinitions, settingsPairErrors } from "@nextrole/shared";
import { eq } from "drizzle-orm";
import type { Db } from "../db/database.js";
import { settings } from "../db/schema.js";
import { updateChanged } from "../db/update.js";
import { Refusal } from "../errors.js";
import { type JournalReader, type JournalTx, withoutJournal } from "../journal/journal.js";

export interface SettingsStore {
  get: () => Promise<Settings>;
  read: (db: JournalReader) => Promise<Settings>;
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
    async read(reader) {
      const [row] = await reader.select().from(settings);
      return row ? toSettings(row) : settingDefaults;
    },
    async update(tx, patch) {
      const row = await ensureRow();
      await updateChanged(tx, settings, row.id, patch);
      const [updated] = await tx.select().from(settings).where(eq(settings.id, row.id));
      if (!updated) throw new Error("the settings row is gone");
      const merged = toSettings(updated);
      const errors = settingsPairErrors(merged, Object.keys(patch));
      const [message] = Object.values(errors);
      if (message) throw new Refusal(400, message, errors);
      return merged;
    },
  };
}
