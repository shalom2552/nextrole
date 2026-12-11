import { applicationType, contactType, taskType } from "@nextrole/shared";
import { and, or } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { readDefinitions } from "../custom-fields/store.js";
import { holds } from "../custom-fields/values-sql.js";
import type { Db } from "../db/database.js";
import { recordRoute } from "../entities/record-route.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import type { EntityStore } from "../entities/store.js";
import { live } from "../entities/table.js";

export function linkedTaskRoutes(db: Db, registrations: readonly EntityRegistration[], stores: readonly EntityStore[]) {
  return async (app: FastifyInstance) => {
    const tasks = registrationOf(registrations, taskType.slug);
    const store = registrationOf(stores, taskType.slug);
    for (const target of [applicationType.slug, contactType.slug]) {
      recordRoute(app, db, registrationOf(registrations, target), taskType.slug, async (id) => {
        const fields = (await readDefinitions(db, taskType.slug)).filter((field) => field.kind === "relation" && field.target === target);
        if (fields.length === 0) return [];
        return store.listWhere(db, and(live(tasks.table), or(...fields.map((field) => holds(field.id, [id])))) ?? live(tasks.table));
      });
    }
  };
}
