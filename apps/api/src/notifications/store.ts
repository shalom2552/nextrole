import {
  currentNotifications,
  type DerivedNotification,
  deriveNotifications,
  derivingKinds,
  enabledKinds,
  type NotificationList,
  type NotificationState,
  notificationList,
} from "@nextrole/shared";
import { inArray, sql } from "drizzle-orm";
import { inBatches, rowParameters } from "../db/batches.js";
import type { JournalDb, JournalReader } from "../journal/journal.js";
import type { LoadFacts } from "./facts.js";
import { notificationStates } from "./table.js";

export interface NotificationChange {
  timeZone: string;
  items: readonly { key: string; cause: string }[] | "all";
  read?: boolean;
  dismissed?: boolean;
}

export interface NotificationStore {
  list: (db: JournalReader, timeZone: string) => Promise<NotificationList>;
  mark: (db: JournalDb, change: NotificationChange) => Promise<NotificationList>;
}

type StoredRow = typeof notificationStates.$inferSelect;

const stateOf = (row: Pick<StoredRow, "key" | "cause" | "readAt" | "dismissedAt">): NotificationState => ({
  key: row.key,
  cause: row.cause,
  read: row.readAt !== null,
  dismissed: row.dismissedAt !== null,
});

const flagged = (flag: boolean | undefined, kept: Date | null | undefined, at: Date) => (flag === undefined ? (kept ?? null) : flag ? at : null);

export function createNotificationStore(load: LoadFacts, now: () => Date): NotificationStore {
  async function derive(db: JournalReader, timeZone: string) {
    const at = now();
    const { facts, settings } = await load(db, at);
    return { at, settings, ...deriveNotifications(facts, { now: at, zone: timeZone, settings }) };
  }

  const stored = (db: JournalReader) => db.select().from(notificationStates);

  return {
    async list(db, timeZone) {
      const { derived, next } = await derive(db, timeZone);
      return notificationList(derived, next, (await stored(db)).map(stateOf));
    },

    mark(db, { timeZone, items, read, dismissed }) {
      return db.transaction(async (tx) => {
        const { at, settings, derived, next } = await derive(tx, timeZone);
        const current = new Map<string, DerivedNotification>(derived.map((notification) => [notification.key, notification]));
        const rows = new Map((await stored(tx)).map((row) => [row.key, row]));
        const written = new Map<string, Omit<StoredRow, "id" | "createdAt" | "updatedAt">>();
        for (const { key, cause } of items === "all" ? currentNotifications(derived, [...rows.values()].map(stateOf)) : items) {
          const found = current.get(key);
          if (!found || found.cause !== cause) continue;
          const row = rows.get(key);
          const kept = row?.cause === cause ? row : undefined;
          written.set(key, { key, kind: found.kind, cause, readAt: flagged(read, kept?.readAt, at), dismissedAt: flagged(dismissed, kept?.dismissedAt, at) });
        }
        await inBatches([...written.values()], rowParameters(notificationStates), async (batch) => {
          await tx
            .insert(notificationStates)
            .values(batch)
            .onConflictDoUpdate({
              target: notificationStates.key,
              set: { kind: sql`excluded.kind`, cause: sql`excluded.cause`, readAt: sql`excluded.read_at`, dismissedAt: sql`excluded.dismissed_at`, updatedAt: sql`now()` },
            });
        });
        const off = new Set<string>(derivingKinds.filter((kind) => !enabledKinds(settings).includes(kind)).map((kind) => kind.slug));
        const gone = [...rows.values()].filter((row) => !current.has(row.key) && !off.has(row.kind));
        await inBatches(gone, 1, async (batch) => {
          await tx.delete(notificationStates).where(
            inArray(
              notificationStates.id,
              batch.map((row) => row.id),
            ),
          );
        });
        for (const row of gone) rows.delete(row.key);
        const states = [...rows.values()].filter((row) => !written.has(row.key)).map(stateOf);
        return notificationList(derived, next, [...states, ...[...written.values()].map(stateOf)]);
      });
    },
  };
}
