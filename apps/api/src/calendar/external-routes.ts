import { type ExternalBusyAnswer, externalBusyPath, externalCalendarsPath } from "@nextrole/shared";
import type { FastifyInstance } from "fastify";
import { queryOf } from "../query.js";
import { type DatedQuery, rangeOf } from "./dated.js";
import type { ExternalCalendarStore } from "./external-store.js";

export function externalCalendarRoutes(store: ExternalCalendarStore) {
  return async (app: FastifyInstance) => {
    app.get(externalCalendarsPath, async () => ({ items: await store.list() }));

    app.post(externalCalendarsPath, async (request) => ({ data: await store.add(request.body) }));

    app.patch<{ Params: { id: string } }>(`${externalCalendarsPath}/:id`, async (request) => ({ data: await store.update(request.params.id, request.body) }));

    app.delete<{ Params: { id: string } }>(`${externalCalendarsPath}/:id`, async (request) => {
      await store.remove(request.params.id);
      return { ok: true };
    });

    app.post<{ Params: { id: string } }>(`${externalCalendarsPath}/:id/sync`, async (request) => ({ data: await store.syncOne(request.params.id) }));

    app.get<{ Querystring: DatedQuery }>(externalBusyPath, { schema: queryOf("from", "to", "timeZone", "weekStart") }, async (request): Promise<ExternalBusyAnswer> => {
      const range = rangeOf(request.query);
      return { items: await store.busyInRange(range) };
    });
  };
}
