import {
  currentNotifications,
  dayMs,
  type DerivedNotification,
  deriveNotifications,
  enabledKinds,
  type NotificationList,
  type NotificationRef,
  type NotificationState,
  notificationKinds,
  notificationList,
  sameNotification,
} from "@nextrole/shared";
import { inArray, sql } from "drizzle-orm";
import { inBatches, rowParameters } from "../db/batches.js";
import type { JournalDb, JournalReader } from "../journal/journal.js";
import type { LoadFacts } from "./facts.js";
import { notificationStates } from "./table.js";

export interface NotificationChange {
  timeZone: string;
  items: readonly NotificationRef[] | "all";
  read?: boolean;
  dismissed?: boolean;
}

export interface NotificationStore {
  list: (db: JournalReader, timeZone: string, unreadOnly: boolean) => Promise<NotificationList>;
  mark: (db: JournalDb, change: NotificationChange) => Promise<{ list: NotificationList; marked: NotificationRef[] }>;
}

type StoredRow = typeof notificationStates.$inferSelect;

export const notificationStateOf = (row: Pick<StoredRow, "key" | "cause" | "readAt" | "dismissedAt">): NotificationState => ({
  key: row.key,
  cause: row.cause,
  read: row.readAt !== null,
  dismissed: row.dismissedAt !== null,
});

const keptForMs = 30 * dayMs;

const lastMarked = (row: StoredRow) => Math.max(...[row.readAt, row.dismissedAt].map((at) => at?.getTime() ?? Number.NEGATIVE_INFINITY));

function markedAt(flag: boolean | undefined, kept: Date | null | undefined, at: Date) {
  const was = kept ?? null;
  return flag === undefined || flag === (was !== null) ? was : flag ? at : null;
}

export function createNotificationStore(load: LoadFacts, now: () => Date): NotificationStore {
  const stored = (db: JournalReader) => db.select().from(notificationStates);

  async function derive(db: JournalReader, timeZone: string) {
    const at = now();
    const { facts, settings } = await load(db, at);
    const rows = await stored(db);
    const context = { now: at, zone: timeZone, settings };
    const rederive = (states: readonly NotificationState[]) => deriveNotifications(facts, context, states);
    return { at, settings, rows, rederive, ...rederive(rows.map(notificationStateOf)) };
  }

  return {
    async list(db, timeZone, unreadOnly) {
      const { rows, derived, next } = await derive(db, timeZone);
      return notificationList(derived, next, rows.map(notificationStateOf), unreadOnly);
    },

    mark(db, { timeZone, items, read, dismissed }) {
      return db.transaction(async (tx) => {
        const first = await derive(tx, timeZone);
        const { at, settings } = first;
        const rows = new Map(first.rows.map((row) => [row.key, row]));
        const written = new Map<string, Omit<StoredRow, "id" | "createdAt" | "updatedAt">>();
        const statesNow = () => [...[...rows.values()].filter((row) => !written.has(row.key)), ...written.values()].map(notificationStateOf);
        const sent = items === "all" ? currentNotifications(first.derived, statesNow()) : items;
        let { derived, next } = first;
        let pending = sent;
        while (pending.length > 0) {
          const current = new Map<string, DerivedNotification>(derived.map((notification) => [notification.key, notification]));
          const derivedNow = (ref: NotificationRef) => {
            const found = current.get(ref.key);
            return found && sameNotification(found, ref) ? found : undefined;
          };
          const waiting = pending.filter((ref) => !derivedNow(ref));
          if (waiting.length === pending.length) break;
          for (const ref of pending) {
            const found = derivedNow(ref);
            if (!found) continue;
            const row = rows.get(ref.key);
            const kept = row && sameNotification(row, ref) ? row : undefined;
            const readAt = markedAt(read, kept?.readAt, at);
            const dismissedAt = markedAt(dismissed, kept?.dismissedAt, at);
            if (readAt !== (kept?.readAt ?? null) || dismissedAt !== (kept?.dismissedAt ?? null)) written.set(ref.key, { key: ref.key, kind: found.kind, cause: ref.cause, readAt, dismissedAt });
          }
          pending = waiting;
          ({ derived, next } = first.rederive(statesNow()));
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
        const on = new Set<string>(enabledKinds(settings).map((kind) => kind.slug));
        const off = new Set<string>(notificationKinds.flatMap((kind) => (on.has(kind.slug) ? [] : [kind.slug])));
        const listed = new Set(derived.map((notification) => notification.key));
        const gone = [...rows.values()].filter((row) => !listed.has(row.key) && !written.has(row.key) && !off.has(row.kind) && lastMarked(row) < at.getTime() - keptForMs);
        await inBatches(gone, 1, async (batch) => {
          await tx.delete(notificationStates).where(
            inArray(
              notificationStates.id,
              batch.map((row) => row.id),
            ),
          );
        });
        for (const row of gone) rows.delete(row.key);
        return { list: notificationList(derived, next, statesNow()), marked: sent.flatMap(({ key, cause }) => (written.has(key) ? [{ key, cause }] : [])) };
      });
    },
  };
}
