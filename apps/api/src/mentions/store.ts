import { entityTitle, type MentionedBy } from "@jobtracker/shared";
import { eq } from "drizzle-orm";
import type { EntityStore } from "../entities/store.js";
import type { JournalDb } from "../journal/journal.js";
import { mentions } from "./table.js";

export interface MentionStore {
  mentioning: (db: JournalDb, toId: string) => Promise<MentionedBy[]>;
}

export function createMentionStore(entities: readonly EntityStore[]): MentionStore {
  return {
    async mentioning(db, toId) {
      const rows = await db.select({ fromType: mentions.fromType, fromId: mentions.fromId }).from(mentions).where(eq(mentions.toId, toId));
      const found: MentionedBy[] = [];
      for (const store of entities) {
        const ids = rows.filter((row) => row.fromType === store.type.slug).map((row) => row.fromId);
        for (const record of await store.getMany(db, ids)) {
          found.push({ type: store.type.slug, id: record.id, title: entityTitle(store.type, record.values) });
        }
      }
      return found.sort((a, b) => a.title.toLowerCase().localeCompare(b.title.toLowerCase()) || a.id.localeCompare(b.id));
    },
  };
}
