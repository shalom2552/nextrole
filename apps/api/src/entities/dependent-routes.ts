import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { recordRoute } from "./record-route.js";
import { dependentsOf, type EntityRegistration, registrationOf } from "./registration.js";
import type { EntityStore } from "./store.js";

export function dependentRoutes(db: Db, registrations: readonly EntityRegistration[], stores: readonly EntityStore[]) {
  return async (app: FastifyInstance) => {
    for (const registration of registrations) {
      for (const { registration: dependent, column } of dependentsOf(registrations, registration.type.slug)) {
        if (dependent === registration) continue;
        const store = registrationOf(stores, dependent.type.slug);
        recordRoute(app, db, registration, dependent.type.slug, (id) => store.listWhere(db, eq(column, id)));
      }
    }
  };
}
