import { isUuid } from "@nextrole/shared";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { dependentsOf, type EntityRegistration, registrationOf } from "./registration.js";
import { type EntityStore, noSuchRecord } from "./store.js";

interface RecordParams {
  id: string;
}

export function dependentRoutes(db: Db, registrations: readonly EntityRegistration[], stores: readonly EntityStore[]) {
  return async (app: FastifyInstance) => {
    for (const { type, table } of registrations) {
      for (const { registration: dependent, column } of dependentsOf(registrations, type.slug)) {
        const store = registrationOf(stores, dependent.type.slug);
        app.get<{ Params: RecordParams }>(`/api/entities/${type.slug}/:id/${dependent.type.slug}`, async (request, reply) => {
          const { id } = request.params;
          const [found] = isUuid(id) ? await db.select({ id: table.id }).from(table).where(eq(table.id, id)) : [];
          if (!found) return reply.code(404).send({ message: noSuchRecord(type) });
          return store.listWhere(db, eq(column, id));
        });
      }
    }
  };
}
