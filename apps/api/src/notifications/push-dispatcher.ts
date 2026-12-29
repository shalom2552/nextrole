import { buildPushMessages, dayMs, type Notification, type PushMessage } from "@nextrole/shared";
import { and, eq, inArray, lt } from "drizzle-orm";
import { inBatches, rowParameters } from "../db/batches.js";
import type { Db } from "../db/database.js";
import { inIdOrder } from "../db/lock-order.js";
import { runAlone } from "../db/run-alone.js";
import type { PushSender, PushSendResult, VapidKeys } from "./push-sender.js";
import { type PushStore, pushDeliveryKey, type ZoneReady } from "./push-store.js";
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
const firstRetryMs = 60_000;
const maxRetryMs = 60 * 60_000;

type Subscription = typeof pushSubscriptions.$inferSelect;

declare module "fastify" {
  interface FastifyInstance {
    pushDispatcher: PushDispatcher;
  }
}

const retryAt = ({ failures, lastFailedAt }: Pick<Subscription, "failures" | "lastFailedAt">) =>
  lastFailedAt === null ? 0 : lastFailedAt.getTime() + Math.min(maxRetryMs, firstRetryMs * 2 ** (failures - 1));

export function createPushDispatcher(db: Db, store: PushStore, sender: PushSender, now: () => Date, onError?: (error: unknown) => void): PushDispatcher {
  let started = false;
  let running = false;
  let pendingWake = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let wakeTimer: ReturnType<typeof setTimeout> | null = null;

  const heldUntil = new Map<string, number>();

  async function deliveredOf(subscriptionIds: readonly string[], keys: readonly string[]): Promise<Map<string, Set<string>>> {
    const rows = await inBatches(keys, 1, (batch) =>
      db
        .select({ subscriptionId: pushDeliveries.subscriptionId, key: pushDeliveries.key, cause: pushDeliveries.cause })
        .from(pushDeliveries)
        .where(and(inArray(pushDeliveries.subscriptionId, [...subscriptionIds]), inArray(pushDeliveries.key, batch))),
    );
    const seen = new Map(subscriptionIds.map((id) => [id, new Set<string>()]));
    for (const { subscriptionId, key, cause } of rows) seen.get(subscriptionId)?.add(pushDeliveryKey(key, cause));
    return seen;
  }

  async function sendTo(sub: Subscription, fresh: readonly Notification[], messages: readonly PushMessage[], vapid: VapidKeys, at: Date): Promise<number> {
    const delivered: Notification[] = [];
    let failed: Extract<PushSendResult, { ok: false }> | null = null;
    let sent = 0;
    for (const [index, message] of messages.entries()) {
      const result = await sender.send(sub, message, vapid);
      if (!result.ok) {
        failed = result;
        break;
      }
      sent++;
      delivered.push(...(messages.length === 1 ? fresh : fresh.slice(index, index + 1)));
    }
    if (failed?.gone) {
      await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, sub.id));
      return sent;
    }
    await db.transaction(async (tx) => {
      const [live] = await tx.select({ id: pushSubscriptions.id }).from(pushSubscriptions).where(eq(pushSubscriptions.id, sub.id)).for("update");
      if (!live) return;
      await inBatches(delivered, rowParameters(pushDeliveries), async (batch) => {
        await tx
          .insert(pushDeliveries)
          .values(batch.map(({ key, cause }) => ({ subscriptionId: sub.id, key, cause, deliveredAt: at })))
          .onConflictDoNothing();
      });
      if (!failed && sub.failures === 0) return;
      await tx
        .update(pushSubscriptions)
        .set(failed ? { failures: sub.failures + 1, lastFailedAt: at, updatedAt: at } : { failures: 0, lastFailedAt: null, updatedAt: at })
        .where(eq(pushSubscriptions.id, sub.id));
    });
    if (failed) {
      onError?.(failed.error);
      if (failed.retryAfterMs !== undefined) heldUntil.set(sub.id, at.getTime() + failed.retryAfterMs);
    }
    return sent;
  }

  async function dropStaleDeliveries(byZone: ReadonlyMap<string, ZoneReady>, at: Date) {
    const old = await db
      .select({ id: pushDeliveries.id, key: pushDeliveries.key, cause: pushDeliveries.cause, timeZone: pushSubscriptions.timeZone })
      .from(pushDeliveries)
      .innerJoin(pushSubscriptions, eq(pushSubscriptions.id, pushDeliveries.subscriptionId))
      .where(lt(pushDeliveries.deliveredAt, new Date(at.getTime() - keptForMs)));
    const stale = old.filter(({ key, cause, timeZone }) => byZone.get(timeZone)?.derivedKeys.has(pushDeliveryKey(key, cause)) === false).map(({ id }) => id);
    await inBatches(stale, 1, async (batch) => {
      await db.delete(pushDeliveries).where(inIdOrder(pushDeliveries, inArray(pushDeliveries.id, batch)));
    });
  }

  async function dispatchAlone(): Promise<PushDispatchResult> {
    const subscriptions = await db.select().from(pushSubscriptions);
    if (subscriptions.length === 0) return { sent: 0, next: null };

    const at = now();
    const { byZone, earliestNext } = await store.readyForZones(
      db,
      at,
      subscriptions.map((sub) => sub.timeZone),
    );
    const readyKeys = new Set([...byZone.values()].flatMap(({ ready }) => ready.map(({ key }) => key)));
    const seen = await deliveredOf(
      subscriptions.map(({ id }) => id),
      [...readyKeys],
    );
    const work = subscriptions.flatMap((sub) => {
      const batch = byZone.get(sub.timeZone);
      if (!batch || at.getTime() < Math.max(retryAt(sub), heldUntil.get(sub.id) ?? 0)) return [];
      const fresh = batch.ready.filter((notification) => !seen.get(sub.id)?.has(pushDeliveryKey(notification.key, notification.cause)));
      return fresh.length > 0 ? [{ sub, fresh, messages: buildPushMessages(fresh, { today: batch.today }, batch.unread) }] : [];
    });

    let sent = 0;
    if (work.length > 0) {
      const vapid = await store.getConfig(db);
      const counts = await Promise.all(
        work.map(({ sub, fresh, messages }) =>
          sendTo(sub, fresh, messages, vapid, at).catch((error: unknown) => {
            onError?.(error);
            return 0;
          }),
        ),
      );
      sent = counts.reduce((total, count) => total + count, 0);
    }
    await dropStaleDeliveries(byZone, at);
    return { sent, next: earliestNext };
  }

  const dispatch = async () => (await runAlone(db, "push-dispatch", dispatchAlone)) ?? { sent: 0, next: now().toISOString() };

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
