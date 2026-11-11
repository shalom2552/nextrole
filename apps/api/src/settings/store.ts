import { eq } from "drizzle-orm";
import { type Settings, type SettingsPatchOf, settingDefinitions } from "@jobtracker/shared";
import type { Db } from "../db/database.js";
import { settings } from "../db/schema.js";

export interface SettingsStore {
  get: () => Promise<Settings>;
  update: (patch: SettingsPatchOf<typeof settingDefinitions>) => Promise<Settings>;
}

function toSettings(row: typeof settings.$inferSelect): Settings {
  return Object.fromEntries(Object.keys(settingDefinitions).map((key) => [key, row[key as keyof typeof row]])) as Settings;
}

export function createSettingsStore(db: Db): SettingsStore {
  async function row() {
    await db.insert(settings).values({}).onConflictDoNothing();
    const [current] = await db.select().from(settings);
    if (!current) throw new Error("the settings row could not be created");
    return current;
  }

  async function get() {
    return toSettings(await row());
  }

  return {
    get,
    async update(patch) {
      if (Object.keys(patch).length === 0) return get();
      const { id } = await row();
      const [updated] = await db.update(settings).set(patch).where(eq(settings.id, id)).returning();
      if (!updated) throw new Error("the settings row could not be updated");
      return toSettings(updated);
    },
  };
}
