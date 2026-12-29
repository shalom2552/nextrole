import { type MentionedBy, recordIdentity, isArchived, routineStatus } from "@nextrole/shared";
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
      const holders: Awaited<ReturnType<Relations["holding"]>> = [];
      for (const store of entities) {
        if ((await store.related(db, [toId])).size === 0) continue;
        holders.push(...(await relations.holding(db, store.type.slug, toId)));
        break;
      }
      const rows = [...mentioned, ...holders];
      const viaOf = (id: string) => [...new Set(holders.filter((holder) => holder.id === id).map((holder) => holder.field))];
      const found: MentionedBy[] = [];
      for (const store of entities) {
        const { type } = store;
        const ids = [...new Set(rows.filter((row) => row.type === type.slug).map((row) => row.id))];
        const records = (await store.getMany(db, ids, [])).filter((record) => routineStatus(record.values) !== "ended");
        const subtitleOf = await subtitles.of(db, store.type, records);
        for (const record of records) {
          found.push({ type: type.slug, id: record.id, title: recordIdentity(type, record).title, subtitle: subtitleOf.get(record.id) ?? null, via: viaOf(record.id), archived: isArchived(record) });
        }
      }
      return found.sort((a, b) => a.title.toLowerCase().localeCompare(b.title.toLowerCase()) || a.id.localeCompare(b.id));
    },
  };
}
