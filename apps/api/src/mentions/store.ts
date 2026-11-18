import { type MentionedBy, recordName } from "@nextrole/shared";
import { eq } from "drizzle-orm";
import type { Relations } from "../entities/relations.js";
import type { EntityStore } from "../entities/store.js";
import type { Subtitles } from "../entities/subtitles.js";
import type { JournalDb } from "../journal/journal.js";
import { mentions } from "./table.js";

export interface MentionStore {
  mentioning: (db: JournalDb, toId: string) => Promise<MentionedBy[]>;
}

export function createMentionStore(entities: readonly EntityStore[], relations: Relations, subtitles: Subtitles): MentionStore {
  return {
    async mentioning(db, toId) {
      const mentioned = await db.select({ type: mentions.fromType, id: mentions.fromId }).from(mentions).where(eq(mentions.toId, toId));
      const holders = [];
      for (const store of entities) {
        if ((await store.titles(db, [toId])).size > 0) holders.push(...(await relations.holding(db, store.type.slug, toId)));
      }
      const rows = [...mentioned, ...holders];
      const found: MentionedBy[] = [];
      for (const store of entities) {
        const { type } = store;
        const ids = [...new Set(rows.filter((row) => row.type === type.slug).map((row) => row.id))];
        const records = await store.getMany(db, ids);
        const subtitleOf = await subtitles(db, store, records);
        // A name led by the subtitle's field (an Application's role) already says it.
        const nameSaysSubtitle = type.nameLead !== undefined && type.nameLead === type.recordPage.facts[0];
        for (const record of records) {
          found.push({ type: type.slug, id: record.id, title: recordName(type, record), subtitle: nameSaysSubtitle ? null : (subtitleOf.get(record.id) ?? null) });
        }
      }
      return found.sort((a, b) => a.title.toLowerCase().localeCompare(b.title.toLowerCase()) || a.id.localeCompare(b.id));
    },
  };
}
