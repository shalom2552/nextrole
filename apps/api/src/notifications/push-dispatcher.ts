import { buildPushMessages, dayMs, type Notification } from "@nextrole/shared";
import { inArray, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { inBatches, rowParameters } from "../db/batches.js";
import type { Db } from "../db/database.js";
import { inIdOrder } from "../db/lock-order.js";
import type { PushSender, VapidKeys } from "./push-sender.js";
import { type PushStore, pushDeliveryKey } from "./push-store.js";
import { pushDeliveries, pushSubscriptions } from "./push-table.js";

export interface PushDispatchResult {
  sent: number;
  next: string | null;
}

export interface PushDispatcher {
  dispatch: () => Promise<PushDispatchResult>;
  start: () => void;
  wake: () => void;
  stop: () => void;
}

const keptForMs = 30 * dayMs;
const minDelayMs = 1_000;
const maxDelayMs = 60_000;
const wakeDebounceMs = 250;
const maxConsecutiveFailures = 20;

const dispatchers = new WeakMap<FastifyInstance, PushDispatcher>();

export function setPushDispatcher(app: FastifyInstance, dispatcher: PushDispatcher): void {
  dispatchers.set(app, dispatcher);
}

export function pushDispatcherOf(app: FastifyInstance): PushDispatcher | undefined {
  return dispatchers.get(app);
}

export function createPushDispatcher(db: Db, store: PushStore, sender: PushSender, now: () => Date, onError?: (error: unknown) => void): PushDispatcher {
  let started = false;
  let running = false;
  let pendingWake = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let wakeTimer: ReturnType<typeof setTimeout> | null = null;

  async function dispatch(): Promise<PushDispatchResult> {
    const subscriptions = await db.select().from(pushSubscriptions);
    if (subscriptions.length === 0) return { sent: 0, next: null };

    const at = now();
    const { byZone, earliestNext } = await store.readyForZones(
      db,
      at,
      subscriptions.map((sub) => sub.timeZone),
    );
    const existingDeliveries = await db
      .select({
        id: pushDeliveries.id,
        subscriptionId: pushDeliveries.subscriptionId,
        key: pushDeliveries.key,
        cause: pushDeliveries.cause,
        deliveredAt: pushDeliveries.deliveredAt,
      })
      .from(pushDeliveries)
      .where(
        inArray(
          pushDeliveries.subscriptionId,
          subscriptions.map((sub) => sub.id),
        ),
      );
    const deliveredBySub = new Map<string, Set<string>>();
    for (const row of existingDeliveries) {
      let seen = deliveredBySub.get(row.subscriptionId);
      if (!seen) {
        seen = new Set();
        deliveredBySub.set(row.subscriptionId, seen);
      }
      seen.add(pushDeliveryKey(row.key, row.cause));
    }

    const work = subscriptions.flatMap((sub) => {
      const batch = byZone.get(sub.timeZone);
      if (!batch) return [];
      const seen = deliveredBySub.get(sub.id);
      const fresh = batch.ready.filter((notification) => !seen?.has(pushDeliveryKey(notification.key, notification.cause)));
      return fresh.length > 0 ? [{ sub, fresh, messages: buildPushMessages(fresh, { today: batch.today }, batch.unread) }] : [];
    });

    let sent = 0;
    const toRecord: { subscriptionId: string; key: string; cause: string; deliveredAt: Date }[] = [];
    const goneIds: string[] = [];
    const failedIds: string[] = [];
    const recoveredIds: string[] = [];

    if (work.length > 0) {
      const vapid: VapidKeys = await store.getConfig(db);
      await Promise.all(
        work.map(async ({ sub, fresh, messages }) => {
          let subGone = false;
          let subFailed = false;
          for (let index = 0; index < messages.length; index++) {
            const message = messages[index];
            if (!message) continue;
            const result = await sender.send(sub, message, vapid);
            if (result.ok) {
              sent++;
              const covered = messages.length === 1 && fresh.length > 1 ? fresh : [fresh[index]].filter((item): item is Notification => item !== undefined);
              for (const item of covered) toRecord.push({ subscriptionId: sub.id, key: item.key, cause: item.cause, deliveredAt: at });
            } else if (result.gone) {
              subGone = true;
              goneIds.push(sub.id);
              break;
            } else {
              subFailed = true;
              onError?.(result.error);
              break;
            }
          }
          if (!subGone && subFailed) {
            if (sub.failures + 1 >= maxConsecutiveFailures) goneIds.push(sub.id);
            else failedIds.push(sub.id);
          } else if (!subGone && sub.failures > 0) {
            recoveredIds.push(sub.id);
          }
        }),
      );
    }

    const goneSet = new Set(goneIds);
    const liveRecords = toRecord.filter((row) => !goneSet.has(row.subscriptionId));
    await inBatches(liveRecords, rowParameters(pushDeliveries), async (batch) => {
      await db.insert(pushDeliveries).values(batch).onConflictDoNothing();
    });
    await inBatches(failedIds, 1, async (batch) => {
      await db
        .update(pushSubscriptions)
        .set({ failures: sql`${pushSubscriptions.failures} + 1`, lastFailedAt: at, updatedAt: sql`now()` })
        .where(inIdOrder(pushSubscriptions, inArray(pushSubscriptions.id, batch)));
    });
    await inBatches(recoveredIds, 1, async (batch) => {
      await db
        .update(pushSubscriptions)
        .set({ failures: 0, lastFailedAt: null, updatedAt: sql`now()` })
        .where(inIdOrder(pushSubscriptions, inArray(pushSubscriptions.id, batch)));
    });
    await inBatches(goneIds, 1, async (batch) => {
      await db.delete(pushSubscriptions).where(inIdOrder(pushSubscriptions, inArray(pushSubscriptions.id, batch)));
    });

    const cutoff = at.getTime() - keptForMs;
    const subById = new Map(subscriptions.map((sub) => [sub.id, sub]));
    const staleDeliveryIds = existingDeliveries
      .filter((row) => {
        if (goneSet.has(row.subscriptionId) || row.deliveredAt.getTime() >= cutoff) return false;
        const sub = subById.get(row.subscriptionId);
        const active = sub ? byZone.get(sub.timeZone)?.derivedKeys : undefined;
        return !active?.has(pushDeliveryKey(row.key, row.cause));
      })
      .map((row) => row.id);
    await inBatches(staleDeliveryIds, 1, async (batch) => {
      await db.delete(pushDeliveries).where(inIdOrder(pushDeliveries, inArray(pushDeliveries.id, batch)));
    });

    return { sent, next: earliestNext };
  }

  function clearTimers() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (wakeTimer) {
      clearTimeout(wakeTimer);
      wakeTimer = null;
    }
  }

  function schedule(delayMs: number) {
    if (!started) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void runTick();
    }, delayMs);
    timer.unref?.();
  }

  async function runTick() {
    if (!started) return;
    if (running) {
      pendingWake = true;
      return;
    }
    running = true;
    let nextDelay = maxDelayMs;
    try {
      const { next } = await dispatch();
      if (next !== null) {
        const until = Date.parse(next) - now().getTime();
        nextDelay = Math.min(maxDelayMs, Math.max(minDelayMs, until));
      }
    } catch (error) {
      onError?.(error);
    } finally {
      running = false;
      if (started) {
        if (pendingWake) {
          pendingWake = false;
          schedule(wakeDebounceMs);
        } else {
          schedule(nextDelay);
        }
      }
    }
  }

  return {
    dispatch,
    start() {
      if (started) return;
      started = true;
      schedule(minDelayMs);
    },
    wake() {
      if (!started) return;
      if (running) {
        pendingWake = true;
        return;
      }
      if (wakeTimer) clearTimeout(wakeTimer);
      wakeTimer = setTimeout(() => {
        wakeTimer = null;
        void runTick();
      }, wakeDebounceMs);
      wakeTimer.unref?.();
    },
    stop() {
      started = false;
      pendingWake = false;
      clearTimers();
    },
  };
}
