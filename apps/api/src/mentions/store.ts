import { entityTitle, type MentionedBy } from "@nextrole/shared";
import { eq } from "drizzle-orm";
import type { EntityStore } from "../entities/store.js";
import type { Subtitles } from "../entities/subtitles.js";
import type { JournalDb } from "../journal/journal.js";
import { mentions } from "./table.js";

export interface MentionStore {
  mentioning: (db: JournalDb, toId: string) => Promise<MentionedBy[]>;
}

export function createMentionStore(entities: readonly EntityStore[], subtitles: Subtitles): MentionStore {
  return {
    async mentioning(db, toId) {
      const rows = await db.select({ fromType: mentions.fromType, fromId: mentions.fromId }).from(mentions).where(eq(mentions.toId, toId));
      const found: MentionedBy[] = [];
      for (const store of entities) {
        const ids = rows.filter((row) => row.fromType === store.type.slug).map((row) => row.fromId);
        const records = await store.getMany(db, ids);
        const subtitleOf = await subtitles(db, store, records);
        for (const record of records) {
          found.push({ type: store.type.slug, id: record.id, title: entityTitle(store.type, record), subtitle: subtitleOf.get(record.id) ?? null });
        }
      }
      return found.sort((a, b) => a.title.toLowerCase().localeCompare(b.title.toLowerCase()) || a.id.localeCompare(b.id));
    },
  };
}
