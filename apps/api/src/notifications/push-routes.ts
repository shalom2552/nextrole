import { copy, isRecord } from "@nextrole/shared";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { Refusal } from "../errors.js";
import { timeZoneOf } from "../query.js";
import type { PushDispatcher } from "./push-dispatcher.js";
import { parsePushEndpoint, parsePushKeys } from "./push-sender.js";
import type { PushStore, PushSubscriptionInput } from "./push-store.js";

function subscriptionOf(body: unknown): PushSubscriptionInput {
  if (!isRecord(body)) throw new Refusal(400, copy.server.push.bodyError);
  return {
    endpoint: parsePushEndpoint(body.endpoint),
    keys: parsePushKeys(body.keys),
    timeZone: timeZoneOf(body.timeZone),
  };
}

function endpointOf(body: unknown): string {
  if (!isRecord(body)) throw new Refusal(400, copy.server.push.bodyError);
  return parsePushEndpoint(body.endpoint);
}

export function pushRoutes(db: Db, store: PushStore, dispatcher: PushDispatcher) {
  return async (app: FastifyInstance) => {
    app.get("/api/push/key", async () => ({ publicKey: await store.publicKey(db) }));

    app.post("/api/push/status", (request) => store.status(db, endpointOf(request.body)));

    app.put("/api/push/subscriptions", async (request) => {
      const result = await store.subscribe(db, subscriptionOf(request.body));
      dispatcher.wake();
      return result;
    });

    app.delete("/api/push/subscriptions", (request) => store.unsubscribe(db, endpointOf(request.body)));
  };
}
