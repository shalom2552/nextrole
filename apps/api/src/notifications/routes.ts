import { copy, isRecord, isTimeZone, type NotificationList, type Written } from "@nextrole/shared";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { Refusal } from "../errors.js";
import type { NotificationChange, NotificationStore } from "./store.js";

function zoneOf(value: unknown): string {
  if (value === undefined) throw new Refusal(400, copy.server.notifications.noTimeZoneError);
  if (!isTimeZone(value)) throw new Refusal(400, copy.server.fields.timeZoneError(String(value)));
  return value;
}

const isItem = (item: unknown) => isRecord(item) && typeof item.key === "string" && typeof item.cause === "string";

const isFlag = (value: unknown) => value === undefined || typeof value === "boolean";

function changeOf(body: unknown): NotificationChange {
  const { timeZone, items, read, dismissed } = isRecord(body) ? body : {};
  const zone = zoneOf(timeZone);
  if (!Array.isArray(items) || !items.every(isItem)) throw new Refusal(400, copy.server.notifications.itemsError);
  if (!isFlag(read) || !isFlag(dismissed) || (read === undefined && dismissed === undefined)) throw new Refusal(400, copy.server.notifications.noChangeError);
  return {
    timeZone: zone,
    items: items as NotificationChange["items"],
    ...(read !== undefined && { read: read as boolean }),
    ...(dismissed !== undefined && { dismissed: dismissed as boolean }),
  };
}

export function notificationRoutes(db: Db, store: NotificationStore) {
  return async (app: FastifyInstance) => {
    app.get("/api/notifications", (request) => store.list(db, zoneOf(isRecord(request.query) ? request.query.timeZone : undefined)));

    app.post("/api/notifications/state", async (request): Promise<Written<NotificationList>> => ({ data: await store.mark(db, changeOf(request.body)), change: null }));
  };
}
