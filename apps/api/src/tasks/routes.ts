import { applicationType, contactType, taskType } from "@nextrole/shared";
import { and, eq } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { FastifyInstance } from "fastify";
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
      const field = taskType.fields.find((candidate) => candidate.kind === "relation" && candidate.target === target);
      if (!field) throw new Error(`no Task field for ${target}`);
      const column = tasks.table[field.key] as PgColumn;
      recordRoute(app, db, registrationOf(registrations, target), taskType.slug, (id) => store.listWhere(db, and(live(tasks.table), eq(column, id)) ?? live(tasks.table)));
    }
  };
}
