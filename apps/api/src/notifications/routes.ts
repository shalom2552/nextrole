import { copy, isRecord, isTimeZone, type NotificationMarked } from "@nextrole/shared";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { Refusal } from "../errors.js";
import type { NotificationChange, NotificationStore } from "./store.js";

function zoneOf(value: unknown): string {
  if (value === undefined) throw new Refusal(400, copy.server.notifications.noTimeZoneError);
  if (!isTimeZone(value)) throw new Refusal(400, copy.server.fields.timeZoneError(String(value)));
  return value;
}

function unreadOnly(value: unknown): boolean {
  if (value !== undefined && value !== "true") throw new Refusal(400, copy.server.notifications.filterError);
  return value === "true";
}

const isItem = (item: unknown) => isRecord(item) && typeof item.key === "string" && typeof item.cause === "string";

const isFlag = (value: unknown) => value === undefined || typeof value === "boolean";

function itemsOf(items: unknown, all: unknown): NotificationChange["items"] {
  if (all === true && items === undefined) return "all";
  if (all !== undefined || !Array.isArray(items) || !items.every(isItem)) throw new Refusal(400, copy.server.notifications.itemsError);
  return items as NotificationChange["items"];
}

function changeOf(body: unknown): NotificationChange {
  const { timeZone, items, all, read, dismissed } = isRecord(body) ? body : {};
  const zone = zoneOf(timeZone);
  const target = itemsOf(items, all);
  if (!isFlag(read) || !isFlag(dismissed) || (read === undefined && dismissed === undefined)) throw new Refusal(400, copy.server.notifications.noChangeError);
  return {
    timeZone: zone,
    items: target,
    ...(read !== undefined && { read: read as boolean }),
    ...(dismissed !== undefined && { dismissed: dismissed as boolean }),
  };
}

export function notificationRoutes(db: Db, store: NotificationStore) {
  return async (app: FastifyInstance) => {
    app.get("/api/notifications", (request) => {
      const { timeZone, unread } = isRecord(request.query) ? request.query : {};
      return store.list(db, zoneOf(timeZone), unreadOnly(unread));
    });

    app.post("/api/notifications/state", async (request): Promise<NotificationMarked> => {
      const { list, marked } = await store.mark(db, changeOf(request.body));
      return { data: list, change: null, marked };
    });
  };
}
