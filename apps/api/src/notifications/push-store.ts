import { currentNotifications, deriveNotifications, isPushReady, type Notification, nextPushAt, zonedDay } from "@nextrole/shared";
import { eq, sql } from "drizzle-orm";
import { inBatches, rowParameters } from "../db/batches.js";
import type { JournalDb, JournalReader, JournalTx } from "../journal/journal.js";
import type { LoadFacts } from "./facts.js";
import type { PushSender, VapidKeys } from "./push-sender.js";
import { pushConfig, pushDeliveries, pushSubscriptions } from "./push-table.js";
import { notificationStateOf } from "./store.js";
import { notificationStates } from "./table.js";

export interface PushSubscriptionInput {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  timeZone: string;
}

export interface ZoneReady {
  ready: Notification[];
  unread: number;
  today: string;
  derivedKeys: Set<string>;
}

export interface PushStore {
  getConfig: (db: JournalDb) => Promise<VapidKeys>;
  publicKey: (db: JournalDb) => Promise<string>;
  status: (db: JournalReader, endpoint: string) => Promise<{ subscribed: boolean }>;
  subscribe: (db: JournalDb, input: PushSubscriptionInput) => Promise<{ subscribed: true }>;
  unsubscribe: (db: JournalDb, endpoint: string) => Promise<{ subscribed: false }>;
  readyForZones: (db: JournalReader, at: Date, zones: Iterable<string>) => Promise<{ byZone: Map<string, ZoneReady>; earliestNext: string | null }>;
  markAllSeen: (tx: JournalTx) => Promise<void>;
}

export const pushDeliveryKey = (key: string, cause: string) => `${key}\0${cause}`;

export function createPushStore(load: LoadFacts, sender: PushSender, now: () => Date): PushStore {
  async function getConfig(db: JournalDb): Promise<VapidKeys> {
    const [existing] = await db.select().from(pushConfig).limit(1);
    if (existing) return { publicKey: existing.publicKey, privateKey: existing.privateKey, subject: existing.subject };
    const generated = sender.generateKeys();
    await db.insert(pushConfig).values(generated).onConflictDoNothing();
    const [stored] = await db.select().from(pushConfig).limit(1);
    if (!stored) throw new Error("push config missing after insert");
    return { publicKey: stored.publicKey, privateKey: stored.privateKey, subject: stored.subject };
  }

  async function readyForZones(db: JournalReader, at: Date, zones: Iterable<string>) {
    const uniqueZones = [...new Set(zones)];
    const byZone = new Map<string, ZoneReady>();
    if (uniqueZones.length === 0) return { byZone, earliestNext: null };

    const { facts, settings } = await load(db, at);
    const stateRows = await db.select().from(notificationStates);
    const states = stateRows.map(notificationStateOf);
    let earliestNext: string | null = null;

    for (const zone of uniqueZones) {
      const context = { now: at, zone, settings };
      const { derived, next } = deriveNotifications(facts, context, states);
      const current = currentNotifications(derived, states);
      const unread = current.filter((notification) => !notification.read);
      const ready = unread.filter((notification) => isPushReady(notification, context));
      const zoneNext = nextPushAt(derived, next, context);
      if (zoneNext !== null && (earliestNext === null || zoneNext < earliestNext)) earliestNext = zoneNext;
      byZone.set(zone, {
        ready,
        unread: unread.length,
        today: zonedDay(at, zone),
        derivedKeys: new Set(derived.map((notification) => pushDeliveryKey(notification.key, notification.cause))),
      });
    }
    return { byZone, earliestNext };
  }

  return {
    getConfig,
    readyForZones,
    async publicKey(db) {
      return (await getConfig(db)).publicKey;
    },
    async status(db, endpoint) {
      const [row] = await db.select({ id: pushSubscriptions.id }).from(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint)).limit(1);
      return { subscribed: row !== undefined };
    },
    subscribe(db, { endpoint, keys, timeZone }) {
      return db.transaction(async (tx) => {
        const [existing] = await tx.select({ id: pushSubscriptions.id }).from(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint)).limit(1);
        const [saved] = await tx
          .insert(pushSubscriptions)
          .values({ endpoint, p256dh: keys.p256dh, auth: keys.auth, timeZone, failures: 0, lastFailedAt: null })
          .onConflictDoUpdate({
            target: pushSubscriptions.endpoint,
            set: { p256dh: keys.p256dh, auth: keys.auth, timeZone, failures: 0, lastFailedAt: null, updatedAt: sql`now()` },
          })
          .returning({ id: pushSubscriptions.id });
        if (!existing && saved) {
          const at = now();
          const { byZone } = await readyForZones(tx, at, [timeZone]);
          const ready = byZone.get(timeZone)?.ready ?? [];
          await inBatches(ready, rowParameters(pushDeliveries), async (batch) => {
            await tx
              .insert(pushDeliveries)
              .values(batch.map((notification) => ({ subscriptionId: saved.id, key: notification.key, cause: notification.cause, deliveredAt: at })))
              .onConflictDoNothing();
          });
        }
        return { subscribed: true as const };
      });
    },
    async unsubscribe(db, endpoint) {
      await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));
      return { subscribed: false as const };
    },
    async markAllSeen(tx) {
      const subscriptions = await tx.select({ id: pushSubscriptions.id, timeZone: pushSubscriptions.timeZone }).from(pushSubscriptions);
      if (subscriptions.length === 0) return;
      const at = now();
      const { byZone } = await readyForZones(
        tx,
        at,
        subscriptions.map((sub) => sub.timeZone),
      );
      const rows = subscriptions.flatMap((sub) =>
        (byZone.get(sub.timeZone)?.ready ?? []).map((notification) => ({
          subscriptionId: sub.id,
          key: notification.key,
          cause: notification.cause,
          deliveredAt: at,
        })),
      );
      await inBatches(rows, rowParameters(pushDeliveries), async (batch) => {
        await tx.insert(pushDeliveries).values(batch).onConflictDoNothing();
      });
    },
  };
}
